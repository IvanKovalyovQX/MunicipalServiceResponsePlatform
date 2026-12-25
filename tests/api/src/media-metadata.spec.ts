import type { MediaKind } from '@msrp/contracts';
import {
  fixture,
  marksIn,
  probe,
  taggedPhoto,
  taggedWebm,
  tagsOfJpeg,
  videoWithEverything,
} from 'media-service/test-files';
import { processed, results } from './fixtures/media.ts';
import { signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

const FILES: [string, MediaKind, () => Promise<Buffer>][] = [
  ['JPEG', 'PHOTO', () => taggedPhoto('jpg')],
  ['PNG', 'PHOTO', () => taggedPhoto('png')],
  ['WebP', 'PHOTO', () => taggedPhoto('webp')],
  ['HEIC', 'PHOTO', () => fixture('heic-tiled.heic')],
  ['MP4', 'VIDEO', () => videoWithEverything()],
  ['MOV', 'VIDEO', () => fixture('mov-hdr.mov')],
  ['WebM', 'VIDEO', taggedWebm],
];

for (const [format, kind, make] of FILES) {
  test(`API-18 PRV-05 AC-65: ${format} keeps no metadata`, async () => {
    test.setTimeout(180_000);
    const source = await make();
    // Without tags in the source the test would prove nothing.
    expect(marksIn(source)).not.toEqual([]);
    const { visitor } = await signedInResident();
    const { id, status } = await processed(visitor, 'resident', kind, source);
    expect(status).toBe('READY');
    const { file, preview } = await results(visitor, 'resident', id);
    expect(tagsOfJpeg(preview)).toEqual([]);
    if (kind === 'PHOTO') {
      expect(tagsOfJpeg(file)).toEqual([]);
      return;
    }
    expect(marksIn(file)).toEqual([]);
    const { streams, chapters, format: container } = await probe(file);
    expect(streams.map((stream) => stream.codec_type)).toEqual(['video']);
    expect(chapters).toEqual([]);
    const tags = JSON.stringify([container.tags, streams[0]?.tags]);
    expect(tags).not.toMatch(/location|creation_time|title|make|model/i);
  });
}
