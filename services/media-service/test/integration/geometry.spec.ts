import { afterAll, beforeAll, expect, test } from 'vitest';
import { photo, picture, probe, video } from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

async function clean(kind: 'PHOTO' | 'VIDEO', bytes: Buffer) {
  const actor = resident();
  const { id, status } = await service.process(actor, kind, bytes);
  expect(status).toBe('READY');
  return service.result(actor, id);
}
async function expectPreview(preview: Buffer, width: number, height: number) {
  const small = await picture(preview);
  expect(Math.max(small.width, small.height)).toBeLessThanOrEqual(480);
  expect(Math.max(small.width, small.height)).toBeGreaterThanOrEqual(478);
  expect(Math.abs(small.width / small.height - width / height)).toBeLessThan(0.02);
}

test.each([
  [6000, 4000, 4096, 2731],
  [3000, 6000, 2048, 4096],
  [800, 600, 800, 600],
])('AC-22 DF-17: a photo of %i×%i becomes %i×%i', async (width, height, toWidth, toHeight) => {
  const { file, preview } = await clean('PHOTO', await photo('jpg', width, height));
  const shown = await picture(file);
  expect(Math.abs(shown.width - toWidth)).toBeLessThanOrEqual(1);
  expect(Math.abs(shown.height - toHeight)).toBeLessThanOrEqual(1);
  await expectPreview(preview, toWidth, toHeight);
});

/** Sides that ordinary H.264 with 4:2:0 cannot have. */
const ODD = ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8'];
test.each([
  [3840, 2160, 1920, 1080, undefined],
  [2160, 3840, 1080, 1920, undefined],
  [4096, 2160, 1920, 1012, undefined],
  [641, 361, 640, 360, ODD],
  [640, 360, 640, 360, undefined],
])(
  'AC-22 D-03: a video of %i×%i becomes %i×%i',
  async (width, height, toWidth, toHeight, codec) => {
    const name = `size-${width}x${height}.${codec ? 'webm' : 'mp4'}`;
    const source = await video({
      ...{ name, seconds: 1, rate: 5, ...(codec && { codec }) },
      ...(codec ? { scaledTo: [width, height] as const } : { width, height }),
    });
    expect((await probe(source)).streams[0]).toMatchObject({ width, height });
    const { file, preview } = await clean('VIDEO', source);
    expect((await probe(file)).streams[0]).toMatchObject({
      ...{ width: toWidth, height: toHeight, sample_aspect_ratio: '1:1' },
    });
    await expectPreview(preview, toWidth, toHeight);
  },
);

test('AC-22: at most 60 pictures a second, and slower videos stay as they are', async () => {
  const rateOf = async (rate: number) => {
    const { file } = await clean('VIDEO', await video({ name: `rate-${rate}.mp4`, rate }));
    const [top = 0, bottom = 1] = String((await probe(file)).streams[0]?.avg_frame_rate)
      .split('/')
      .map(Number);
    return top / bottom;
  };
  expect(await rateOf(120)).toBeCloseTo(60, 0);
  expect(await rateOf(25)).toBeCloseTo(25, 0);
});
