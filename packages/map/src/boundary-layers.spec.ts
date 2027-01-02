import type { Outline, Position } from '@msrp/contracts';
import type { LayerSpecification } from 'maplibre-gl';
import { expect, test } from 'vitest';
import {
  BACKGROUND_ZOOM,
  boundaryStyle,
  dataOf,
  HIGHLIGHT_WIDTH,
  patternOf,
  POINTS_ZOOM,
  removedOf,
  type BoundaryContent,
  type DataSource,
} from './boundary-layers.ts';
import { contrast } from './contrast.ts';
import { MAP_COLOURS } from './colours.ts';

const square = (west: number): Outline => {
  const ring: Position[] = [
    [west, 50],
    [west + 1, 50],
    [west + 1, 51],
    [west, 51],
    [west, 50],
  ];
  return { type: 'MultiPolygon', coordinates: [[ring]] };
};
const district = (districtId: string, outline: Outline) => ({
  ...{ districtId, outline, name: { uk: `Район ${districtId}`, en: `District ${districtId}` } },
});
const west = district('west', square(30));
const east = district('east', square(31));
const FILES = ['http://maps.test/west.pmtiles', 'http://maps.test/east.pmtiles'];
const style = boundaryStyle(FILES, 'uk');
const layer = (id: string) => style.layers.find((it) => it.id === id) as LayerSpecification;
const paint = (id: string) => layer(id).paint as Record<string, unknown>;
type Features = ReturnType<(typeof dataOf)[DataSource]>;
const boundaryData = (content: Partial<BoundaryContent>) => {
  const { published = [], draft = [] } = content;
  const whole: BoundaryContent = {
    ...{ published, draft, removed: removedOf(published, draft), problems: [], highlighted: null },
    ...{ points: [], chosen: null, moving: [], ...content },
  };
  return Object.fromEntries(
    Object.entries(dataOf).map(([source, of]) => [source, of(whole)]),
  ) as Record<DataSource, Features>;
};
const ids = ({ features }: Features) => features.map((it) => it.properties?.id);

test('stage3-boundary-page AC-02 AC-NFR-01 (layers only) ADM-02 G-3: a published border is solid, a draft one is dashed, and both are seen', () => {
  expect(layer('published')).toMatchObject({ type: 'line', source: 'published' });
  expect(paint('published')['line-dasharray']).toBeUndefined();
  expect(layer('draft')).toMatchObject({ type: 'line', source: 'draft' });
  expect(paint('draft')['line-dasharray']).toEqual([2, 1.5]);
  const order = style.layers.map(({ id }) => id);
  expect(order.indexOf('draft')).toBeGreaterThan(order.indexOf('published'));

  const moved = district('west', square(30.2));
  const data = boundaryData({
    ...{ published: [west, east], draft: [moved], problems: [], highlighted: null },
  });
  expect(ids(data.published)).toEqual(['west', 'east']);
  expect(data.published.features[0]?.geometry).toEqual(west.outline);
  expect(data.draft.features.map(({ geometry }) => geometry)).toEqual([moved.outline]);
  // One name for a district with two borders.
  expect(data.names.features).toHaveLength(2);
});

test('stage3-boundary-page AC-06 (layers only) ADM-11 G-3: a hidden district of an old draft is drawn and named, a new one is only published', () => {
  const hidden = district('hidden', square(33));
  const added = district('added', square(32));
  const data = boundaryData({
    ...{ published: [west, added], draft: [hidden], problems: [], highlighted: null },
  });
  expect(ids(data.published)).toEqual(['west', 'added']);
  expect(ids(data.draft)).toEqual(['hidden']);
  expect(data.names.features.map((it) => it.properties)).toEqual(
    ['west', 'added', 'hidden'].map((id) => ({
      name_uk: `Район ${id}`,
      name_en: `District ${id}`,
    })),
  );
});

test('stage3-boundary-page AC-04 AC-NFR-01 (layers only) ADM-03 NFR-03: an overlap and a gap differ by more than colour', () => {
  for (const kind of ['OVERLAP', 'GAP'] as const) {
    expect(layer(`${kind}-fill`)).toMatchObject({ filter: ['==', ['get', 'kind'], kind] });
    expect(paint(`${kind}-fill`)).toEqual({ 'fill-pattern': kind });
  }
  /** Where the lines are, whatever their colour. */
  const lines = (kind: 'OVERLAP' | 'GAP') => {
    const { data, width, height } = patternOf(kind);
    expect(data).toHaveLength(width * height * 4);
    return [...data].filter((_it, index) => index % 4 === 3).map((alpha) => alpha === 255);
  };
  expect(lines('OVERLAP')).not.toEqual(lines('GAP'));
  for (const kind of ['OVERLAP', 'GAP'] as const) {
    expect(new Set(lines(kind))).toEqual(new Set([true, false]));
  }
  const { land, outline, draft, overlap, gap, selected } = MAP_COLOURS;
  for (const colour of [outline, draft, overlap, gap, selected]) {
    expect(contrast(colour, land), colour).toBeGreaterThanOrEqual(3);
  }
});

test('stage3-boundary-page AC-04 (layers only) ADM-03 G-12: only the chosen place is highlighted, as wide at every zoom', () => {
  const gap = { kind: 'GAP' as const, outline: square(40) };
  const overlap = { kind: 'OVERLAP' as const, outline: square(41) };
  const of = (highlighted: Outline | null) =>
    boundaryData({ published: [], draft: [], problems: [gap, overlap], highlighted });
  expect(of(null).highlight.features).toEqual([]);
  expect(of(gap.outline).highlight.features.map((it) => it.geometry)).toEqual([gap.outline]);
  expect(of(gap.outline).problems.features).toHaveLength(2);
  expect(paint('highlight')['line-width']).toBe(HIGHLIGHT_WIDTH);
});

test('stage3-boundary-page AC-03 (layers only) ADM-02 MAP-09 G-7: each district file is a faint background of its own, and no other file is asked for', () => {
  const files = Object.entries(style.sources).filter(([, it]) => it.type === 'vector');
  expect(files.map(([id]) => id)).toEqual(['background-0', 'background-1']);
  expect(files.map(([, it]) => 'url' in it && it.url)).toEqual(
    FILES.map((url) => `pmtiles://${url}`),
  );
  const under = style.layers.filter((it) => 'source' in it && it.source.startsWith('background-'));
  expect(under.map((it) => 'source-layer' in it && it['source-layer'])).toEqual([
    ...['streets', 'areas', 'buildings', 'streets', 'areas', 'buildings'],
  ]);
  for (const { minzoom } of under) expect(minzoom).toBe(BACKGROUND_ZOOM);
  const order = style.layers.map(({ id }) => id);
  expect(new Set(order).size).toBe(order.length);
  expect(order.indexOf(under.at(-1)!.id)).toBeLessThan(order.indexOf('GAP-fill'));
  expect(style.glyphs).toBeUndefined();

  const without = boundaryStyle([], 'en');
  expect(Object.values(without.sources).map(({ type }) => type)).not.toContain('vector');
  expect(without.sources.published).toMatchObject({
    attribution: expect.stringContaining('OpenStreetMap') as string,
  });
  const text = (it: typeof style) => it.layers.find(({ id }) => id === 'names')?.layout;
  expect(text(style)).toMatchObject({ 'text-field': ['get', 'name_uk'] });
  expect(text(without)).toMatchObject({ 'text-field': ['get', 'name_en'] });
});

test('stage3-boundary-move AC-01 (layers only) ADM-02: the points of a district are drawn from zoom 14, and the chosen one apart', () => {
  const points: Position[] = [
    [30, 50],
    [31, 50],
  ];
  const { features } = boundaryData({ points, chosen: points[1]! }).points;
  expect(
    features.map(({ geometry, properties }) => [properties.kind, geometry.coordinates]),
  ).toEqual([
    ['point', points[0]],
    ['point', points[1]],
    ['chosen', points[1]],
  ]);
  expect(boundaryData({ points }).points.features).toHaveLength(2);
  for (const [id, kind] of [
    ['points', 'point'],
    ['chosen', 'chosen'],
  ] as const) {
    expect(layer(id)).toMatchObject({
      ...{ type: 'circle', source: 'points', minzoom: POINTS_ZOOM },
      filter: ['==', ['get', 'kind'], kind],
    });
  }
  expect(POINTS_ZOOM).toBe(14);
  expect(paint('chosen')['circle-radius']).toBeGreaterThan(
    Number(paint('points')['circle-radius']),
  );
  const moving = boundaryData({ moving: [points] }).moving.features;
  expect(moving.map(({ geometry }) => geometry)).toEqual([
    { type: 'LineString', coordinates: points },
  ]);
});

test('stage3-boundary-move AC-NFR-01 (layers only) ADM-03 NFR-03: the edge of a gap is dashed and that of an overlap is not, so a thin one is told apart too', () => {
  expect(paint('GAP-edge')['line-dasharray']).toBeDefined();
  expect(paint('OVERLAP-edge')['line-dasharray']).toBeUndefined();
  expect([paint('GAP-edge')['line-width'], paint('OVERLAP-edge')['line-width']]).toEqual([1.5, 3]);
});
