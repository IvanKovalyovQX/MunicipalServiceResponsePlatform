import { randomUUID } from 'node:crypto';
import type { ComplaintEmail, ComplaintRecipients } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { Actor } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
  CITY_A,
  CITY_B,
  event,
  GATEWAY_TOKEN,
  Harness,
  NOTIFICATION_TOKEN,
  resident,
  TEXT,
  type Instance,
} from '../harness.ts';
import { Prepared } from '../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.running();
  given = new Prepared(h, service);
  // The first synchronisation of the cities.
  await vi.waitUntil(async () => (await h.count('city')) > 0, { timeout: 10_000 });
});
afterAll(() => h.end());

const COMMENT = 'MARKER-REJECT';
const RECEIVED = 'event=received';
const REJECTED = 'event=rejected';
const closing = (resolutionNo: number) => `event=closed&resolutionNo=${resolutionNo}`;
const read = <T>(path: string, token = NOTIFICATION_TOKEN) =>
  service.call<T>('GET', `/internal/complaints/${path}`, { [SERVICE_TOKEN_HEADER]: token });
const list = (id: string, query: string) => read<ComplaintRecipients>(`${id}/recipients?${query}`);
const one = (id: string, { accountId }: Actor, query: string) =>
  read<ComplaintEmail>(`${id}/recipients/${accountId}?${query}`);
const statusOf = async (id: string, person: Actor, query: string) =>
  (await one(id, person, query)).status;

/** Follows a shown complaint as each of these residents. */
async function followed(...followers: Actor[]) {
  const made = await given.shown(given.w());
  for (const follower of followers) {
    expect((await service.subscribe(follower, made.id)).status).toBe(204);
  }
  return made;
}
const reject = (id: string) =>
  h.done(service, given.ex1, id, 'reject', { reason: 'DUPLICATE', comment: COMMENT });
const author = ({ accountId }: Actor) => ({ residentId: accountId, role: 'AUTHOR' });
const follower = ({ accountId }: Actor) => ({ residentId: accountId, role: 'SUBSCRIBER' });

/** The values that the author sees on the page, for comparison. */
async function facts(who: Actor, id: string) {
  const { number, category, createdAt, timeZone } = (await service.ownPage(who, id)).body;
  const [row] = await h.rows<{ object_snapshot: { title: object; detail: object | null } }>(
    'SELECT object_snapshot FROM complaint WHERE id = $1',
    [id],
  );
  const { title, detail } = row!.object_snapshot;
  const common = { category: category.name, submittedAt: createdAt, timeZone };
  return { number, common, object: { title, detail } };
}

test('AC-01 NOT-01 D-05: a submission is told to the author alone', async () => {
  const r2 = resident();
  const { id, author: r1 } = await followed(r2);
  expect((await list(id, RECEIVED)).body).toEqual({ recipients: [author(r1)] });
  const { number, common, object } = await facts(r1, id);
  const { status, body } = await one(id, r1, RECEIVED);
  expect([status, body]).toEqual([200, { role: 'AUTHOR', ...common, number, object }]);
  expect(await statusOf(id, r2, RECEIVED)).toBe(410);
});

test('AC-02 NOT-02 HIS-07 D-05: a closing is told to the author and to each follower', async () => {
  const [r2, r3] = [resident(), resident()];
  const { id, author: r1 } = await followed(r2, r3);
  await h.closed(service, given.ex1, id, { comment: 'MARKER-CLOSE' });
  const { recipients } = (await list(id, closing(1))).body;
  expect(recipients).toEqual([author(r1), follower(r2), follower(r3)]);

  const { number, common, object } = await facts(r1, id);
  const [row] = await h.rows<{ closed_at: Date }>('SELECT closed_at FROM complaint WHERE id = $1', [
    id,
  ]);
  const closedAt = row!.closed_at.toISOString();
  const own = (await one(id, r1, closing(1))).body;
  expect(own).toEqual({ role: 'AUTHOR', ...common, number, object, closedAt });
  const other = (await one(id, r2, closing(1))).body;
  expect(other).toEqual({ role: 'SUBSCRIBER', ...common, object, closedAt });
  expect(await statusOf(id, resident(), closing(1))).toBe(410);
  expect(JSON.stringify([own, other])).not.toMatch(/MARKER/);
});

test('AC-03 NOT-03 HIS-07 D-05: a follower of a rejected complaint gets no object and no number', async () => {
  const r2 = resident();
  const { id, author: r1 } = await followed(r2);
  await reject(id);
  expect((await list(id, REJECTED)).body.recipients).toEqual([author(r1), follower(r2)]);
  const { number, common, object } = await facts(r1, id);
  const rejectedAt = (await service.card(given.ex1, id)).body.log.at(-1)?.at;
  const reason = { uk: 'Дублікат', en: 'Duplicate' };
  const own = (await one(id, r1, REJECTED)).body;
  expect(own).toEqual({ role: 'AUTHOR', ...common, number, object, rejectedAt, reason });
  const other = (await one(id, r2, REJECTED)).body;
  expect(other).toEqual({ role: 'SUBSCRIBER', ...common, rejectedAt, reason });
  for (const hidden of [COMMENT, TEXT]) expect(JSON.stringify([own, other])).not.toContain(hidden);
});

test('AC-05 CMP-06 D-07 D-13: who unsubscribed is left out, and a switched-off city tells the author only', async () => {
  const [r2, r3] = [resident(), resident()];
  const { id, author: r1 } = await followed(r2, r3);
  await h.closed(service, given.ex1, id);
  expect(await statusOf(id, r2, closing(1))).toBe(200);
  expect((await service.unsubscribe(r2, id)).status).toBe(204);
  expect(await statusOf(id, r2, closing(1))).toBe(410);
  expect((await list(id, closing(1))).body.recipients).toEqual([author(r1), follower(r3)]);

  h.geo.publish(CITY_B);
  await service.service.syncCities();
  try {
    expect((await list(id, closing(1))).body.recipients).toEqual([author(r1)]);
    expect(await statusOf(id, r1, closing(1))).toBe(200);
    expect(await statusOf(id, r3, closing(1))).toBe(410);
  } finally {
    h.geo.publish(CITY_A, CITY_B);
    await service.service.syncCities();
  }
  expect(await statusOf(id, r3, closing(1))).toBe(200);
});

test('AC-05 AC-NFR-02 PRV-07: a deleted account is nobody, also when it was the author', async () => {
  const [r2, r3] = [resident(), resident()];
  const { id, author: r1 } = await followed(r2, r3);
  await h.closed(service, given.ex1, id);
  for (const gone of [r2, r1]) {
    expect(await statusOf(id, gone, closing(1))).toBe(200);
    await h.publish(event('citizen.deleted.v1', { citizenId: gone.accountId }));
    await vi.waitUntil(async () => (await statusOf(id, gone, closing(1))) === 410, {
      ...{ timeout: 10_000, interval: 50 },
    });
  }
  expect((await list(id, closing(1))).body.recipients).toEqual([follower(r3)]);
});

test('spec 5.3: nobody to tell is an empty list', async () => {
  const { id, author: r1 } = await given.w();
  expect((await list(id, RECEIVED)).body.recipients).toHaveLength(1);
  await h.publish(event('citizen.deleted.v1', { citizenId: r1.accountId }));
  await vi.waitUntil(async () => (await list(id, RECEIVED)).body.recipients.length === 0, {
    ...{ timeout: 10_000, interval: 50 },
  });
  expect((await list(id, RECEIVED)).status).toBe(200);
});

test('AC-06 LIF-09 D-04: only the closing that stands is told', async () => {
  const r2 = resident();
  const { id, author: r1 } = await followed(r2);
  const answers = async (query: string) => [
    (await list(id, query)).status,
    await statusOf(id, r1, query),
    await statusOf(id, r2, query),
  ];
  expect(await answers(closing(1))).toEqual([410, 410, 410]);
  await h.closed(service, given.ex1, id);
  expect(await answers(closing(1))).toEqual([200, 200, 200]);
  expect(await answers(closing(2))).toEqual([410, 410, 410]);
  await h.reopened(service, r1, id);
  expect(await answers(closing(1))).toEqual([410, 410, 410]);
  await h.closed(service, given.ex1, id);
  expect(await answers(closing(1))).toEqual([410, 410, 410]);
  expect(await answers(closing(2))).toEqual([200, 200, 200]);
  // That it was received stays true; it was never rejected.
  expect((await list(id, RECEIVED)).status).toBe(200);
  expect(await answers(REJECTED)).toEqual([410, 410, 410]);
});

test('AC-NFR-02 D-01: only notification-service may ask, and only the right question', async () => {
  const { id, author: r1 } = await given.w();
  const paths = [`${id}/recipients?${RECEIVED}`, `${id}/recipients/${r1.accountId}?${RECEIVED}`];
  for (const path of paths) {
    expect((await read(path)).status).toBe(200);
    for (const token of [GATEWAY_TOKEN, h.settings.identityToken, h.settings.mediaToken, '']) {
      expect((await read(path, token)).status).toBe(401);
    }
  }
  const unknown = randomUUID();
  expect((await list(unknown, RECEIVED)).status).toBe(410);
  expect(await statusOf(unknown, r1, RECEIVED)).toBe(410);
  for (const query of [
    ...['', 'event=taken', 'event=closed', 'event=closed&resolutionNo=0'],
    ...['event=closed&resolutionNo=x', 'event=received&resolutionNo=1'],
    ...['event=received&event=rejected', 'event=received&extra=1'],
  ]) {
    expect((await list(id, query)).status, query).toBe(400);
    expect(await statusOf(id, r1, query), query).toBe(400);
  }
  expect((await list('none', RECEIVED)).status).toBe(400);
  expect((await read(`${id}/recipients/none?${RECEIVED}`)).status).toBe(400);
  // The notification credential opens nothing else.
  const page = await service.call('GET', `/api/v1/complaints/${id}`, {
    [SERVICE_TOKEN_HEADER]: NOTIFICATION_TOKEN,
  });
  expect(page.status).toBe(401);
});

test('spec 5.3: without its database the service answers 503, which is asked again', async () => {
  const databaseUrl = 'postgres://nobody:nothing@127.0.0.1:1/none';
  const nowhere = await h.instance({ databaseUrl });
  const path = `/internal/complaints/${randomUUID()}/recipients`;
  for (const asked of [path, `${path}/${randomUUID()}`]) {
    const headers = { [SERVICE_TOKEN_HEADER]: NOTIFICATION_TOKEN };
    expect((await nowhere.call('GET', `${asked}?${RECEIVED}`, headers)).status).toBe(503);
  }
});
