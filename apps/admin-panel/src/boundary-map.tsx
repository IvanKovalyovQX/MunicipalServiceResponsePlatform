import type { BoundaryMapProps } from '@msrp/map';
import { lazy, useEffect, type ComponentType } from 'react';

type MapPackage = Pick<typeof import('@msrp/map'), 'BoundaryMap'>;

/** When the code of the map cannot be loaded, it counts as a map that cannot be created. */
export const mapFrom =
  (load: () => Promise<MapPackage>) =>
  async (): Promise<{ default: ComponentType<BoundaryMapProps> }> => {
    try {
      return { default: (await load()).BoundaryMap };
    } catch {
      return { default: NoMap };
    }
  };

function NoMap({ onError }: BoundaryMapProps) {
  useEffect(() => onError(), [onError]);
  return null;
}

/** The map code is large, so only the page of district boundaries loads it, when it is open. */
export const LazyMap = lazy(mapFrom(() => import('@msrp/map')));
