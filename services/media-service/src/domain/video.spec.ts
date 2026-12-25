import { describe, expect, test } from 'vitest';
import { readVideoFacts, refuseDecoded, refuseVideo } from './video.ts';

const stream = {
  ...{ index: 0, codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080 },
  ...{ avg_frame_rate: '30/1', duration: '10.0' },
};

describe('reading what a video says about itself', () => {
  test('AC-20: cover art and sound are not the video', () => {
    const cover = { ...stream, codec_name: 'mjpeg', disposition: { attached_pic: 1 } };
    const sound = { index: 1, codec_type: 'audio' };
    const facts = readVideoFacts({ streams: [cover, sound, { ...stream, index: 2 }] });
    expect(facts).toMatchObject({ index: 2, codec: 'h264', seconds: 10, framesPerSecond: 30 });
    expect(readVideoFacts({ streams: [cover, sound] })).toBeNull();
    expect(readVideoFacts({})).toBeNull();
  });

  test.each([
    [-90, 1080, 1920],
    [90, 1080, 1920],
    [180, 1920, 1080],
    [0, 1920, 1080],
  ])('AC-21: with a rotation of %i it is shown as %i×%i', (rotation, width, height) => {
    const facts = readVideoFacts({ streams: [{ ...stream, side_data_list: [{ rotation }] }] });
    expect(facts?.shown).toEqual({ width, height });
  });

  test('AC-22: pixels that are not square are taken into account', () => {
    const wide = { ...stream, width: 1440, sample_aspect_ratio: '4:3' };
    expect(readVideoFacts({ streams: [wide] })?.shown).toEqual({ width: 1920, height: 1080 });
    const unknown = { ...stream, sample_aspect_ratio: '0:1' };
    expect(readVideoFacts({ streams: [unknown] })?.shown).toEqual({ width: 1920, height: 1080 });
  });

  test.each([
    ['arib-std-b67', true],
    ['smpte2084', true],
    ['bt709', false],
    [undefined, false],
  ])('AC-15: transfer %s is HDR: %s', (color_transfer, isHdr) => {
    expect(readVideoFacts({ streams: [{ ...stream, color_transfer }] })?.isHdr).toBe(isHdr);
  });

  test('AC-28: the length comes from the stream, its tag or the container', () => {
    const silent = { ...stream, duration: undefined };
    const seconds = (tags: Record<string, string>, duration?: string) =>
      readVideoFacts({ streams: [{ ...silent, tags }], format: { duration } })?.seconds;
    expect(seconds({ DURATION: '00:05:01.500000000' }, '1')).toBe(301.5);
    expect(seconds({}, '12.5')).toBe(12.5);
    expect(seconds({}, 'N/A')).toBeNull();
  });
});

test.each([
  [{}, null],
  [{ codec_name: 'mpeg2video' }, 'UNSUPPORTED_FORMAT'],
  [{ width: 0 }, 'DAMAGED'],
  [{ width: 4098, height: 2160 }, 'TOO_LARGE'],
  [{ duration: '301.0' }, 'TOO_LONG'],
  [{ duration: '300.5' }, null],
])('AC-27 AC-28 CMP-03: a header with %o gives %s', (change, expected) => {
  expect(refuseVideo(readVideoFacts({ streams: [{ ...stream, ...change }] }))).toBe(expected);
});

test.each([
  [10, 10, null],
  [10, 9.2, null],
  [10, 5, 'DAMAGED'],
  [100, 301.4, 'TOO_LONG'],
  [null, 4, null],
  [300.5, 300.5, null],
])('AC-28 AC-29: said %s s, decoded %s s: %s', (declared, decoded, expected) => {
  expect(refuseDecoded(declared, decoded)).toBe(expected);
});
