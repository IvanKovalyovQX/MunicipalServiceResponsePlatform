import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  fixture,
  photo,
  plainPhoto,
  picture,
  pngHeader,
  probe,
  quadrants,
  video,
  videoFrom,
} from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());
const process = (kind: 'PHOTO' | 'VIDEO', bytes: Buffer) =>
  service.process(resident(), kind, bytes);

describe('AC-26 CMP-03 D-03: photos of at most 100 megapixels', () => {
  test('10000×10000 is accepted', async () => {
    const actor = resident();
    const item = await service.process(actor, 'PHOTO', await photo('png', 10_000, 10_000));
    expect(item).toMatchObject({ status: 'READY' });
    const { file } = await service.result(actor, item.id);
    expect(await picture(file)).toMatchObject({ width: 4096, height: 4096 });
  });
  test('10001×10000 is too large', async () => {
    const wide = await plainPhoto(10_001, 10_000);
    expect([wide.readUInt32BE(16), wide.readUInt32BE(20)]).toEqual([10_001, 10_000]);
    expect(wide.length).toBeLessThan(10_485_760);
    expect(await process('PHOTO', wide)).toMatchObject({ status: 'FAILED', reason: 'TOO_LARGE' });
  });
  test('a header that claims 60000×60000 is refused before decoding', async () => {
    const startedAt = Date.now();
    const item = await process('PHOTO', pngHeader(60_000, 60_000));
    expect(item).toMatchObject({ status: 'FAILED', reason: 'TOO_LARGE' });
    expect(Date.now() - startedAt).toBeLessThan(10_000);
    expect(await process('PHOTO', await photo('png'))).toMatchObject({ status: 'READY' });
  });
});

describe('AC-27 OI-01: videos of at most 4096×2160', () => {
  test.each([
    [4096, 2160, { status: 'READY' }],
    [2160, 4096, { status: 'READY' }],
    [4098, 2160, { status: 'FAILED', reason: 'TOO_LARGE' }],
    [3840, 2162, { status: 'FAILED', reason: 'TOO_LARGE' }],
  ])('%i×%i', async (width, height, expected) => {
    const name = `limit-${width}x${height}.mp4`;
    const bytes = await video({
      ...{ name, seconds: 1, rate: 2, width: 640, height: 360 },
      scaledTo: [width, height],
    });
    expect((await probe(bytes)).streams[0]).toMatchObject({ width, height });
    expect(await process('VIDEO', bytes)).toMatchObject(expected);
  });
});

describe('AC-28 OI-02: at most five minutes, as decoded', () => {
  const long = (seconds: number) =>
    video({ name: `long-${seconds}.mp4`, width: 64, height: 64, seconds, rate: 2 });

  test.each([300, 300.5])('%f s is accepted with its whole length', async (seconds) => {
    const actor = resident();
    const item = await service.process(actor, 'VIDEO', await long(seconds));
    expect(item).toMatchObject({ status: 'READY' });
    const { file } = await service.result(actor, item.id);
    expect(Math.abs(Number((await probe(file)).format.duration) - seconds)).toBeLessThan(0.1);
  });
  test('301 s is too long', async () => {
    const item = await process('VIDEO', await long(301));
    expect(item).toMatchObject({ status: 'FAILED', reason: 'TOO_LONG' });
  });
  test('ten minutes behind a header that claims 100 s', async () => {
    const name = 'lying.webm';
    const codec = ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8'];
    const bytes = await video({ name, codec, width: 64, height: 64, seconds: 600, rate: 2 });
    const lying = claimSeconds(bytes, 100);
    expect(Number((await probe(lying)).format.duration)).toBe(100);
    const item = await process('VIDEO', lying);
    expect(item.status).toBe('FAILED');
    expect(['TOO_LONG', 'DAMAGED']).toContain(item.reason);
  });
});

/** Overwrites the length in the header of a WebM file, and the tag of the stream. */
function claimSeconds(webm: Buffer, seconds: number): Buffer {
  const bytes = Buffer.from(webm);
  const at = bytes.indexOf(Buffer.from([0x44, 0x89, 0x88]));
  if (at < 0) throw new Error('No length in the header');
  bytes.writeDoubleBE(seconds * 1000, at + 3);
  const text = '00:10:00.0';
  for (let tag = bytes.indexOf(text); tag >= 0; tag = bytes.indexOf(text, tag + 1)) {
    bytes.write('00:01:40.0', tag);
  }
  return bytes;
}

test('AC-29 DF-05 CMP-04: damaged files fail, and only they', async () => {
  const actor = resident();
  const half = (bytes: Buffer) => bytes.subarray(0, Math.floor(bytes.length / 2));
  const noise = Buffer.alloc(200_000);
  for (let at = 0; at < noise.length; at++) noise[at] = (at * 7919 + (at >> 3) * 31) & 0xff;
  const jpeg = await photo('jpg', 1600, 1200);
  const vp9 = ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8'];
  // Noise makes the data long, so that half of the file is about half of the pictures.
  const noisy = `${quadrants(320, 240, 10, 10)},noise=alls=40:allf=t,format=yuv420p`;
  const webm = await videoFrom('noisy.webm', noisy, ...vp9);
  const h264 = ['-c:v', 'libx264', '-preset', 'ultrafast'];
  const mp4 = await videoFrom('noisy.mp4', noisy, ...h264);
  const mp4IndexFirst = await videoFrom(
    'noisy-first.mp4',
    ...([noisy, ...h264, '-movflags', '+faststart'] as const),
  );
  const broken: ['PHOTO' | 'VIDEO', Buffer][] = [
    ['PHOTO', half(jpeg)],
    ['PHOTO', half(await fixture('heic-tiled.heic'))],
    ['PHOTO', Buffer.concat([jpeg.subarray(0, 700), noise])],
    ['VIDEO', half(mp4)],
    ['VIDEO', half(mp4IndexFirst)],
    ['VIDEO', half(webm)],
  ];
  const ids: string[] = [];
  for (const [kind, bytes] of broken) ids.push(await service.upload(actor, kind, bytes));
  const good = await service.upload(actor, 'PHOTO', await photo('png'));
  await Promise.all([service.work('PHOTO'), service.work('VIDEO')]);
  const items = await Promise.all(ids.map(async (id) => (await service.get(actor, id)).body));
  expect(items.map(({ status, reason }) => `${status} ${reason}`)).toEqual(
    broken.map(() => 'FAILED DAMAGED'),
  );
  expect((await service.get(actor, good)).body.status).toBe('READY');
});
