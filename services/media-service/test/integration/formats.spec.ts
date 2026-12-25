import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  BLUE,
  fixture,
  GREEN,
  GREY,
  isNear,
  photo,
  picture,
  probe,
  RED,
  sound,
  video,
  videoFrom,
  videoWithEverything,
} from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

const VP9 = ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8'];
const upright = [RED, GREEN, BLUE, GREY];
const turned = [BLUE, RED, GREY, GREEN];

async function expectPatches(bytes: Buffer, [a, b, c, d]: number[][]) {
  const shown = await picture(bytes);
  const places = [
    [0.25, 0.25, a],
    [0.75, 0.25, b],
    [0.25, 0.75, c],
    [0.75, 0.75, d],
  ] as const;
  for (const [x, y, expected = []] of places) {
    const found = shown.at(x, y);
    expect(isNear(found, expected), `${x},${y}: ${found.join()} for ${expected.join()}`).toBe(true);
  }
  return shown;
}

describe('AC-15 CMP-03 PRV-05: every accepted format becomes a cleaned copy', () => {
  test.each([
    ['JPEG', () => photo('jpg'), upright],
    ['PNG', () => photo('png'), upright],
    ['WebP', () => photo('webp'), upright],
    ['tiled HEIC of a phone', () => fixture('heic-tiled.heic'), turned],
  ])('photo: %s', async (_name, make, patches) => {
    const actor = resident();
    const item = await service.process(actor, 'PHOTO', await make());
    expect(item).toMatchObject({ status: 'READY', kind: 'PHOTO', attached: false });
    const { file, preview } = await service.result(actor, item.id);
    expect(file.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    await expectPatches(file, patches);
    const small = await expectPatches(preview, patches);
    expect(Math.max(small.width, small.height)).toBeLessThanOrEqual(480);
  });

  test.each([
    ['MP4 with H.264', () => videoWithEverything(), upright, 10],
    ['MOV with HEVC and HDR', () => fixture('mov-hdr.mov'), turned, 10],
    ['WebM with VP9', () => video({ name: 'vp9.webm', codec: VP9 }), upright, 2],
    ['WebM with VP8', () => video({ name: 'vp8.webm', codec: ['-c:v', 'libvpx'] }), upright, 2],
    [
      'MP4 with AV1',
      () => video({ name: 'av1.mp4', codec: ['-c:v', 'libsvtav1', '-preset', '12'] }),
      upright,
      2,
    ],
  ])('video: %s', async (_name, make, patches, seconds) => {
    const actor = resident();
    const item = await service.process(actor, 'VIDEO', await make());
    expect(item).toMatchObject({ status: 'READY', kind: 'VIDEO' });
    const { file, preview } = await service.result(actor, item.id);
    const { streams, format } = await probe(file);
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({
      ...{ codec_name: 'h264', pix_fmt: 'yuv420p', color_space: 'bt709' },
      ...{ color_primaries: 'bt709', color_transfer: 'bt709' },
    });
    expect(Math.abs(Number(format.duration) - seconds)).toBeLessThan(0.2);
    // The index before the data: the video starts before it is downloaded.
    expect(file.indexOf('moov')).toBeLessThan(file.indexOf('mdat'));
    await expectPatches(file, patches);
    await expectPatches(preview, patches);
  });
});

test('AC-17 DF-02 DF-17: animated pictures become still, and see-through becomes white', async () => {
  const actor = resident();
  // Red first, then blue: the still picture is the first one.
  const moving = 'color=c=red:s=200x100:r=2:d=1[a];color=c=blue:s=200x100:r=2:d=1[b];[a][b]concat';
  const webp = await videoFrom('moving.webp', moving, '-c:v', 'libwebp_anim', '-loop', '0');
  const png = await videoFrom('moving.apng', moving, '-f', 'apng', '-plays', '0');
  for (const bytes of [webp, png]) {
    const { id, status } = await service.process(actor, 'PHOTO', bytes);
    expect(status).toBe('READY');
    const shown = await picture((await service.result(actor, id)).file);
    expect([shown.width, shown.height]).toEqual([200, 100]);
    expect(isNear(shown.at(0.5, 0.5), [255, 0, 0])).toBe(true);
  }
  const half =
    'color=c=red:s=100x100,format=rgba[a];color=c=black@0:s=100x100,format=rgba[b];[a][b]hstack';
  const clear = await videoFrom('clear.png', half, '-frames:v', '1');
  const { id } = await service.process(actor, 'PHOTO', clear);
  const { file, preview } = await service.result(actor, id);
  for (const shown of [await picture(file), await picture(preview)]) {
    expect(isNear(shown.at(0.25, 0.5), [255, 0, 0])).toBe(true);
    expect(isNear(shown.at(0.75, 0.5), [255, 255, 255], 2)).toBe(true);
  }
});

describe('AC-16 CMP-03 DF-02: the content decides what a file is', () => {
  const other = (name: string, ...args: string[]) => video({ name, codec: args });
  test.each<[string, 'PHOTO' | 'VIDEO', () => Buffer | Promise<Buffer>]>([
    ['a GIF', 'PHOTO', () => photo('gif')],
    ['an AVIF', 'PHOTO', () => photo('avif')],
    ['a PDF', 'PHOTO', () => Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n')],
    ['a text', 'PHOTO', () => Buffer.from('just a text')],
    ['a ZIP', 'PHOTO', () => Buffer.from('PK\x03\x04 not a picture', 'latin1')],
    ['an SVG', 'PHOTO', () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['one byte', 'PHOTO', () => Buffer.from([0xff])],
    ['a playlist', 'VIDEO', () => Buffer.from('#EXTM3U\nhttp://127.0.0.1:1/x.ts\n')],
    ['another coding', 'VIDEO', () => other('mpeg2.mp4', '-c:v', 'mpeg2video')],
    ['a photo as a video', 'VIDEO', () => photo('png')],
    ['a video as a photo', 'PHOTO', () => video({ name: 'plain-small.mp4' })],
    ['sound only', 'VIDEO', () => sound()],
  ])('%s is refused', async (_name, kind, make) => {
    const item = await service.process(resident(), kind, await make());
    expect(item).toMatchObject({ status: 'FAILED', reason: 'UNSUPPORTED_FORMAT' });
    expect(await h.objects('result', item.id)).toEqual([]);
    expect(await h.objects('upload', item.id)).toEqual([]);
  });
});
