import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { checkedSet } from './support/restored.ts';
import { World } from './support/world.ts';

const MB = 1024 * 1024;
const SIZE = 512 * MB;
let world: World;
beforeAll(async () => {
  world = await World.create({ hasBroker: true });
});
afterAll(() => world?.close());

test('AC-NFR-02 D-3: a 512 MB video is restored under 300 MB of memory, and the output gives the time', async () => {
  const it = await world.case();
  const id = await it.data.addPhoto();
  await it.data.sql('media', `UPDATE media SET kind = 'VIDEO' WHERE id = $1`, [id]);
  const path = join(world.folder, 'video');
  const file = await open(path, 'wx');
  const block = randomBytes(8 * MB);
  const hash = createHash('sha256');
  for (let written = 0; written < SIZE; written += block.length) {
    await file.write(block);
    hash.update(block);
  }
  await file.close();
  const Key = `${id}/1/file`;
  await world.minio.s3.send(
    new PutObjectCommand({
      ...{ Bucket: it.data.buckets.media, Key },
      ...{ Body: createReadStream(path), ContentLength: SIZE },
    }),
  );
  await rm(path);
  const set = await checkedSet(it);

  const target = await world.target(it);
  const { code, output, maxRssMb } = await target.restore(set);
  expect(code, output).toBe(0);
  expect(output).toMatch(/is restored in \d+ s\./);
  expect(maxRssMb).toBeGreaterThan(30);
  expect(maxRssMb).toBeLessThan(300);

  const { Body, ContentLength, ContentType } = await world.minio.s3.send(
    new GetObjectCommand({ Bucket: target.data.buckets.media, Key }),
  );
  const found = createHash('sha256');
  for await (const chunk of Body as AsyncIterable<Buffer>) found.update(chunk);
  expect([ContentLength, ContentType]).toEqual([SIZE, 'video/mp4']);
  expect(found.digest('hex')).toBe(hash.digest('hex'));
});
