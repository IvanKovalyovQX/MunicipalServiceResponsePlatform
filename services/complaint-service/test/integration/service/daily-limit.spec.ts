import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import {
  CITY_B,
  content,
  Harness,
  KB,
  OB,
  problem,
  resident,
  type Actor,
  type Instance,
} from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});
afterEach(() => {
  h.catalog.settings.complaintsPerDay = 10;
  h.clock.set(null);
});

const submit = async (actor: Actor) => service.submit(actor, content([await h.photo(actor)]));
async function nineComplaints(actor: Actor): Promise<string[]> {
  const ids = [];
  for (let count = 0; count < 9; count++) ids.push(await h.complaint(service, actor));
  return ids;
}

test('AC-26 CMP-10, DF-05: the tenth is the last of the day, whatever was rejected or repeated', async () => {
  // Noon in Kyiv, twelve hours before the limit ends.
  h.clock.set('2026-12-25T10:00:00Z');
  const [r1, r2] = [resident(), resident()];
  const [first = ''] = await nineComplaints(r1);
  await h.reject(first, h.clock.now());
  // Neither following a complaint nor repeating a request counts.
  expect((await service.subscribe(r1, await h.complaint(service, r2))).status).toBe(204);
  const [key, body] = [randomUUID(), content([await h.photo(r1)])];
  expect((await service.submit(r1, body, key)).status).toBe(201);
  expect((await service.submit(r1, body, key)).status).toBe(200);

  const photo = await h.photo(r1);
  const before = await h.state(photo);
  const refused = await service.submit(r1, content([photo]));
  expect([refused.status, problem(refused).code]).toEqual([429, 'DAILY_LIMIT_REACHED']);
  expect(refused.retryAfter).toBe(12 * 3600);
  expect(await h.state(photo)).toEqual(before);

  const inB = content([await h.photo(r1, { cityId: CITY_B })], { objectId: OB, categoryId: KB });
  expect((await service.submit(r1, inB)).status).toBe(201);
  expect((await submit(r2)).status).toBe(201);
});

test('AC-27 CMP-10, ADM-08: five at the same moment, and changes of the setting', async () => {
  h.clock.set('2026-12-26T10:00:00Z');
  const r1 = resident();
  await nineComplaints(r1);
  const photos = await Promise.all(Array.from({ length: 5 }, () => h.photo(r1)));
  // All five have passed the early check when the first of them can be saved.
  const gate = media.holdAnswer('/internal/media/attachments', 5);
  const sent = photos.map((photo) => service.submit(r1, content([photo])));
  await gate.arrived(5);
  gate.release();
  const replies = await Promise.all(sent);
  expect(replies.map(({ status }) => status).sort()).toEqual([201, 429, 429, 429, 429]);
  for (const [index, photo] of photos.entries()) {
    const { status, body } = replies[index] ?? {};
    const { complaint_id, expires_at } = await h.mediaRow(photo);
    if (status === 201) expect(complaint_id).toBe(body?.id);
    else expect([complaint_id, expires_at]).toEqual([null, expect.any(Date)]);
  }
  expect(await h.rows(`SELECT 1 FROM submission WHERE state <> 'SAVED'`)).toEqual([]);

  h.catalog.settings.complaintsPerDay = 12;
  expect((await submit(r1)).status).toBe(201);
  h.catalog.settings.complaintsPerDay = 0;
  expect((await submit(r1)).status).toBe(429);
  expect((await submit(resident())).status).toBe(429);
});

test('AC-28 CMP-10: the day of the city ends at its midnight, also when the clocks change', async () => {
  h.catalog.settings.complaintsPerDay = 1;
  const r1 = resident();
  const answers = [];
  for (const time of [
    ...['2027-03-27T21:59:50Z', '2027-03-27T22:00:00Z', '2027-03-28T20:59:50Z'],
    ...['2027-03-28T21:00:00Z', '2027-10-30T21:00:00Z', '2027-10-31T21:59:50Z'],
    '2027-10-31T22:00:00Z',
  ]) {
    h.clock.set(time);
    const { status, retryAfter } = await submit(r1);
    answers.push(status === 429 ? retryAfter : status);
  }
  expect(answers).toEqual([201, 201, 10, 201, 201, 10, 201]);
});
