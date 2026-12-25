import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  BLUE,
  fixture,
  GREEN,
  GREY,
  isNear,
  jpegParts,
  marksIn,
  photoWithEverything,
  picture,
  probe,
  RED,
  taggedWebm,
  tagsOfJpeg,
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

async function clean(kind: 'PHOTO' | 'VIDEO', bytes: Buffer) {
  const actor = resident();
  const { id, status } = await service.process(actor, kind, bytes);
  expect(status).toBe('READY');
  return service.result(actor, id);
}
const expectNoTags = (jpeg: Buffer) => expect(tagsOfJpeg(jpeg)).toEqual([]);

describe('AC-18 PRV-05: photos lose everything but the picture', () => {
  test('a JPEG with every kind of tag and a video after its end', async () => {
    const source = await photoWithEverything();
    // The test would prove nothing if the source did not hold the tags.
    const text = source.toString('latin1');
    for (const marker of ['TestCam', 'Test Author', 'TestComment', 'xmpmeta', 'ICC_PROFILE']) {
      expect(text).toContain(marker);
    }
    expect(jpegParts(source).markers).toEqual(expect.arrayContaining(['e1', 'e2', 'ed', 'fe']));
    const { file, preview } = await clean('PHOTO', source);
    expectNoTags(file);
    expectNoTags(preview);
  });

  test('a HEIC of a phone', async () => {
    const source = await fixture('heic-tiled.heic');
    expect(source.toString('latin1')).toContain('TestCam');
    const { file, preview } = await clean('PHOTO', source);
    expectNoTags(file);
    expectNoTags(preview);
  });
});

test('AC-19 D-03: the picture is turned upright', async () => {
  const { file, preview } = await clean('PHOTO', await photoWithEverything(6));
  const shown = await picture(file);
  expect([shown.width, shown.height]).toEqual([3000, 4000]);
  // Orientation 6: what the sensor saw at the top left is at the top right.
  const small = await picture(preview);
  for (const it of [shown, small]) {
    expect(isNear(it.at(0.75, 0.25), RED)).toBe(true);
    expect(isNear(it.at(0.75, 0.75), GREEN)).toBe(true);
    expect(isNear(it.at(0.25, 0.25), BLUE)).toBe(true);
    expect(isNear(it.at(0.25, 0.75), GREY)).toBe(true);
  }
});

describe('AC-20 PRV-05 D-02: videos lose everything but the moving picture', () => {
  test.each([
    ['MP4 with sound, subtitles, cover art and a chapter', () => videoWithEverything()],
    ['MOV of a phone', () => fixture('mov-hdr.mov')],
    ['WebM', taggedWebm],
  ])('%s', async (_name, make) => {
    const source = await make();
    expect(marksIn(source)).not.toEqual([]);
    const { file, preview } = await clean('VIDEO', source);
    const { streams, chapters, format } = await probe(file);
    expect(streams.map(({ codec_type }) => codec_type)).toEqual(['video']);
    expect(chapters).toEqual([]);
    const tags = [...Object.keys(format.tags ?? {}), ...Object.keys(streams[0]?.tags ?? {})];
    const technical = [
      ...['major_brand', 'minor_version', 'compatible_brands', 'encoder'],
      ...['language', 'handler_name', 'vendor_id'],
    ];
    expect(tags.filter((tag) => !technical.includes(tag))).toEqual([]);
    expect(marksIn(file)).toEqual([]);
    expectNoTags(preview);
  });
});

test('AC-21 D-03: a turned video is upright without a flag', async () => {
  const { file, preview } = await clean('VIDEO', await fixture('mov-hdr.mov'));
  const { streams } = await probe(file);
  expect(streams[0]).toMatchObject({ width: 1080, height: 1920 });
  expect(JSON.stringify(streams[0])).not.toMatch(/rotat|Display Matrix/i);
  for (const it of [await picture(file), await picture(preview)]) {
    expect(it.height).toBeGreaterThan(it.width);
    expect(isNear(it.at(0.75, 0.25), RED)).toBe(true);
    expect(isNear(it.at(0.25, 0.25), BLUE)).toBe(true);
  }
});
