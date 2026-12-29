import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function colour(name: string): string {
  if (name.startsWith('#')) return name;
  const value = new RegExp(`${name}: (#[0-9a-f]{6});`).exec(css)?.[1];
  if (!value) throw new Error(`${name} is not a colour in tokens.css`);
  return value;
}

/** Relative luminance, as WCAG defines it. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [dark = 0, light = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

const GROUNDS = ['--surface', '--ground', '--accent-soft'];
/** The ground of the map, which has colours of its own. */
const MAP = '#edf0ea';

const TEXT: readonly (readonly [string, string])[] = [
  ...['--ink', '--ink-soft', '--accent', '--accent-strong', '--danger'].flatMap((text) =>
    GROUNDS.map((ground) => [text, ground] as const),
  ),
  ...['--accent', '--accent-strong', '--danger', '--danger-strong'].map(
    (ground) => ['--on-accent', ground] as const,
  ),
  ...['waiting', 'progress', 'resolved', 'rejected'].map(
    (tone) => [`--${tone}-ink`, `--${tone}-bg`] as const,
  ),
];
const SHAPES: readonly (readonly [string, string])[] = [
  ...['--field', '--accent'].flatMap((shape) =>
    [...GROUNDS, MAP].map((ground) => [shape, ground] as const),
  ),
  // The edge of the result of a complaint: inside it the block, outside the page.
  ...['--surface', '--ground'].map((ground) => ['--resolved-ink', ground] as const),
];

describe('AC-NFR-01 contrast of the colours', () => {
  it('computes contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
  it.each(TEXT)('text %s on %s has at least 4.5', (text, ground) => {
    expect(contrast(colour(text), colour(ground))).toBeGreaterThanOrEqual(4.5);
  });
  it.each(SHAPES)('border or frame %s on %s has at least 3', (shape, ground) => {
    expect(contrast(colour(shape), colour(ground))).toBeGreaterThanOrEqual(3);
  });
});
