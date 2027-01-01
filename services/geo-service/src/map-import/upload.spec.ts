import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { putTiles, uploadTiles } from './tiles.ts';

let folder: string;
let files: Map<string, string>;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'msrp-upload-'));
  await writeFile(join(folder, 'city.pmtiles'), 'city');
  await writeFile(join(folder, 'east.pmtiles'), 'east');
  files = new Map([
    ['a/city.pmtiles', join(folder, 'city.pmtiles')],
    ['a/east.pmtiles', join(folder, 'east.pmtiles')],
  ]);
});
afterAll(() => rm(folder, { recursive: true, force: true }));
afterEach(() => vi.unstubAllEnvs());

interface Sent {
  readonly constructor: { readonly name: string };
  readonly input: object;
}
function storage() {
  const sent: Sent[] = [];
  const send = (command: Sent) => {
    sent.push(command);
    return Promise.resolve();
  };
  return { send, names: () => sent.map((it) => it.constructor.name), sent };
}
const headers = {
  ...{ Bucket: 'tiles', ContentType: 'application/vnd.pmtiles' },
  CacheControl: 'public, max-age=31536000, immutable',
};

test('stage3-map-publish AC-NFR-01 (the calls only) ADM-01 O-8: a publication only uploads objects', async () => {
  const { sent, send, names } = storage();
  await putTiles(files, 'tiles', send);
  expect(names()).toEqual(['PutObjectCommand', 'PutObjectCommand']);
  expect(sent.map(({ input }) => input)).toEqual([
    { ...headers, Key: 'a/city.pmtiles', Body: Buffer.from('city') },
    { ...headers, Key: 'a/east.pmtiles', Body: Buffer.from('east') },
  ]);
  const failing = vi.fn(() => Promise.reject(new Error('refused')));
  await expect(putTiles(files, 'tiles', failing)).rejects.toThrow('refused');
  expect(failing).toHaveBeenCalledOnce();
});

test('stage3-map-publish AC-NFR-01 (the calls of the command only): the command still makes the bucket and its policy', async () => {
  for (const name of ['S3_ENDPOINT', 'S3_REGION', 'S3_ACCESS_KEY', 'S3_SECRET_KEY']) {
    vi.stubEnv(name, 'http://storage.invalid');
  }
  vi.stubEnv('TILES_BUCKET', 'tiles');
  const { send, names } = storage();
  await uploadTiles(files, send);
  expect(names()).toEqual([
    ...['CreateBucketCommand', 'PutBucketPolicyCommand', 'PutObjectCommand', 'PutObjectCommand'],
  ]);
});
