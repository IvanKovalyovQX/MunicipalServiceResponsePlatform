import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_B,
  DISTRICT,
  Harness,
  O1,
  problem,
  REASON,
  resident,
  type Instance,
} from '../../harness.ts';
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

test('AC-42 DF-9 DF-12 DF-18: the author knows until when, and where', async () => {
  h.clock.set('2027-05-03T08:15:42Z');
  const [r1, r2] = [resident(), resident()];
  const [closed, open] = [await given.c(r1), await given.w(r1)];
  const own = async (id: string) => (await service.ownPage(r1, id)).body;
  const until = '2027-05-10T08:15:42.000Z';
  const moments = [
    ['2027-05-10T08:15:41Z', true],
    ['2027-05-10T08:15:42Z', true],
    ['2027-05-10T08:15:43Z', false],
  ] as const;
  for (const [time, canReopen] of moments) {
    h.clock.set(time);
    const place = { objectId: O1, districtId: DISTRICT };
    expect(await own(closed.id), time).toMatchObject({
      ...{ ...place, version: 3, reopenUntil: until, canReopen },
    });
    const waiting = await own(open.id);
    expect(waiting).toMatchObject({ ...place, version: 1, canReopen: false });
    expect(waiting).not.toHaveProperty('reopenUntil');
  }
  // What the page says is what the action does.
  const late = await service.reopen(r1, closed.id, { version: 3, reason: REASON });
  expect(problem(late).code).toBe('REOPEN_WINDOW_EXPIRED');

  h.geo.publish(CITY_B);
  await service.service.syncCities();
  const hidden = await own(closed.id);
  expect(hidden).toMatchObject({ id: closed.id, status: 'CLOSED' });
  expect(hidden).not.toHaveProperty('objectId');
  expect(hidden).not.toHaveProperty('districtId');
  expect((await service.ownPage(r2, closed.id)).status).toBe(404);
  h.clock.set(null);
});
