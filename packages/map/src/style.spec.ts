import { expect, test } from 'vitest';
import { MAP_COLOURS } from './colours.ts';
import { cityStyle, districtStyle } from './style.ts';

const TILES = 'http://localhost:9000/map-tiles/a.pmtiles';

test('MAP-05: buildings are above areas, and areas are above streets', () => {
  const ids = districtStyle(TILES).layers.map((layer) => layer.id);
  expect(ids).toEqual([
    ...['background', 'streets', 'areas', 'buildings'],
    ...['selected-streets', 'selected-areas', 'selected-buildings'],
  ]);
});

/** Contrast ratio of WCAG 2.2. */
function contrast(first: string, second: string): number {
  const luminance = (colour: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5]
      .map((start) => parseInt(colour.slice(start, start + 2), 16) / 255)
      .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [dark = 0, light = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test('AC-08 MAP-04: only the selected object has a wide dark outline', () => {
  const lines = districtStyle(TILES).layers.filter((layer) => layer.type === 'line');
  expect(lines).toHaveLength(3);
  for (const { paint } of lines) {
    expect(paint?.['line-width']).toEqual([
      ...['case', ['boolean', ['feature-state', 'selected'], false]],
      ...[4, 0],
    ]);
  }
  const { selected, land, building, street, area } = MAP_COLOURS;
  for (const colour of [land, building, street, area]) {
    expect(contrast(selected, colour), colour).toBeGreaterThanOrEqual(3);
  }
});

test('AC-03 MAP-05: a smaller object is drawn above a larger one of its type', () => {
  for (const layer of districtStyle(TILES).layers.filter(({ type }) => type === 'fill')) {
    expect(layer.layout).toEqual({ 'fill-sort-key': ['-', 0, ['get', 'area']] });
  }
});

test('MAP-01: the city map has districts only', () => {
  const layers = cityStyle(TILES, 'uk').layers.flatMap((layer) =>
    'source-layer' in layer ? [layer['source-layer']] : [],
  );
  expect(new Set(layers)).toEqual(new Set(['districts', 'district_labels']));
});

test.each([cityStyle(TILES, 'uk'), districtStyle(TILES)])(
  'MAP-09: the map credits OpenStreetMap and uses only our tiles',
  (style) => {
    for (const source of Object.values(style.sources)) {
      expect(source).toMatchObject({
        url: `pmtiles://${TILES}`,
        attribution: expect.stringContaining('OpenStreetMap') as string,
      });
    }
    expect(style.glyphs).toBeUndefined();
  },
);
