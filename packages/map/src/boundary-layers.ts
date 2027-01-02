import type { LocalizedText, Outline, Position } from '@msrp/contracts';
import type {
  ExpressionSpecification,
  LayerSpecification,
  SourceSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import { namePoint } from './boundary-framing.ts';
import { MAP_COLOURS } from './colours.ts';
import { BACKGROUND } from './map-error.ts';
import { ATTRIBUTION, districtName, land, vectorSource } from './style.ts';

export interface DrawnDistrict {
  readonly districtId: string;
  readonly name: LocalizedText;
  readonly outline: Outline;
}
export interface DrawnProblem {
  readonly kind: 'OVERLAP' | 'GAP';
  readonly outline: Outline;
}
export interface BoundaryContent {
  /** Every shown district. Its border stays in sight under that of a draft. */
  readonly published: readonly DrawnDistrict[];
  /** The changed ones. One of them may be shown no more. */
  readonly draft: readonly DrawnDistrict[];
  readonly problems: readonly DrawnProblem[];
  readonly highlighted: Outline | null;
}

/** From here streets can be told apart. Under it the files of a whole large city would load. */
export const BACKGROUND_ZOOM = 12;
/** In pixels, so that a place of some metres can be found in a whole city. */
export const HIGHLIGHT_WIDTH = 6;

interface DrawnFeature {
  readonly type: 'Feature';
  readonly geometry: Outline | { readonly type: 'Point'; readonly coordinates: Position };
  readonly properties: Readonly<Record<string, string>>;
}
interface Features {
  readonly type: 'FeatureCollection';
  readonly features: DrawnFeature[];
}
const collection = (features: DrawnFeature[]): Features => ({
  type: 'FeatureCollection',
  features,
});
const feature = (
  geometry: DrawnFeature['geometry'],
  properties: DrawnFeature['properties'] = {},
): DrawnFeature => ({ type: 'Feature', geometry, properties });

const bordersOf = (districts: readonly DrawnDistrict[]) =>
  collection(districts.map(({ districtId, outline }) => feature(outline, { id: districtId })));

/** One name for a district, also when it has two borders. */
function namesOf({ published, draft }: BoundaryContent): Features {
  const known = new Set(published.map(({ districtId }) => districtId));
  const named = [...published, ...draft.filter(({ districtId }) => !known.has(districtId))];
  return collection(
    named.flatMap(({ name, outline }) => {
      const coordinates = namePoint(outline);
      return coordinates
        ? [feature({ type: 'Point', coordinates }, { name_uk: name.uk, name_en: name.en })]
        : [];
    }),
  );
}

/** What changes while the map is open. */
export const boundaryData = (content: BoundaryContent) => ({
  published: bordersOf(content.published),
  draft: bordersOf(content.draft),
  problems: collection(content.problems.map(({ kind, outline }) => feature(outline, { kind }))),
  highlight: collection(content.highlighted ? [feature(content.highlighted)] : []),
  names: namesOf(content),
});
export type DataSource = keyof ReturnType<typeof boundaryData>;
const DATA_SOURCES: readonly DataSource[] = [
  'published',
  'draft',
  'problems',
  'highlight',
  'names',
];

/** Streets, areas and buildings of one district, faint and not for clicking. */
function backgroundOf(source: string): LayerSpecification[] {
  const layer = (name: string, colour: string): LayerSpecification => ({
    ...{ id: `${source}-${name}`, type: 'fill', source, 'source-layer': name },
    minzoom: BACKGROUND_ZOOM,
    paint: { 'fill-color': colour, 'fill-opacity': 0.6 },
  });
  return [
    layer('streets', MAP_COLOURS.street),
    layer('areas', MAP_COLOURS.area),
    layer('buildings', MAP_COLOURS.building),
  ];
}

const round = { 'line-join': 'round' } as const;
const ofKind = (kind: DrawnProblem['kind']): ExpressionSpecification => [
  '==',
  ['get', 'kind'],
  kind,
];

/** The pattern tells the kinds apart without colour. Its picture is added by the map. */
const problemLayers = (kind: DrawnProblem['kind'], colour: string): LayerSpecification[] => [
  {
    ...{ id: `${kind}-fill`, type: 'fill', source: 'problems', filter: ofKind(kind) },
    paint: { 'fill-pattern': kind },
  },
  {
    ...{ id: `${kind}-edge`, type: 'line', source: 'problems', filter: ofKind(kind) },
    ...{ layout: round, paint: { 'line-color': colour, 'line-width': 1.5 } },
  },
];

/** No file of the city itself: the borders and names come with the answer of the server. */
export function boundaryStyle(
  tilesUrls: readonly string[],
  locale: 'uk' | 'en',
): StyleSpecification {
  const backgrounds = tilesUrls.map((url, index) => ({ id: `${BACKGROUND}${index}`, url }));
  const sources: Record<string, SourceSpecification> = {};
  for (const { id, url } of backgrounds) sources[id] = vectorSource(url);
  for (const id of DATA_SOURCES) {
    sources[id] = { type: 'geojson', data: collection([]), attribution: ATTRIBUTION };
  }
  return {
    version: 8,
    sources,
    layers: [
      land,
      ...backgrounds.flatMap(({ id }) => backgroundOf(id)),
      ...problemLayers('GAP', MAP_COLOURS.gap),
      ...problemLayers('OVERLAP', MAP_COLOURS.overlap),
      {
        ...{ id: 'published', type: 'line', source: 'published', layout: round },
        paint: { 'line-color': MAP_COLOURS.outline, 'line-width': 2 },
      },
      {
        ...{ id: 'draft', type: 'line', source: 'draft', layout: round },
        paint: {
          ...{ 'line-color': MAP_COLOURS.draft, 'line-width': 3 },
          'line-dasharray': [2, 1.5],
        },
      },
      {
        ...{ id: 'highlight', type: 'line', source: 'highlight', layout: round },
        paint: { 'line-color': MAP_COLOURS.selected, 'line-width': HIGHLIGHT_WIDTH },
      },
      {
        ...{ id: 'names', type: 'symbol', source: 'names' },
        layout: { 'text-field': districtName(locale), 'text-size': 13, 'text-max-width': 7 },
        paint: {
          ...{ 'text-color': MAP_COLOURS.label, 'text-halo-color': MAP_COLOURS.halo },
          'text-halo-width': 1.5,
        },
      },
    ],
  };
}

const SIDE = 12;
/** A square that repeats: slanted lines for an overlap, level ones for a gap, on a pale ground. */
export function patternOf(kind: DrawnProblem['kind']) {
  const colour = kind === 'OVERLAP' ? MAP_COLOURS.overlap : MAP_COLOURS.gap;
  const rgb = [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16));
  const data = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      const isLine = (kind === 'OVERLAP' ? x + y : y * 2) % SIDE < 4;
      data.set([...rgb, isLine ? 255 : 50], (y * SIDE + x) * 4);
    }
  }
  return { width: SIDE, height: SIDE, data };
}
