import {
  addProtocol,
  AttributionControl,
  MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { BoundingBox } from '@msrp/contracts';
import { Protocol } from 'pmtiles';
import { useEffect, useRef, type RefObject } from 'react';

setWorkerUrl(workerUrl);
addProtocol('pmtiles', new Protocol().tile);

export interface MapOptions {
  /** Must be memoised: a new object recreates the map. */
  readonly style: StyleSpecification;
  /** Must be stable, for example data from the query cache. */
  readonly bbox: BoundingBox;
  readonly label: string;
  readonly onError: () => void;
  /** Called once for every created map. */
  readonly onCreate?: (map: MapLibreMap) => void;
}

/** Creates a MapLibre map in the returned container and removes it on unmount. */
export function useMap(options: MapOptions): RefObject<HTMLDivElement | null> {
  const container = useRef<HTMLDivElement>(null);
  const { style, bbox } = options;
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({
      container: container.current,
      style,
      bounds: bbox,
      fitBoundsOptions: { padding: 24 },
      maxZoom: 19,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
      locale: { 'Map.Title': latest.current.label },
    });
    // Not maxBounds: it would crop an area whose proportions differ from those of the screen.
    map.setMinZoom(map.getZoom() - 1);
    map.touchZoomRotate.disableRotation();
    map.addControl(new AttributionControl({ compact: false }));
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.on('error', () => latest.current.onError());
    latest.current.onCreate?.(map);
    return () => map.remove();
  }, [style, bbox]);

  return container;
}
