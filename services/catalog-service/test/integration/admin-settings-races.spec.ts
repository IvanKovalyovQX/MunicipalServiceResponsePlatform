import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, INITIAL, oneAfterAnother } from './admin-support.ts';
import { Harness, type Instance } from './harness.ts';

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

test('stage1-admin-settings AC-09 D-10: of two changes with the same seen values one succeeds', async () => {
  const SAVED = [200, undefined];
  const STALE = [409, 'VERSION_CONFLICT'];
  const send = (seen: object, over: object) => () =>
    pl.putSettings({ seen, wanted: { ...seen, ...over } });
  const deadline = send(INITIAL, { resolutionHours: 720 });
  const photos = send(INITIAL, { maxPhotos: 6 });
  expect(await oneAfterAnother(h, deadline, photos)).toEqual([SAVED, STALE]);
  const now = await pl.seeSettings();
  expect(now).toEqual({ ...INITIAL, resolutionHours: 720 });
  // Also when both want the same.
  const same = send(now, { maxVideos: 2 });
  expect(await oneAfterAnother(h, same, same)).toEqual([SAVED, STALE]);
  expect(await h.rows('SELECT 1 FROM catalog_audit_log')).toHaveLength(2);
});
