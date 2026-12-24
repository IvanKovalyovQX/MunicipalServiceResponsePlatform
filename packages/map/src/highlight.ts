import type { MapLibreMap } from 'maplibre-gl';
import { OBJECT_LAYERS } from './pick-object.ts';

type FeatureStates = Pick<MapLibreMap, 'removeFeatureState' | 'setFeatureState'>;

/** Highlights these objects of a district map, and nothing else. */
export function highlight(map: FeatureStates, ids: readonly string[]): void {
  for (const sourceLayer of OBJECT_LAYERS) {
    map.removeFeatureState({ source: 'district', sourceLayer });
    // The type of an object is not known here, and an ID belongs to one layer only.
    for (const id of ids) {
      map.setFeatureState({ source: 'district', sourceLayer, id }, { selected: true });
    }
  }
}
