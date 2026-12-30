import { randomUUID } from 'node:crypto';
import { ANALYTICS_COMPLAINTS_QUEUE, parseEvent } from '@msrp/contracts/events';
import type { ComplaintEventPage } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
  ANALYTICS_TOKEN,
  CATEGORY_TOKEN,
  GATEWAY_TOKEN,
  Harness,
  NOTIFICATION_TOKEN,
  resident,
  staff,
  type Instance,
} from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

const path = '/internal/events/complaints';
const ask = (query = '', token: string | null = ANALYTICS_TOKEN) =>
  service.call<ComplaintEventPage>(
    ...(['GET', `${path}${query}`] as const),
    token === null ? {} : { [SERVICE_TOKEN_HEADER]: token },
  );
async function all(limit: number) {
  const events: ComplaintEventPage['events'][number][] = [];
  let pages = 0;
  for (let after = ''; ; pages++) {
    const { status, body } = await ask(`?limit=${limit}${after}`);
    expect(status).toBe(200);
    events.push(...body.events);
    if (!body.next) return { events, pages: pages + 1 };
    after = `&after=${body.next}`;
  }
}

test('stage2-facts AC-03 (reading only) D-15: every page together is the whole history', async () => {
  const person = staff();
  for (let count = 0; count < 3; count++) {
    await h.closed(service, person, await h.complaint(service, resident()));
  }
  // One that is sent already, and one that is not about a complaint.
  await h.rows('UPDATE outbox SET published_at = now() WHERE id = (SELECT id FROM outbox LIMIT 1)');
  await h.rows(
    `INSERT INTO outbox (id, type, payload, correlation_id, occurred_at)
     VALUES (gen_random_uuid(), 'media.ready.v1', $1, gen_random_uuid(), now())`,
    [{ mediaId: randomUUID() }],
  );
  const stored = (await h.events()).filter(({ type }) => type.startsWith('complaint.'));
  expect(stored).toHaveLength(9);
  const { events, pages } = await all(2);
  expect(pages).toBe(5);
  expect(events.map(({ eventId }) => eventId).sort()).toEqual(stored.map(({ id }) => id).sort());
  for (const event of events) expect(() => parseEvent(event)).not.toThrow();
  expect((await all(500)).events).toEqual(events);
});

test('stage2-facts AC-03 (time only) D-12: a submission has the time of the complaint', async () => {
  const id = await h.complaint(service, resident());
  const created = await h.rows<{ occurred_at: Date; created_at: Date }>(
    `SELECT o.occurred_at, c.created_at FROM outbox o JOIN complaint c ON c.id = $1
     WHERE o.type = 'complaint.created.v1' AND o.payload->>'complaintId' = $1::text`,
    [id],
  );
  expect(created).toHaveLength(1);
  // From now on both are the same.
  expect(created[0]?.occurred_at).toEqual(created[0]?.created_at);
  // As an earlier release stored them.
  await h.rows("UPDATE complaint SET created_at = '2026-01-31T21:59:59.999Z' WHERE id = $1", [id]);
  await h.rows(
    "UPDATE outbox SET occurred_at = '2026-01-31T22:00:00.004Z' WHERE payload->>'complaintId' = $1",
    [id],
  );
  const { events } = await all(500);
  expect(events.filter(({ data }) => data.complaintId === id)).toMatchObject([
    { type: 'complaint.created.v1', occurredAt: '2026-01-31T21:59:59.999Z' },
  ]);
});

test('stage2-facts AC-07 (direct calls only): only analytics-service reads the history', async () => {
  expect((await ask()).status).toBe(200);
  for (const token of [null, 'guess', GATEWAY_TOKEN, NOTIFICATION_TOKEN, CATEGORY_TOKEN]) {
    expect((await ask('', token)).status, String(token)).toBe(401);
  }
  const answer = await fetch(`${service.url}${path}`, {
    headers: { [SERVICE_TOKEN_HEADER]: ANALYTICS_TOKEN },
  });
  expect(answer.headers.get('cache-control')).toBe('no-store');
});

test('stage2-facts AC-07: its credential opens no other route of the program', async () => {
  // Read from the running program, so that a new route cannot be missed.
  const { router } = service.service.app.getHttpAdapter().getInstance() as {
    router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
  };
  const routes = router.stack.flatMap(({ route }) =>
    route ? Object.keys(route.methods).map((method) => ({ method, path: route.path })) : [],
  );
  const others = routes.filter((it) => it.path !== path && !it.path.startsWith('/health'));
  expect(others.length).toBeGreaterThan(20);
  expect(others.length).toBeLessThan(routes.length);
  for (const route of others) {
    const target = route.path.replaceAll(/:\w+/g, randomUUID());
    const { status } = await service.call(route.method.toUpperCase(), target, {
      [SERVICE_TOKEN_HEADER]: ANALYTICS_TOKEN,
    });
    expect(status, `${route.method} ${route.path}`).toBe(401);
  }
});

test.each([
  ...['?limit=0', '?limit=501', '?limit=x', '?after=abc', `?after=${randomUUID()}&after=x`],
  '?type=complaint.closed.v1',
])('stage2-facts spec 5.3: %s is refused', async (query) => {
  expect((await ask(query)).status).toBe(400);
});

test('stage2-facts spec 5.3: without the database the answer is 503', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const broken = new URL(h.settings.databaseUrl);
  broken.pathname = '/there_is_none';
  const other = await h.instance({ databaseUrl: broken.href });
  const headers = { [SERVICE_TOKEN_HEADER]: ANALYTICS_TOKEN };
  expect((await other.call('GET', path, headers)).status).toBe(503);
  vi.restoreAllMocks();
});

test('stage2-facts D-16: events wait for an analytics-service that has not started yet', async () => {
  const running = await h.running();
  const channel = await h.channel();
  await vi.waitFor(async () => {
    const id = await h.complaint(running, resident());
    expect(id).toBeTruthy();
    // Asserting with other arguments would fail: the consumer asserts the same ones.
    const { name, arguments: options } = ANALYTICS_COMPLAINTS_QUEUE;
    const { messageCount } = await channel.assertQueue(name, { durable: true, arguments: options });
    expect(messageCount).toBeGreaterThan(0);
  }, 15_000);
  await running.stop();
});
