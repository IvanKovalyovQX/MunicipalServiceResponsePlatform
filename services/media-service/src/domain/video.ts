import type { MediaFailure } from '@msrp/contracts';
import { VIDEO_CODECS } from './formats.ts';
import { isTooLarge, isTooLong, type Size } from './limits.ts';

/** What the header of a video says. It can be wrong, so the result is judged again. */
export interface VideoFacts extends Size {
  /** Position of the stream among all streams of the file. */
  readonly index: number;
  readonly codec: string;
  /** As shown: after rotation and with square pixels. */
  readonly shown: Size;
  readonly isHdr: boolean;
  readonly framesPerSecond: number;
  /** Null when the container does not say. */
  readonly seconds: number | null;
}

interface ProbedStream {
  readonly index?: number;
  readonly codec_type?: string;
  readonly codec_name?: string;
  readonly width?: number;
  readonly height?: number;
  readonly sample_aspect_ratio?: string;
  readonly color_transfer?: string;
  readonly avg_frame_rate?: string;
  readonly duration?: string;
  readonly tags?: Readonly<Record<string, string>>;
  readonly disposition?: { readonly attached_pic?: number };
  readonly side_data_list?: readonly { readonly rotation?: number }[];
}
export interface Probed {
  readonly streams?: readonly ProbedStream[];
  readonly format?: { readonly duration?: string };
}

function ratio(value: string | undefined, separator: string): number {
  const [top, bottom] = (value ?? '').split(separator).map(Number);
  return top && bottom ? top / bottom : 0;
}

const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : null);

/** Matroska keeps the length of a stream in a tag such as `00:00:10.033000000`. */
function taggedSeconds(tags: ProbedStream['tags']): number | null {
  const [hours, minutes, seconds] = (tags?.DURATION ?? '').split(':').map(Number);
  return positive((hours ?? NaN) * 3600 + (minutes ?? NaN) * 60 + (seconds ?? NaN));
}

/** The first real video stream: cover art is a picture that calls itself one. */
export function readVideoFacts({ streams = [], format }: Probed): VideoFacts | null {
  const stream = streams.find(
    ({ codec_type, disposition }) => codec_type === 'video' && !disposition?.attached_pic,
  );
  if (!stream) return null;
  const { width = 0, height = 0, index = 0 } = stream;
  const wide = width * (ratio(stream.sample_aspect_ratio, ':') || 1);
  const rotation = stream.side_data_list?.find((data) => data.rotation !== undefined)?.rotation;
  const isTurned = Math.abs(rotation ?? 0) % 180 === 90;
  return {
    index,
    width,
    height,
    codec: stream.codec_name ?? '',
    shown: isTurned ? { width: height, height: wide } : { width: wide, height },
    isHdr: ['arib-std-b67', 'smpte2084'].includes(stream.color_transfer ?? ''),
    framesPerSecond: ratio(stream.avg_frame_rate, '/'),
    seconds:
      positive(Number(stream.duration)) ??
      taggedSeconds(stream.tags) ??
      positive(Number(format?.duration)),
  };
}

/** Refuses what the header already shows, before any decoding. */
export function refuseVideo(facts: VideoFacts | null): MediaFailure | null {
  if (!facts || !VIDEO_CODECS.includes(facts.codec)) return 'UNSUPPORTED_FORMAT';
  if (facts.width < 1 || facts.height < 1) return 'DAMAGED';
  if (isTooLarge('VIDEO', facts)) return 'TOO_LARGE';
  return facts.seconds !== null && isTooLong(facts.seconds) ? 'TOO_LONG' : null;
}

/**
 * Judges the length that was really decoded. A file that ends early was cut off; the allowance is
 * for the last frame and for sound that is a little longer than the picture.
 */
export function refuseDecoded(declared: number | null, decoded: number): MediaFailure | null {
  if (isTooLong(decoded)) return 'TOO_LONG';
  if (declared !== null && decoded < declared - Math.max(1, declared * 0.05)) return 'DAMAGED';
  return null;
}
