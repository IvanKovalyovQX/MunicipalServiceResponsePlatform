import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, B, cities, Harness, TOKENS, type Instance } from './harness.ts';

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const START = {
  maxPhotos: 5,
  maxPhotoBytes: 10_485_760,
  maxVideos: 1,
  maxVideoBytes: 104_857_600,
  complaintsPerDay: 10,
};
let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterEach(() => h.close());

const set = (key: string, value: number) =>
  h.rows('UPDATE setting SET value = $3 WHERE city_id = $1 AND key = $2', [A, key, value]);

test('AC-42 CMP-11: the limits are those of the rows, with the size that really applies', async () => {
  await h.sync(service);
  expect(await service.limits()).toEqual({ status: 200, body: START });
  await set('max_photo_bytes', 1000);
  await set('complaints_per_day', 0);
  const changed = { ...START, maxPhotoBytes: 1000, complaintsPerDay: 0 };
  expect((await service.limits()).body).toEqual(changed);
  // More than media-service can scan.
  await set('max_photo_bytes', 1_000_000_000);
  await set('max_video_bytes', 268_435_457);
  expect((await service.limits()).body).toMatchObject({
    maxPhotoBytes: 268_435_456,
    maxVideoBytes: 268_435_456,
  });
  expect((await service.limits(B)).body).toEqual(START);
});

test.each(['max_photos', 'max_photo_bytes', 'max_videos', 'max_video_bytes', 'complaints_per_day'])(
  'AC-42 invariant 9: without %s the answer is 503',
  async (key) => {
    await h.sync(service);
    await h.rows('DELETE FROM setting WHERE city_id = $1 AND key = $2', [A, key]);
    const { status, body } = await service.limits();
    expect([status, body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
  },
);

test('AC-42: an unknown, a disabled and a malformed city', async () => {
  await h.sync(service);
  h.geo.cities = cities().slice(0, 1);
  await h.sync(service);
  expect((await service.limits(B)).status).toBe(404);
  expect((await service.limits(UNKNOWN)).status).toBe(404);
  expect((await service.limits('abc')).status).toBe(400);
  expect((await service.limits(A)).status).toBe(200);
});

test('AC-55: the public limits open for the gateway only', async () => {
  await h.sync(service);
  const path = `/api/v1/cities/${A}/limits`;
  for (const token of [null, TOKENS.identity, TOKENS.media, TOKENS.complaint]) {
    expect((await service.get(path, token)).status).toBe(401);
  }
});
