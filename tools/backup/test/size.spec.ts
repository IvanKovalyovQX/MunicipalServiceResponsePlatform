import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { World } from './support/world.ts';

const MB = 1024 * 1024;
const SIZE = 512 * MB;
let world: World;
beforeAll(async () => {
  world = await World.create();
});
afterAll(() => world?.close());

test('AC-NFR-02 D-3: a 512 MB video stays under 300 MB of memory, and both commands print their time', async () => {
  const it = await world.case();
  const id = await it.data.addPhoto();
  const path = join(world.folder, 'video');
  const file = await open(path, 'wx');
  const block = randomBytes(8 * MB);
  for (let written = 0; written < SIZE; written += block.length) await file.write(block);
  await file.close();
  await world.minio.s3.send(
    new PutObjectCommand({
      ...{ Bucket: it.data.buckets.media, Key: `${id}/1/file` },
      ...{ Body: createReadStream(path), ContentLength: SIZE },
    }),
  );
  await rm(path);

  const created = await it.run('create');
  expect(created.output).toMatch(/finished in \d+ s/);
  expect(created.code).toBe(0);
  expect((await it.manifest()).files.map(({ size }) => size)).toContain(SIZE);
  const checked = await it.run('check');
  expect(checked.output).toMatch(/^Checked in \d+ s$/m);
  expect(checked.code).toBe(0);
  for (const { maxRssMb } of [created, checked]) {
    expect(maxRssMb).toBeGreaterThan(30);
    expect(maxRssMb).toBeLessThan(300);
  }
});
