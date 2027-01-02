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
  readonly draft: readonly DrawnDistrict[];
  /** Those of the draft that are shown no more. Only they need a name of their own. */
  readonly removed: readonly DrawnDistrict[];
  readonly problems: readonly DrawnProblem[];
  readonly highlighted: Outline | null;
  /** Of the district that is being changed. */
  readonly points: readonly Position[];
  readonly chosen: Position | null;
  /** While a point is dragged: the sides that meet in it, as they would be. */
  readonly moving: readonly (readonly Position[])[];
}

/** From here streets can be told apart. Under it the files of a whole large city would load. */
export const BACKGROUND_ZOOM = 12;
/** From here the points of a border stand apart. */
export const POINTS_ZOOM = 14;
/** In pixels, so that a place of some metres can be found in a whole city. */
export const HIGHLIGHT_WIDTH = 6;

interface DrawnFeature {
  readonly type: 'Feature';
  readonly geometry:
    | Outline
    | { readonly type: 'Point'; readonly coordinates: Position }
    | { readonly type: 'LineString'; readonly coordinates: readonly Position[] };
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

const NONE: readonly never[] = [];
/** The same empty list, so that the names are not drawn again with each step. */
export function removedOf(published: readonly DrawnDistrict[], draft: readonly DrawnDistrict[]) {
  const known = new Set(published.map(({ districtId }) => districtId));
  const removed = draft.filter(({ districtId }) => !known.has(districtId));
  return removed.length > 0 ? removed : NONE;
}

/** One name for a district, also when it has two borders. */
function namesOf({ published, removed }: BoundaryContent): Features {
  return collection(
    [...published, ...removed].flatMap(({ name, outline }) => {
      const coordinates = namePoint(outline);
      return coordinates
        ? [feature({ type: 'Point', coordinates }, { name_uk: name.uk, name_en: name.en })]
        : [];
    }),
  );
}

const pointOf = (coordinates: Position, kind: 'point' | 'chosen') =>
  feature({ type: 'Point', coordinates }, { kind });

export type DataSource =
  'published' | 'draft' | 'problems' | 'highlight' | 'names' | 'points' | 'moving';
/** What changes while the map is open, for each source. */
export const dataOf: Readonly<Record<DataSource, (content: BoundaryContent) => Features>> = {
  published: ({ published }) => bordersOf(published),
  draft: ({ draft }) => bordersOf(draft),
  problems: ({ problems }) =>
    collection(problems.map(({ kind, outline }) => feature(outline, { kind }))),
  highlight: ({ highlighted }) => collection(highlighted ? [feature(highlighted)] : []),
  names: namesOf,
  points: ({ points, chosen }) =>
    collection([
      ...points.map((at) => pointOf(at, 'point')),
      ...(chosen ? [pointOf(chosen, 'chosen')] : []),
    ]),
  moving: ({ moving }) =>
    collection(moving.map((coordinates) => feature({ type: 'LineString', coordinates }))),
};
const DATA_SOURCES = Object.keys(dataOf) as DataSource[];

/** Streets, areas and buildings of one district, faint and not for clicking. */
export function backgroundOf(source: string): LayerSpecification[] {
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

export const backgroundsOf = (tilesUrls: readonly string[]) =>
  tilesUrls.map((url, index) => ({ id: `${BACKGROUND}${index}`, url }));
/** The lowest layer that lies over the background. */
export const FIRST_ON_BACKGROUND = 'GAP-fill';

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
    layout: round,
    paint: {
      ...{ 'line-color': colour, 'line-width': kind === 'GAP' ? 1.5 : 3 },
      // So that they differ without colour where the place is too thin for its pattern.
      ...(kind === 'GAP' && { 'line-dasharray': [1.5, 1.5] }),
    },
  },
];

/** No file of the city itself: the borders and names come with the answer of the server. */
export function boundaryStyle(
  tilesUrls: readonly string[],
  locale: 'uk' | 'en',
): StyleSpecification {
  const backgrounds = backgroundsOf(tilesUrls);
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
        ...{ id: 'moving', type: 'line', source: 'moving', layout: round },
        paint: { 'line-color': MAP_COLOURS.selected, 'line-width': 2 },
      },
      {
        ...{ id: 'points', type: 'circle', source: 'points', minzoom: POINTS_ZOOM },
        filter: ['==', ['get', 'kind'], 'point'],
        paint: {
          ...{ 'circle-radius': 4, 'circle-color': MAP_COLOURS.halo },
          ...{ 'circle-stroke-width': 2, 'circle-stroke-color': MAP_COLOURS.draft },
        },
      },
      {
        ...{ id: 'chosen', type: 'circle', source: 'points', minzoom: POINTS_ZOOM },
        filter: ['==', ['get', 'kind'], 'chosen'],
        paint: {
          ...{ 'circle-radius': 8, 'circle-color': MAP_COLOURS.selected },
          ...{ 'circle-stroke-width': 3, 'circle-stroke-color': MAP_COLOURS.halo },
        },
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
