import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, B, cities, Harness, TOKENS, type Instance } from './harness.ts';

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const START = {
  published: true,
  maxPhotos: 5,
  maxPhotoBytes: 10_485_760,
  maxVideos: 1,
  maxVideoBytes: 104_857_600,
};
let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterEach(() => h.close());

test('stage1-media AC-06 ADM-08: the limits are those of the rows, city by city', async () => {
  await h.sync(service);
  expect(await service.fileLimits(A)).toEqual({ status: 200, body: START });
  const set = 'UPDATE setting SET value = $3 WHERE city_id = $1 AND key = $2';
  for (const [key, value] of [
    ['max_photo_bytes', 1000],
    ['max_videos', 0],
  ]) {
    await h.sql.query(set, [A, key, value]);
  }
  const changed = { ...START, maxPhotoBytes: 1000, maxVideos: 0 };
  expect((await service.fileLimits(A)).body).toEqual(changed);
  expect((await service.fileLimits(B)).body).toEqual(START);
});

test.each(['max_photos', 'max_photo_bytes', 'max_videos', 'max_video_bytes'])(
  'stage1-media AC-06 invariant 9: without %s there is no built-in value',
  async (key) => {
    await h.sync(service);
    await h.sql.query('DELETE FROM setting WHERE city_id = $1 AND key = $2', [A, key]);
    const { status, body } = await service.fileLimits(A);
    expect([status, body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
    expect((await service.fileLimits(B)).status).toBe(200);
  },
);

test('stage1-media AC-07 OI-04: a disabled city keeps its limits and says so', async () => {
  await h.sync(service);
  h.geo.cities = cities().slice(0, 1);
  await h.sync(service);
  expect(await service.fileLimits(B)).toEqual({
    status: 200,
    body: { ...START, published: false },
  });
  expect((await service.fileLimits(A)).body.published).toBe(true);
});

test('stage1-media DF-13: a city that is unknown and one that was not read yet differ', async () => {
  expect((await service.fileLimits(A)).status).toBe(503);
  await h.sync(service);
  expect((await service.fileLimits(UNKNOWN)).status).toBe(404);
  expect((await service.get('/internal/cities/..%2f/file-limits', TOKENS.media)).status).toBe(400);
});

test('stage1-media AC-NFR-01: only media-service reads the limits, and nothing else', async () => {
  await h.sync(service);
  const limits = `/internal/cities/${A}/file-limits`;
  for (const token of [null, 'guess', TOKENS.gateway, TOKENS.identity]) {
    expect((await service.get(limits, token)).status).toBe(401);
  }
  for (const path of [
    `/internal/cities/${A}/units`,
    `/api/v1/cities/${A}/units`,
    `/api/v1/cities/${A}/categories`,
  ]) {
    expect((await service.get(path, TOKENS.media)).status, path).toBe(401);
  }
});
