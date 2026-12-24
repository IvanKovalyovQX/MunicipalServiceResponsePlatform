import { expect, test } from 'vitest';
import { cityStyle, districtStyle } from './style.ts';

const TILES = 'http://localhost:9000/map-tiles/a.pmtiles';

test('MAP-05: buildings are above areas, and areas are above streets', () => {
  const ids = districtStyle(TILES).layers.map((layer) => layer.id);
  expect(ids).toEqual(['background', 'streets', 'areas', 'buildings']);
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
