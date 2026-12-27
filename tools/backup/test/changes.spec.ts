import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { allPassBut, verdicts } from './support/lines.ts';
import { World, type Case } from './support/world.ts';

let world: World;
beforeAll(async () => {
  world = await World.create();
});
afterAll(() => world?.close());

const deleteObject = (it: Case, bucket: 'media' | 'tiles', Key: string) =>
  world.minio.s3.send(new DeleteObjectCommand({ Bucket: it.data.buckets[bucket], Key }));
const hasRecord = async (it: Case) =>
  existsSync(join(it.folder, 'sets', (await it.sets())[0] ?? '', 'checked.enc'));

test('AC-08 NFR-07: a photo removed before its copy is listed as removed, and the check passes', async () => {
  const it = await world.case();
  const { unattached } = world.d;
  const match = `--dbname=${new URL(it.data.urls.notification).pathname.slice(1)}`;
  const running = await it.start('create', { rules: [{ match, action: 'hold' }] });
  await running.shim.arrived(match);
  // As media-service does it: the record first, then the objects.
  await it.data.sql(
    'media',
    'UPDATE media SET deleted_at = now(), file_key = NULL, preview_key = NULL WHERE id = $1',
    [unattached],
  );
  for (const name of ['file', 'preview'])
    await deleteObject(it, 'media', `${unattached}/1/${name}`);
  await running.shim.release(match);

  const { code, output } = await running.done;
  expect(output).toContain('2 files were removed by their owners meanwhile');
  expect(code).toBe(0);
  const manifest = await it.manifest();
  expect(manifest.removed.map(({ key }) => key).sort()).toEqual([
    ...[`${unattached}/1/file`, `${unattached}/1/preview`],
  ]);
  expect(manifest.missing).toEqual([]);
  const checked = await it.run('check');
  expect(verdicts(checked.output)).toEqual(allPassBut());
  expect(checked.output).toContain('PASS Files (2 photos and videos)');
  expect(checked.code).toBe(0);
});

test('AC-08 invariant 1: a missing evidence object gives exit 1, and the check fails Files and Evidence', async () => {
  const it = await world.case();
  const { evidence } = world.d;
  await deleteObject(it, 'media', `${evidence}/1/file`);
  const { code, output } = await it.run('create');
  expect(output).toContain(`${evidence}/1/file`);
  expect(output).toContain('it will not pass the check');
  expect(code).toBe(1);
  expect(await it.sets()).toHaveLength(1);

  const checked = await it.run('check');
  expect(verdicts(checked.output)).toEqual(allPassBut({ Files: 'FAIL', Evidence: 'FAIL' }));
  expect(checked.code).toBe(1);
  expect(await hasRecord(it)).toBe(false);
});

test('AC-08 P-5: a missing map archive is named, and the check fails Map', async () => {
  const it = await world.case();
  const [key = ''] = world.d.mapKeys;
  await deleteObject(it, 'tiles', key);
  const { code, output } = await it.run('create');
  expect(output).toContain(key);
  expect(code).toBe(1);
  const checked = await it.run('check');
  expect(verdicts(checked.output)).toEqual(allPassBut({ Map: 'FAIL' }));
  expect(checked.code).toBe(1);
  expect(await hasRecord(it)).toBe(false);
});

test('AC-08 4.5: files of a submission that is not saved do not fail a healthy backup', async () => {
  const it = await world.case();
  // complaint-service writes the file rows first. The complaint itself never came.
  await it.data.sql(
    'complaint',
    `INSERT INTO complaint_media (complaint_id, media_id, position, media_type, kind, status)
     VALUES (gen_random_uuid(), $1, 1, 'PHOTO', 'REPORT', 'READY')`,
    [world.d.unattached],
  );
  expect((await it.run('create')).code).toBe(0);
  const { code, output } = await it.run('check');
  expect(verdicts(output)).toEqual(allPassBut());
  expect(code).toBe(0);
});
