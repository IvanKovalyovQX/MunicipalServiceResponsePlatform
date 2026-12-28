import {
  addProtocol,
  AttributionControl,
  MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { BoundingBox } from '@msrp/contracts';
import { Protocol } from 'pmtiles';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { preventsOpening } from './map-error.ts';

setWorkerUrl(workerUrl);
addProtocol('pmtiles', new Protocol().tile);

/** Texts of the map in the language of the page. */
export interface MapLabels {
  readonly map: string;
  readonly zoomIn: string;
  readonly zoomOut: string;
}

export interface MapOptions {
  /** Must be memoised: a new object recreates the map. */
  readonly style: StyleSpecification;
  /** Must be stable, for example data from the query cache. */
  readonly bbox: BoundingBox;
  readonly labels: MapLabels;
  /** The map cannot be opened at all. */
  readonly onError: () => void;
  /** Called once for every created map. */
  readonly onCreate?: (map: MapLibreMap) => void;
}

export interface MapHandle {
  readonly container: RefObject<HTMLDivElement | null>;
  /** The map once its style has loaded, so that its features can be changed. */
  readonly map: MapLibreMap | null;
}

/** Creates a MapLibre map in the returned container and removes it on unmount. */
export function useMap(options: MapOptions): MapHandle {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<MapLibreMap | null>(null);
  const { style, bbox } = options;
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!container.current) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: container.current,
        style,
        bounds: bbox,
        fitBoundsOptions: { padding: 24 },
        maxZoom: 19,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
      });
    } catch {
      // For example, the browser has no WebGL.
      latest.current.onError();
      return;
    }
    // Not maxBounds: it would crop an area whose proportions differ from those of the screen.
    map.setMinZoom(map.getZoom() - 1);
    map.touchZoomRotate.disableRotation();
    map.addControl(new AttributionControl({ compact: false }));
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    let opened = false;
    map.on('sourcedata', (event) => {
      if (event.sourceDataType === 'metadata') opened = true;
    });
    map.on('error', (event) => {
      if (preventsOpening({ ofTile: 'tile' in event, opened })) latest.current.onError();
    });
    map.on('style.load', () => setReady(map));
    latest.current.onCreate?.(map);
    return () => {
      setReady(null);
      map.remove();
    };
  }, [style, bbox]);

  const { map: title, zoomIn, zoomOut } = options.labels;
  useEffect(() => {
    // The language can change while the map is open, and MapLibre takes its texts only once.
    for (const [selector, text] of [
      ['.maplibregl-canvas', title],
      ['.maplibregl-ctrl-zoom-in', zoomIn],
      ['.maplibregl-ctrl-zoom-out', zoomOut],
    ] as const) {
      const element = container.current?.querySelector(selector);
      element?.setAttribute('aria-label', text);
      if (element instanceof HTMLButtonElement) element.title = text;
    }
  }, [style, bbox, title, zoomIn, zoomOut]);

  return { container, map: ready };
}
