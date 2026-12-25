import { randomUUID } from 'node:crypto';
import {
  categoryIn,
  complaintRows,
  contentOf,
  eventsOf,
  newPhoto,
  objectNo,
  send,
  stateOf,
} from './fixtures/complaints.ts';
import { ownRow } from './fixtures/media.ts';
import { CITY_A, signedInResident, unitsOf } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { expectSchema } from './openapi.ts';

test('AC-01 CMP-02, LIF-01, SLA-01, LIF-10: a submitted complaint', async () => {
  const { visitor } = await signedInResident();
  const object = await objectNo(1);
  const photo = await newPhoto(visitor);
  const response = await send(
    visitor,
    await contentOf(visitor, { objectId: object.id, mediaIds: [photo] }),
  );
  expect(response.status()).toBe(201);
  expect(response.headers()['cache-control']).toBe('no-store');
  const { id, number } = expectSchema('SubmittedComplaint', await response.json());
  expect(number).toBeGreaterThanOrEqual(100_001);

  const unit = (await unitsOf(CITY_A)).find(
    ({ districtId, name }) => districtId === object.districtId && name.en.startsWith('Road'),
  );
  expect(unit).toBeDefined();
  const [row] = await complaintRows(
    `SELECT status, moderation_status, is_priority, unit_id,
       extract(epoch FROM due_at - created_at)::int / 3600 AS hours FROM complaint WHERE id = $1`,
    [id],
  );
  expect(row).toEqual({
    ...{ status: 'OPEN', moderation_status: 'PENDING', is_priority: false },
    ...{ unit_id: unit?.id, hours: 336 },
  });
  const log = await complaintRows(
    'SELECT action, actor_type, actor_id, from_status FROM complaint_log WHERE complaint_id = $1',
    [id],
  );
  expect(log).toEqual([
    { action: 'submit', actor_type: 'RESIDENT', actor_id: null, from_status: null },
  ]);
  expect(await ownRow(photo)).toMatchObject({
    ...{ complaint_id: id, purpose: 'REPORT', expires_at: null },
  });
  await expect.poll(async () => (await eventsOf(id)).length, { timeout: 15_000 }).toBe(1);
  const [event] = await eventsOf(id);
  const categoryId = await categoryIn(visitor);
  expect([event?.type, event?.data]).toEqual([
    'complaint.created.v1',
    {
      ...{ complaintId: id, cityId: CITY_A, districtId: object.districtId },
      ...{ categoryId, unitId: unit?.id },
    },
  ]);
});

test('AC-14 CMP-09: a repeat through the gateway gives the first complaint', async () => {
  const { visitor } = await signedInResident();
  const body = await contentOf(visitor);
  const key = randomUUID();
  const first = await send(visitor, body, key);
  const again = await send(visitor, body, key);
  expect([first.status(), again.status()]).toEqual([201, 200]);
  expect(await again.json()).toEqual(await first.json());
  expect(await stateOf(visitor)).toEqual([{ complaints: 1, submissions: 1 }]);
});

/** Until the next midnight in Kyiv, by its own clock. The clocks do not change within the test. */
function secondsLeft(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    ...{ timeZone: 'Europe/Kyiv', timeStyle: 'medium' },
  });
  const [hours = 0, minutes = 0, seconds = 0] = parts.format(new Date()).split(':').map(Number);
  return 86_400 - (hours * 3600 + minutes * 60 + seconds);
}

test('AC-26 CMP-10: the eleventh of a day is refused with the time that is left', async () => {
  test.setTimeout(180_000);
  // A midnight in the middle would begin a new day.
  if (secondsLeft() < 60) await new Promise((resolve) => setTimeout(resolve, 61_000));
  const { visitor } = await signedInResident();
  for (let count = 1; count <= 10; count++) {
    expect((await send(visitor, await contentOf(visitor))).status(), `${count}`).toBe(201);
  }
  const before = await stateOf(visitor);
  const refused = await send(visitor, await contentOf(visitor));
  expect(refused.status()).toBe(429);
  expect(await refused.json()).toMatchObject({ code: 'DAILY_LIMIT_REACHED' });
  const isChangeDay = secondsLeft() > 86_400;
  expect(isChangeDay).toBe(false);
  expect(Math.abs(Number(refused.headers()['retry-after']) - secondsLeft())).toBeLessThanOrEqual(5);
  expect(await stateOf(visitor)).toEqual(before);
});
