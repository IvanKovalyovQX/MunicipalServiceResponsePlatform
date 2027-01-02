import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import { MAP_COLOURS } from './colours.ts';
import { OBJECT_LAYERS } from './pick-object.ts';

export const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

export const vectorSource = (tilesUrl: string) => ({
  type: 'vector' as const,
  url: `pmtiles://${tilesUrl}`,
  attribution: ATTRIBUTION,
});
export const land = {
  id: 'background',
  type: 'background' as const,
  paint: { 'background-color': MAP_COLOURS.land },
};

export const districtName = (locale: 'uk' | 'en'): ExpressionSpecification => [
  'get',
  `name_${locale}`,
];

/** No `glyphs` URL: labels use fonts of the device, so no external font server is needed. */
export function cityStyle(tilesUrl: string, locale: 'uk' | 'en'): StyleSpecification {
  return {
    version: 8,
    sources: { city: { ...vectorSource(tilesUrl), promoteId: 'id' } },
    layers: [
      land,
      {
        id: 'districts',
        type: 'fill',
        source: 'city',
        'source-layer': 'districts',
        paint: {
          'fill-color': [
            'case',
            ['boolean', ['feature-state', 'hover'], false],
            MAP_COLOURS.districtHover,
            MAP_COLOURS.district,
          ],
        },
      },
      {
        id: 'district-outlines',
        type: 'line',
        source: 'city',
        'source-layer': 'districts',
        paint: { 'line-color': MAP_COLOURS.outline, 'line-width': 1.5 },
      },
      {
        id: 'district-labels',
        type: 'symbol',
        source: 'city',
        'source-layer': 'district_labels',
        layout: {
          'text-field': districtName(locale),
          'text-size': 13,
          'text-max-width': 7,
        },
        paint: {
          'text-color': MAP_COLOURS.label,
          'text-halo-color': MAP_COLOURS.halo,
          'text-halo-width': 1.5,
        },
      },
    ],
  };
}

/**
 * Layers are ordered from bottom to top as street, area, building. The topmost object is the one
 * a click selects, which gives the priority building, area, street segment.
 */
export function districtStyle(tilesUrl: string): StyleSpecification {
  const layer = (name: string, fill: string, outline: string) => ({
    id: name,
    type: 'fill' as const,
    source: 'district',
    'source-layer': name,
    // The smaller object is drawn above the larger one that contains it.
    layout: { 'fill-sort-key': ['-', 0, ['get', 'area']] as ExpressionSpecification },
    paint: { 'fill-color': fill, 'fill-outline-color': outline },
  });
  /** Above all objects, so that nothing covers the outline of the selected one. */
  const highlight = (name: string) => ({
    id: `selected-${name}`,
    type: 'line' as const,
    source: 'district',
    'source-layer': name,
    layout: { 'line-join': 'round' as const },
    paint: {
      'line-color': MAP_COLOURS.selected,
      'line-width': [
        'case',
        ['boolean', ['feature-state', 'selected'], false],
        4,
        0,
      ] as ExpressionSpecification,
    },
  });
  return {
    version: 8,
    sources: { district: { ...vectorSource(tilesUrl), promoteId: 'id' } },
    layers: [
      land,
      layer('streets', MAP_COLOURS.street, MAP_COLOURS.streetOutline),
      layer('areas', MAP_COLOURS.area, MAP_COLOURS.areaOutline),
      layer('buildings', MAP_COLOURS.building, MAP_COLOURS.buildingOutline),
      ...OBJECT_LAYERS.map(highlight),
    ],
  };
}
