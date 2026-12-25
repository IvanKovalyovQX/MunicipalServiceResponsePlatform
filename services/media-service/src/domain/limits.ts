import type { MediaKind } from '@msrp/contracts';
import { FILE_CEILING_BYTES } from '@msrp/contracts/internal';

/** OI-03. The catalog tells residents the same number. */
export const CEILING_BYTES = FILE_CEILING_BYTES;

export const effectiveLimit = (cityLimit: number) => Math.min(cityLimit, CEILING_BYTES);

// Fixed rules of CMP-03, not settings.
const MAX_PIXELS = 100_000_000;
const MAX_LONG_SIDE = 4096;
const MAX_SHORT_SIDE = 2160;
export const MAX_SECONDS = 300;

export interface Size {
  readonly width: number;
  readonly height: number;
}

export function isTooLarge(kind: MediaKind, { width, height }: Size): boolean {
  if (kind === 'PHOTO') return width * height > MAX_PIXELS;
  return Math.max(width, height) > MAX_LONG_SIDE || Math.min(width, height) > MAX_SHORT_SIDE;
}

/** Whole seconds, rounded down: a phone's "5:00" is often a little longer (OI-02). */
export const isTooLong = (seconds: number) => Math.floor(seconds) > MAX_SECONDS;

/** Results: at most 1080p for video and 4096 px for photos. Nothing is enlarged. */
export const PHOTO_SIDE = 4096;
export const PREVIEW_SIDE = 480;
const VIDEO_LONG = 1920;
const VIDEO_SHORT = 1080;

/** H.264 needs even sides. They are rounded down, so that a side never exceeds its limit. */
const even = (side: number) => Math.max(2, 2 * Math.floor(side / 2 + 1e-6));

export function videoResultSize({ width, height }: Size): Size {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const factor = Math.min(1, VIDEO_LONG / long, VIDEO_SHORT / short);
  return { width: even(width * factor), height: even(height * factor) };
}
