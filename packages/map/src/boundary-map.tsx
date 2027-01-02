import type { Outline } from '@msrp/contracts';
import type { GeoJSONSource, MapLibreMap } from 'maplibre-gl';
import { useEffect, useMemo, useState } from 'react';
import { boundsOf, firstView } from './boundary-framing.ts';
import {
  boundaryData,
  boundaryStyle,
  patternOf,
  type DrawnDistrict,
  type DrawnProblem,
} from './boundary-layers.ts';
import { districtName } from './style.ts';
import { showArea, useMap, type MapLabels } from './use-map.ts';

export type { DrawnDistrict, DrawnProblem };

/** What a person asked to see. A new object moves the map again. */
export interface BoundaryPlace {
  readonly outlines: readonly Outline[];
  /** Marked with a wide line, unlike a whole district. */
  readonly highlighted: boolean;
}

/** All lists must be stable: a new one draws the borders again. */
export interface BoundaryMapProps {
  /** One file for each district, with its streets, buildings and other areas. */
  readonly tilesUrls: readonly string[];
  readonly published: readonly DrawnDistrict[];
  readonly draft: readonly DrawnDistrict[];
  readonly problems: readonly DrawnProblem[];
  readonly place: BoundaryPlace | null;
  readonly locale: 'uk' | 'en';
  readonly labels: MapLabels;
  /** The map cannot be created. */
  readonly onError: () => void;
  /** The map stays, without some or all of the streets and buildings. */
  readonly onBackgroundError: () => void;
}

const addPatterns = (map: MapLibreMap) =>
  void map.on('style.load', () => {
    for (const kind of ['OVERLAP', 'GAP'] as const) map.addImage(kind, patternOf(kind));
  });

/** Borders of the districts of one city. To look at only: a click changes nothing. */
export function BoundaryMap(props: BoundaryMapProps) {
  const { tilesUrls, published, draft, problems, place, locale, ...options } = props;
  // Another language or other borders must not lose the view of the person.
  const [firstLocale] = useState(locale);
  const [bbox] = useState(() => firstView(published, draft));
  const files = tilesUrls.join('\n');
  const style = useMemo(
    () => boundaryStyle(files === '' ? [] : files.split('\n'), firstLocale),
    [files, firstLocale],
  );
  const { container, map } = useMap({ ...options, style, bbox, onCreate: addPatterns });

  const highlighted = place?.highlighted ? (place.outlines[0] ?? null) : null;
  useEffect(() => {
    if (!map) return;
    const data = boundaryData({ published, draft, problems, highlighted });
    for (const [id, features] of Object.entries(data)) {
      void map.getSource<GeoJSONSource>(id)?.setData(features);
    }
  }, [map, published, draft, problems, highlighted]);
  useEffect(() => {
    map?.setLayoutProperty('names', 'text-field', districtName(locale));
  }, [map, locale]);
  useEffect(() => {
    const area = place && boundsOf(place.outlines);
    if (map && area) showArea(map, area, 0);
  }, [map, place]);

  return <div ref={container} style={{ height: '100%' }} />;
}
