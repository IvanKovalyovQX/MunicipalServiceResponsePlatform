import type { GeoJSONSource, MapLibreMap } from 'maplibre-gl';
import {
  backgroundOf,
  backgroundsOf,
  dataOf,
  FIRST_ON_BACKGROUND,
  type BoundaryContent,
  type DataSource,
} from './boundary-layers.ts';
import { vectorSource } from './style.ts';

/** What each source is made of. It is drawn again only when one of these is another object. */
const PARTS: Readonly<Record<DataSource, readonly (keyof BoundaryContent)[]>> = {
  published: ['published'],
  draft: ['draft'],
  problems: ['problems'],
  highlight: ['highlighted'],
  names: ['published', 'removed'],
  points: ['points', 'chosen'],
  moving: ['moving'],
};

/** Draws what has changed, and everything on a new map. */
export function update(
  map: Pick<MapLibreMap, 'getSource'>,
  now: BoundaryContent,
  before?: BoundaryContent,
): void {
  for (const source of Object.keys(PARTS) as DataSource[]) {
    if (before && PARTS[source].every((part) => now[part] === before[part])) continue;
    void map.getSource<GeoJSONSource>(source)?.setData(dataOf[source](now));
  }
}

/** Other files under the same map: a new release has other addresses. */
export function replaceBackgrounds(
  map: Pick<MapLibreMap, 'addLayer' | 'addSource' | 'removeLayer' | 'removeSource'>,
  before: readonly string[],
  now: readonly string[],
): void {
  for (const { id } of backgroundsOf(before)) {
    for (const layer of backgroundOf(id)) map.removeLayer(layer.id);
    map.removeSource(id);
  }
  for (const { id, url } of backgroundsOf(now)) {
    map.addSource(id, vectorSource(url));
    for (const layer of backgroundOf(id)) map.addLayer(layer, FIRST_ON_BACKGROUND);
  }
}
