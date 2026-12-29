import type { BoundingBox } from '@msrp/contracts';
import type { MapLibreMap, PointLike } from 'maplibre-gl';
import { useEffect, useMemo, useRef } from 'react';
import { slideClear, slideUp } from './framing.ts';
import { highlight } from './highlight.ts';
import { clickAction, OBJECT_LAYERS, SELECT_ZOOM, type MapFeature } from './pick-object.ts';
import { nextSelection, NOTHING_SELECTED } from './selection.ts';
import { districtStyle } from './style.ts';
import { showArea, useMap, type MapLabels } from './use-map.ts';

export interface DistrictMapProps {
  readonly tilesUrl: string;
  readonly bbox: BoundingBox;
  readonly labels: MapLabels;
  /** The object whose window is open. */
  readonly objectId: string | null;
  /** The sections of the street that is being viewed. Must be memoised. */
  readonly sectionIds: readonly string[] | null;
  /** The map moves to show all of it whenever this changes. Must be stable. */
  readonly view: BoundingBox | null;
  /** The chosen object: the map slides, but only as far as it is covered. Must be stable. */
  readonly keepClear?: BoundingBox | null;
  /** Width of the column on the left that the page covers. Areas are shown beside it. */
  readonly coveredLeft?: () => number;
  /** Height of the part of the map above the window of an object. Everything else is under it. */
  readonly uncoveredHeight?: () => number;
  readonly onObjectSelect: (id: string) => void;
  readonly onError: () => void;
}

function featuresAt(map: MapLibreMap, point: PointLike): MapFeature[] {
  // Not isStyleLoaded(): it is also false while any tile is loading, and clicks would be lost.
  if (!map.getLayer('buildings')) return [];
  const found = map.queryRenderedFeatures(point, { layers: [...OBJECT_LAYERS] });
  return found.flatMap(({ layer, properties }) => {
    const id: unknown = properties.id;
    return typeof id === 'string' ? [{ layer: layer.id, id, area: Number(properties.area) }] : [];
  });
}

/** Buildings, street sections and other areas of one district. */
export function DistrictMap(props: DistrictMapProps) {
  const { tilesUrl, objectId, sectionIds, view, keepClear, onObjectSelect } = props;
  const { uncoveredHeight, ...options } = props;
  const style = useMemo(() => districtStyle(tilesUrl), [tilesUrl]);
  const select = useRef(onObjectSelect);
  const covered = useRef(options.coveredLeft);
  const strip = useRef(uncoveredHeight);
  useEffect(() => {
    select.current = onObjectSelect;
    covered.current = options.coveredLeft;
    strip.current = uncoveredHeight;
  });

  const onCreate = (created: MapLibreMap) => {
    created.on('click', ({ point, lngLat }) => {
      const action = clickAction(created.getZoom(), featuresAt(created, point));
      if (action.kind === 'zoom') created.easeTo({ zoom: SELECT_ZOOM, around: lngLat });
      if (action.kind === 'select') select.current(action.id);
    });
    created.on('mousemove', ({ point }) => {
      const selects = clickAction(created.getZoom(), featuresAt(created, point)).kind === 'select';
      created.getCanvas().style.cursor = selects ? 'pointer' : '';
    });
  };
  const { container, map } = useMap({ ...options, style, onCreate });

  const selection = useRef(NOTHING_SELECTED);
  useEffect(() => {
    selection.current = nextSelection(selection.current, { objectId, sectionIds });
    if (map) highlight(map, selection.current.ids);
  }, [map, objectId, sectionIds]);

  useEffect(() => {
    if (map && view) showArea(map, view, covered.current?.() ?? 0);
  }, [map, view]);

  useEffect(() => {
    if (!map || !keepClear) return;
    const [west, south, east, north] = keepClear;
    const lowerLeft = map.project([west, south]);
    const { y: top } = map.project([east, north]);
    const right = slideClear(lowerLeft.x, covered.current?.() ?? 0);
    const up = slideUp(top, lowerLeft.y, strip.current?.() ?? Infinity);
    if (right > 0 || up > 0) map.panBy([-right, up], { animate: false });
    // Also when the same object has just been framed again.
  }, [map, view, keepClear]);

  return <div ref={container} style={{ height: '100%' }} />;
}
