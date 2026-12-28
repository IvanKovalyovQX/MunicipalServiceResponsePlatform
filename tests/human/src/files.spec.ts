import { photoFormats } from './files.fixtures.ts';
import { expect, test } from 'vitest';
import { formatOf, lineOf, videoFacts } from './files.ts';

test.each(photoFormats)('AC-06: %s is known by its content', (format, bytes) => {
  expect(formatOf(bytes)).toBe(format);
});

const at = new Date('2026-12-28T10:00:00Z');
const [, jpeg = Buffer.alloc(0)] = photoFormats[0] ?? [];
const [, mov = Buffer.alloc(0)] = photoFormats.find(([name]) => name === 'MOV') ?? [];

test('AC-06: a place in a photo is said to be there, and never shown', async () => {
  const fields = 'width: 10\nexif-ifd3-GPSLatitude: 50/1 27/1 0/1\nexif-ifd0-Artist: Somebody';
  expect(await lineOf({ at, bytes: jpeg }, () => Promise.resolve(fields))).toBe(
    '2026-12-28T10:00:00.000Z | JPEG | 0.00 MB | location present',
  );
  expect(await lineOf({ at, bytes: jpeg }, () => Promise.resolve('width: 10'))).toContain('absent');
});

test('AC-06: a video says its codec, HDR and whether it has a place', async () => {
  const probed = {
    streams: [
      { codec_type: 'audio', codec_name: 'aac' },
      { codec_type: 'video', codec_name: 'hevc', color_transfer: 'arib-std-b67' },
    ],
    format: { tags: { 'com.apple.quicktime.location.ISO6709': '+50.4500+030.5200/' } },
  };
  expect(videoFacts(probed)).toEqual({ codec: 'hevc', isHdr: true, hasLocation: true });
  const line = await lineOf({ at, bytes: mov }, () => Promise.resolve(JSON.stringify(probed)));
  expect(line).toBe('2026-12-28T10:00:00.000Z | MOV | hevc | HDR | 0.00 MB | location present');
  expect(videoFacts({}).hasLocation).toBe(false);
});
