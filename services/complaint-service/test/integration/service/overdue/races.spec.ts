import type { DomainEvent } from '@msrp/contracts/events';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { StaffAction } from '../../../../src/domain/staff-access.ts';
import { outboxStore } from '../../../../src/infrastructure/outbox.ts';
import {
  CITY_A,
  content,
  DISTRICT,
  event,
  Harness,
  K,
  KE,
  portalAdmin,
  resident,
  staff,
  TEXT,
  UNIT,
  UNIT_E,
  type Instance,
} from '../../harness.ts';
import {
  ALL_ONCE,
  closeGate,
  installGate,
  marks,
  NEVER,
  ONCE,
  overdue,
  seedOverdue,
  tally,
  untilWaiting,
  watchLog,
} from '../../overdue-support.ts';

const ATTACH = '/internal/media/attachments';
let h: Harness;
let a: Instance;
let b: Instance;
let media: HttpFaultProxy;
let open: () => Promise<void> = () => Promise.resolve();
beforeAll(async () => {
  // Nothing listens there, so an uploaded file stays in processing.
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: 1 } } });
  media = await new HttpFaultProxy(h.mediaService.url).up();
  a = await h.running({ mediaUrl: media.url });
  b = await h.instance({ mediaUrl: media.url });
  await installGate(h);
});
afterEach(() => open());
afterAll(async () => {
  await h.end();
  await media.down();
});
const run = (instance: Instance = a) => instance.service.markOverdue();

test('AC-03 SLA-02 LIF-10 D-08: two instances mark it once and tell no text and no person', async () => {
  const log = watchLog();
  try {
    const r1 = resident();
    const id = await overdue(h, a, { author: r1 });
    open = await closeGate(h);
    const first = run(a);
    await untilWaiting(h, 1);
    // It does not wait for the other one, and leaves the complaint to it.
    await run(b);
    expect(await marks(h, id)).toEqual(NEVER);
    await open();
    await first;
    expect(await marks(h, id)).toEqual(ONCE);
    for (const instance of [a, b, a, b]) await run(instance);
    expect(await marks(h, id)).toEqual(ONCE);

    const { complaint, events } = await h.trace(id);
    expect(complaint.description).toContain('MARKER-4471');
    const told = events.find(({ type }) => type === 'complaint.overdue.v1');
    expect(told?.payload).toEqual({
      ...{ complaintId: id, cityId: CITY_A, districtId: DISTRICT, categoryId: K, unitId: UNIT },
      ...{ version: 1, dueAt: (complaint.due_at as Date).toISOString() },
      slaStartedAt: (complaint.sla_started_at as Date).toISOString(),
    });
    const [row] = await h.rows<{ whole: string }>(
      `SELECT o::text AS whole FROM outbox o
       WHERE type = 'complaint.overdue.v1' AND payload->>'complaintId' = $1`,
      [id],
    );
    expect(log.text()).toContain('complaints became a priority');
    for (const hidden of ['MARKER-4471', TEXT, r1.accountId]) {
      expect(row?.whole).not.toContain(hidden);
      expect(log.text()).not.toContain(hidden);
    }
  } finally {
    log.stop();
  }
});

test('AC-03 invariant 6: the event is published once', async () => {
  // Its own database: the relay of a running service would publish it first.
  const own = await Harness.create();
  try {
    const service = await own.instance();
    const id = await overdue(own, service);
    await service.service.markOverdue();
    const published: DomainEvent[] = [];
    const publish = (message: DomainEvent) => {
      published.push(message);
      return Promise.resolve();
    };
    const store = outboxStore(own.pool, own.clock);
    for (let round = 0; round < 2; round++) await store.publishBatch(100, publish);
    const told = published.filter(({ type }) => type === 'complaint.overdue.v1');
    expect(told).toHaveLength(1);
    expect(told[0]?.data).toMatchObject({ complaintId: id });
  } finally {
    await own.end();
  }
});

test('AC-03 D-06: two instances share many complaints, each marked once', async () => {
  const ids = await seedOverdue(h, 250);
  await Promise.all([run(a), run(b)]);
  await run(a);
  const found = await tally(h);
  expect(found[ALL_ONCE]).toBeGreaterThanOrEqual(ids.length);
  expect(Object.keys(found)).toEqual([ALL_ONCE]);
});

const pa = portalAdmin();
const actions: [StaffAction, 'OPEN' | 'IN_PROGRESS', string, object][] = [
  ['take', 'OPEN', 'IN_PROGRESS', {}],
  ['release', 'IN_PROGRESS', 'OPEN', {}],
  ['transfer', 'OPEN', 'OPEN', { categoryId: KE, districtId: DISTRICT, comment: 'x' }],
  ['reject', 'IN_PROGRESS', 'REJECTED', { reason: 'SPAM', comment: 'x' }],
  ['close', 'IN_PROGRESS', 'CLOSED', {}],
];
/** An overdue complaint and an action with the version that the person has read before the mark. */
async function prepared([action, from, , body]: (typeof actions)[number]) {
  const ex1 = staff();
  const id = await overdue(h, a);
  if (from === 'IN_PROGRESS') await h.done(a, ex1, id, 'take');
  const version = await h.version(id);
  const evidence = action === 'close' && { evidenceMediaIds: [await h.photo(ex1)] };
  const actor = action === 'reject' ? pa : ex1;
  const send = () => a.act(actor, id, action, { version, ...body, ...evidence });
  return { id, version, send };
}

test.each(actions)(
  'AC-04 LIF-05 LIF-08 LIF-10 D-01: %s works with the version read before the mark',
  async (...row) => {
    const { id, version, send } = await prepared(row);
    await run();
    expect(await marks(h, id)).toEqual(ONCE);
    const reply = await send();
    const saved = { id, status: row[2], version: version + 1 };
    expect([reply.status, reply.body]).toEqual([200, saved]);
    const after = await h.trace(id);
    expect(after.complaint).toMatchObject({ is_priority: true, status: row[2] });
    // The same request again: the same answer, and nothing new.
    const again = await send();
    expect([again.status, again.body]).toEqual([200, saved]);
    expect(await h.trace(id)).toEqual(after);
  },
);

test.each(actions)('AC-04 4.3: %s that comes while the job holds the row waits', async (...row) => {
  const { id, send } = await prepared(row);
  open = await closeGate(h);
  const running = run();
  await untilWaiting(h, 1);
  const sent = send();
  await untilWaiting(h, 2);
  await open();
  await running;
  expect((await sent).status).toBe(200);
  expect(await marks(h, id)).toEqual(ONCE);
  expect((await h.trace(id)).complaint.status).toBe(row[2]);
});

test.each(actions)('AC-05 4.3 D-09: the job passes a row that %s holds', async (...row) => {
  const [action, , status] = row;
  const { id, send } = await prepared(row);
  const other = await overdue(h, a);
  open = await closeGate(h, action);
  const sent = send();
  await untilWaiting(h, 1);
  await run();
  expect([await marks(h, id), await marks(h, other)]).toEqual([NEVER, ONCE]);
  await open();
  expect((await sent).status).toBe(200);
  await run();
  const isActive = status === 'OPEN' || status === 'IN_PROGRESS';
  expect(await marks(h, id)).toEqual(isActive ? ONCE : NEVER);
  expect((await h.trace(id)).complaint.status).toBe(status);
});

test('AC-04 LIF-06: a closing is not disturbed by a mark between its check and its save', async () => {
  const ex1 = staff();
  const id = await overdue(h, a);
  await h.done(a, ex1, id, 'take');
  const evidenceMediaIds = [await h.photo(ex1)];
  const gate = media.holdAnswer(ATTACH);
  const sent = a.act(ex1, id, 'close', { version: 2, evidenceMediaIds });
  await gate.arrived();
  await run();
  expect(await marks(h, id)).toEqual(ONCE);
  gate.release();
  expect(await sent).toMatchObject({ status: 200, body: { status: 'CLOSED', version: 3 } });
  expect(await marks(h, id)).toEqual(ONCE);
});

test('AC-05 AC-08 LIF-08 STF-06 D-02 D-10: staff work keeps the mark and the deadline', async () => {
  const ex1 = staff();
  const ids = [];
  for (let index = 0; index < 4; index++) {
    const id = await overdue(h, a);
    await h.done(a, ex1, id, 'take');
    ids.push(id);
  }
  await run();
  const due = (id: string) => h.trace(id).then(({ complaint }) => complaint.due_at);
  const deadlines = await Promise.all(ids.map(due));
  const [transferred, returned, blocked, closed] = ids as [string, string, string, string];
  const place = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
  await h.done(a, ex1, transferred, 'transfer', place);
  await h.done(a, pa, returned, 'release', { comment: 'x' });
  await h.done(a, ex1, closed, 'close', { evidenceMediaIds: [await h.photo(ex1)] });
  const change = h.access(ex1, { revision: 2, active: false });
  await h.publish(change);
  await vi.waitUntil(() => h.isProcessed(change.eventId), { timeout: 20_000 });
  await run();
  const states = await Promise.all(ids.map((id) => h.trace(id)));
  expect(states.map(({ complaint: { status, unit_id: unit } }) => [status, unit])).toEqual([
    ['OPEN', UNIT_E],
    ['OPEN', UNIT],
    ['OPEN', UNIT],
    ['CLOSED', UNIT],
  ]);
  for (const id of ids) expect(await marks(h, id)).toEqual(ONCE);
  expect(await Promise.all(ids.map(due))).toEqual(deadlines);
  expect((await h.trace(blocked)).log.at(-1)).toMatchObject({ actor_type: 'SYSTEM' });
});

test('AC-05 PRV-07 D-09: an account is deleted while the job holds its complaints', async () => {
  const r1 = resident();
  const ids = [await overdue(h, a, { author: r1 }), await overdue(h, a, { author: r1 })];
  open = await closeGate(h);
  const running = run();
  await untilWaiting(h, 1);
  const deleted = event('citizen.deleted.v1', { citizenId: r1.accountId });
  await h.publish(deleted, 'complaint.accounts');
  await untilWaiting(h, 2);
  expect((await h.placesOf(r1)).length).toBeGreaterThan(0);
  await open();
  await running;
  await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 10_000 });
  await run();
  for (const id of ids) expect(await marks(h, id)).toEqual(ONCE);
  expect(await h.placesOf(r1)).toEqual([]);
});

test('AC-05 4.3: a moderation decision and a result of a file are not lost', async () => {
  const r1 = resident();
  const photo = await h.photo(r1, { status: 'PROCESSING' });
  h.clock.set(new Date(Date.now() - 20 * 86_400_000));
  const processing = await a.submitted(r1, content([photo]));
  h.clock.set(null);
  // Another one, because a file that is still processed forbids a decision.
  const id = await overdue(h, a);
  open = await closeGate(h);
  const running = run();
  await untilWaiting(h, 1);
  const decided = h.decide(a, pa, id, await h.showAll(id));
  await untilWaiting(h, 2);
  const failed = event('media.failed.v1', { mediaId: photo, reason: 'DAMAGED' });
  await h.publish(failed, 'complaint.media');
  await open();
  await running;
  expect((await decided).status).toBe(200);
  await vi.waitUntil(() => h.isProcessed(failed.eventId), { timeout: 20_000 });
  expect([await marks(h, id), await marks(h, processing)]).toEqual([ONCE, ONCE]);
  expect((await h.trace(id)).complaint.moderation_version).toBe(1);
  expect(await h.filesOf(processing)).toMatchObject([{ media_id: photo, status: 'FAILED' }]);
});
