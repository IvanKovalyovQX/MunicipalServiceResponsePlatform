import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, type Instance } from '../../harness.ts';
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

const setWindow = (reopenWindowHours: number) =>
  void (h.catalog.settings = { ...h.catalog.settings, reopenWindowHours });
async function reopenAt(time: string, { id, author }: { id: string; author: Author }) {
  h.clock.set(time);
  const reply = await h.reopen(service, author, id);
  return reply.status === 200 ? 200 : [reply.status, problem(reply).code];
}
type Author = Awaited<ReturnType<Prepared['c']>>['author'];
const EXPIRED = [409, 'REOPEN_WINDOW_EXPIRED'];

test('AC-21 DF-9 MT-6 D-17: the end is fixed at closing, and its last moment counts', async () => {
  h.clock.set('2027-03-26T10:00:00Z');
  const all = [await given.c(), await given.c(), await given.c()] as const;
  setWindow(1);
  const later = [await given.c(), await given.c()] as const;
  const before = await h.trace(all[2].id);
  // The clocks change in Kyiv in between, and these are still 7 times 24 hours.
  expect(await reopenAt('2027-04-02T09:59:59.000Z', all[0])).toBe(200);
  expect(await reopenAt('2027-04-02T10:00:00.000Z', all[1])).toBe(200);
  expect(await reopenAt('2027-04-02T10:00:01.000Z', all[2])).toEqual(EXPIRED);
  expect(await h.trace(all[2].id)).toEqual(before);
  expect(await reopenAt('2027-03-26T11:00:00.000Z', later[0])).toBe(200);
  setWindow(168);
  expect(await reopenAt('2027-03-26T11:00:01.000Z', later[1])).toEqual(EXPIRED);
  h.clock.set(null);
});

test('AC-22 DF-10 invariant 9: a closing without a stored end follows the present setting', async () => {
  h.clock.set('2027-05-03T08:00:00Z');
  const all = [await given.c(), await given.c()] as const;
  await h.rows('UPDATE complaint SET reopen_until = NULL WHERE id = ANY($1)', [
    all.map(({ id }) => id),
  ]);
  const own = (await service.ownPage(all[0].author, all[0].id)).body;
  expect([own.canReopen, own.reopenUntil]).toEqual([true, undefined]);
  setWindow(1);
  const before = await h.trace(all[0].id);
  expect(await reopenAt('2027-05-03T10:00:00Z', all[0])).toEqual(EXPIRED);
  expect(await h.trace(all[0].id)).toEqual(before);
  setWindow(168);
  expect(await reopenAt('2027-05-03T10:00:00Z', all[1])).toBe(200);
  h.clock.set(null);
});
