import { afterAll, beforeAll, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { CITY_A, CITY_B, Harness, resident, type Actor, type Instance } from '../../harness.ts';
import { Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

const REJECT = { reason: 'DUPLICATE', comment: 'MARKER-7777' };
async function rejected(...followers: Actor[]) {
  const made = await given.shown(given.w());
  for (const follower of followers) {
    expect((await service.subscribe(follower, made.id)).status).toBe(204);
  }
  await h.closed(service, given.ex1, made.id);
  await h.reopened(service, made.author, made.id);
  await h.done(service, given.ex1, made.id, 'reject', REJECT);
  return made;
}
const read = async (actor: Actor, id: string) => {
  const { status, body } = await service.followed(actor, id);
  return { status, body: { ...body, correlationId: null } };
};

test('AC-36 D-05 DF-15: a subscriber learns the reason from the list, and nothing else', async () => {
  const r2 = resident();
  const { id, author } = await rejected(r2);
  const { status, body } = await service.followed(r2, id);
  const { category, createdAt, timeZone } = (await service.ownPage(author, id)).body;
  const rejectedAt = (await service.card(given.ex1, id)).body.log.at(-1)?.at;
  expect([status, body]).toEqual([
    200,
    {
      ...{ id, status: 'REJECTED', category, createdAt, rejectedAt, timeZone },
      reason: { name: { uk: 'Дублікат', en: 'Duplicate' } },
    },
  ]);
});

test('AC-37 HIS-07 MT-8: anything else looks unknown', async () => {
  const [r2, r3] = [resident(), resident()];
  const { id, author } = await rejected(r2);
  const active = await given.shown(given.w());
  expect((await service.subscribe(r2, active.id)).status).toBe(204);
  expect((await read(r2, id)).status).toBe(200);
  const unknown = await read(r2, randomUUID());
  expect(unknown.status).toBe(404);
  expect(await read(author, id)).toEqual(unknown);
  expect(await read(r3, id)).toEqual(unknown);
  expect(await read(r2, active.id)).toEqual(unknown);

  h.geo.publish(CITY_B);
  await service.service.syncCities();
  expect(await read(r2, id)).toEqual(unknown);
  h.geo.publish(CITY_A, CITY_B);
  await service.service.syncCities();
  expect((await read(r2, id)).status).toBe(200);
});

test('AC-38 CMP-06: after unsubscribing it looks unknown, too', async () => {
  const [r2, r3] = [resident(), resident()];
  const { id } = await rejected(r2, r3);
  expect((await service.unsubscribe(r2, id)).status).toBe(204);
  expect((await read(r2, id)).status).toBe(404);
  expect((await read(r3, id)).status).toBe(200);
});
