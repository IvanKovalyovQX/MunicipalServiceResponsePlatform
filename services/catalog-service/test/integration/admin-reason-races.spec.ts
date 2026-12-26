import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, oneAfterAnother, PRIVATE, text } from './admin-support.ts';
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

const ADDED = [201, undefined];
const SAVED = [200, undefined];
const records = () => h.rows('SELECT 1 FROM catalog_audit_log');

test('stage1-admin-reasons AC-07 D-10: of two disablings of the last two reasons one succeeds', async () => {
  for (const name of ['Not a municipal problem', 'Insufficient information']) {
    await pl.changedReason(name, { enabled: false });
  }
  const [spam, duplicate] = [await pl.seeReason('Spam'), await pl.seeReason('Duplicate')];
  const disable =
    ({ id, name, version }: typeof spam) =>
    () =>
      pl.putReason(id, { name, version, enabled: false });
  expect(await oneAfterAnother(h, disable(spam), disable(duplicate))).toEqual([
    ...[SAVED, [409, 'CONFLICT', 'enabled INVALID']],
  ]);
  const enabled = (await pl.allReasons()).filter((it) => it.enabled);
  expect(enabled.map(({ name }) => name.en)).toEqual(['Duplicate']);
  expect(await records()).toHaveLength(3);
});

test('stage1-admin-reasons AC-08 D-06: of two additions of one name one succeeds', async () => {
  const add = () => pl.postReason({ name: PRIVATE });
  expect(await oneAfterAnother(h, add, add)).toEqual([
    ...[ADDED, [409, 'CONFLICT', 'name.uk REUSED', 'name.en REUSED']],
  ]);
  expect(await pl.allReasons()).toHaveLength(5);
  expect(await records()).toHaveLength(1);
});

test('stage1-admin-reasons AC-08 D-10: of two changes with one version one succeeds', async () => {
  const { id, name, version } = await pl.seeReason('Spam');
  const rename = () => pl.putReason(id, { name: PRIVATE, enabled: true, version });
  const disable = () => pl.putReason(id, { name, enabled: false, version });
  expect(await oneAfterAnother(h, rename, disable)).toEqual([SAVED, [409, 'VERSION_CONFLICT']]);
  expect(await pl.seeReason('Private property')).toMatchObject({ id, enabled: true, version: 2 });
});

test('stage1-admin-reasons AC-04 D-07: two additions of different names both stand last, in different places', async () => {
  const one = () => pl.postReason({ name: PRIVATE });
  const two = () => pl.postReason({ name: text('Інше', 'Other') });
  expect(await oneAfterAnother(h, one, two)).toEqual([ADDED, ADDED]);
  const rows = await h.rows(
    `SELECT position, name->>'en' AS name FROM rejection_reason
     WHERE position > 4 ORDER BY position`,
  );
  expect(rows).toEqual([
    { position: 5, name: 'Private property' },
    { position: 6, name: 'Other' },
  ]);
});
