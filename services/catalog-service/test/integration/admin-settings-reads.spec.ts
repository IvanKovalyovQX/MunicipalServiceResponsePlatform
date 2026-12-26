import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, INITIAL, refusalOf } from './admin-support.ts';
import { A, B, Harness, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const store = (key: string, value: number, cityId = A) =>
  h.rows('UPDATE setting SET value = $1 WHERE key = $2 AND city_id = $3', [value, key, cityId]);

test('stage1-admin-settings AC-01 AC-02 D-12: the stored values of the city, as they are', async () => {
  expect(await pl.settings()).toEqual({ status: 200, body: INITIAL, cacheControl: 'no-store' });
  await store('resolution_hours', 36);
  await store('max_photo_bytes', 1_500_000);
  await store('complaints_per_day', 500);
  await store('max_photos', 0);
  await store('max_video_bytes', 1_000_000_000);
  expect(await pl.seeSettings()).toEqual({
    ...{ ...INITIAL, resolutionHours: 36, maxPhotoBytes: 1_500_000, complaintsPerDay: 500 },
    // Residents are told the ceiling of 256 MB; the admin sees what is stored.
    ...{ maxPhotos: 0, maxVideoBytes: 1_000_000_000 },
  });
  expect((await service.limits()).body.maxVideoBytes).toBe(268_435_456);
  expect(await pl.seeSettings(B)).toEqual(INITIAL);
});

test('stage1-admin-settings AC-02 spec 4.2: without one of the values there is no answer and no change', async () => {
  await h.rows(`DELETE FROM setting WHERE key = 'max_videos' AND city_id = $1`, [A]);
  const DOWN = [503, 'SERVICE_UNAVAILABLE'];
  expect(refusalOf(await pl.settings())).toEqual(DOWN);
  const before = await h.snapshot();
  const wanted = { ...INITIAL, complaintsPerDay: 20 };
  expect(refusalOf(await pl.putSettings({ seen: INITIAL, wanted }))).toEqual(DOWN);
  expect(await h.snapshot()).toEqual(before);
});
