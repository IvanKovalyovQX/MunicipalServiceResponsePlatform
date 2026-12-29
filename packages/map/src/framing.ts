import type { PaddingOptions } from 'maplibre-gl';

/** Size of the map on the screen, in pixels. */
export interface MapSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Distances from the edges of the map to what is framed: the column that something covers on the
 * left, and a margin inside the rest. At least half of the rest remains, because MapLibre does not
 * move at all when the distances leave no room.
 */
export function framing({ width, height }: MapSize, covered: number, margin: number) {
  const left = Math.min(Math.max(covered, 0), width * 0.75);
  const across = Math.min(margin, (width - left) / 4);
  const down = Math.min(margin, height / 4);
  return {
    left: left + across,
    right: across,
    top: down,
    bottom: down,
  } satisfies PaddingOptions;
}

/**
 * How far to the right the map slides, so that an object that starts at `left` is not under what
 * covers the map. Nothing moves while the object is in sight.
 */
export const slideClear = (left: number, covered: number): number =>
  covered > 0 && left < covered ? covered + 16 - left : 0;
