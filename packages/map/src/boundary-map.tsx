import type { Outline, Position } from '@msrp/contracts';
import type { MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { boundsOf, firstView } from './boundary-framing.ts';
import { watchGestures, type GestureTarget } from './boundary-gestures.ts';
import {
  boundaryStyle,
  patternOf,
  POINTS_ZOOM,
  removedOf,
  type BoundaryContent,
  type DrawnDistrict,
  type DrawnProblem,
} from './boundary-layers.ts';
import { replaceBackgrounds, update } from './boundary-updates.ts';
import { districtName } from './style.ts';
import { showArea, useMap, type MapLabels } from './use-map.ts';

export type { DrawnDistrict, DrawnProblem };

/** What a person asked to see. A new object moves the map again. */
export interface BoundaryPlace {
  readonly outlines: readonly Outline[];
  /** Marked with a wide line, unlike a whole district. */
  readonly highlighted: boolean;
}

/** Changing the points of one district. */
export interface BoundaryEditing extends GestureTarget {
  /** The sides that meet in the chosen point: its neighbour, and the point itself. */
  readonly sides: readonly (readonly Position[])[];
  /** To be brought to the middle, near enough for its surroundings. A new object does it again. */
  readonly lookAt: { readonly at: Position } | null;
  /** Nothing can be changed for now. The points stay in sight. */
  readonly locked: boolean;
  /** Whether the map is near enough to show points. */
  readonly onPointsShown: (areShown: boolean) => void;
  /** Gives a way to ask where the middle of the map is. */
  readonly onMiddle: (middle: (() => Position) | null) => void;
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
  /** Absent when the map is to look at only. */
  readonly editing?: BoundaryEditing | undefined;
  /** The map cannot be created. */
  readonly onError: () => void;
  /** The map stays, without some or all of the streets and buildings. */
  readonly onBackgroundError: () => void;
}

const addPatterns = (map: MapLibreMap) =>
  void map.on('style.load', () => {
    for (const kind of ['OVERLAP', 'GAP'] as const) map.addImage(kind, patternOf(kind));
  });

const NONE: readonly never[] = [];
/** Near enough to tell streets apart. */
const LOOK_ZOOM = 16;

/** Borders of the districts of one city, and the points of one of them. */
export function BoundaryMap(props: BoundaryMapProps) {
  const { tilesUrls, published, draft, problems, place, locale, editing, ...options } = props;
  // Other files, another language or other borders must not lose the view of the person.
  const [first] = useState(() => ({
    style: boundaryStyle(tilesUrls, locale),
    bbox: firstView(published, draft),
  }));
  const { container, map } = useMap({ ...options, ...first, onCreate: addPatterns });

  const files = tilesUrls.join('\n');
  const shownFiles = useRef(files);
  useEffect(() => {
    if (!map || shownFiles.current === files) return;
    const listOf = (text: string) => (text === '' ? [] : text.split('\n'));
    replaceBackgrounds(map, listOf(shownFiles.current), listOf(files));
    shownFiles.current = files;
  }, [map, files]);

  const drawn = useRef<{ readonly map: MapLibreMap; readonly content: BoundaryContent }>(null);
  const draw = (on: MapLibreMap, content: BoundaryContent) => {
    update(on, content, drawn.current?.map === on ? drawn.current.content : undefined);
    drawn.current = { map: on, content };
  };
  useEffect(() => {
    if (!map) return;
    const before = drawn.current?.content;
    const isSame = before?.published === published && before.draft === draft;
    draw(map, {
      ...{ published, draft, problems },
      removed: isSame ? before.removed : removedOf(published, draft),
      highlighted: place?.highlighted ? (place.outlines[0] ?? null) : null,
      points: editing?.points ?? NONE,
      chosen: editing?.chosen ?? null,
      moving: before?.moving ?? NONE,
    });
  });
  useEffect(() => {
    map?.setLayoutProperty('names', 'text-field', districtName(locale));
  }, [map, locale]);
  useEffect(() => {
    const area = place && boundsOf(place.outlines);
    if (map && area) showArea(map, area, 0);
  }, [map, place]);

  const latest = useRef(editing);
  useEffect(() => {
    latest.current = editing;
  });
  useEffect(() => {
    if (!map) return;
    const show = (at: Position | null) => {
      const now = drawn.current?.content;
      const sides = latest.current?.sides ?? NONE;
      if (now) draw(map, { ...now, moving: at ? sides.map(([other]) => [other!, at]) : NONE });
    };
    const target = () => (latest.current?.locked ? null : (latest.current ?? null));
    return watchGestures(map, target, show, document);
  }, [map]);

  const isEditing = editing !== undefined;
  useEffect(() => {
    if (!map || !isEditing) return;
    let areShown: boolean | undefined;
    const look = () => {
      const now = map.getZoom() >= POINTS_ZOOM;
      if (now !== areShown) latest.current?.onPointsShown(now);
      areShown = now;
    };
    look();
    map.on('zoom', look);
    latest.current?.onMiddle(() => {
      const { lng, lat } = map.getCenter().wrap();
      return [lng, lat];
    });
    return () => {
      map.off('zoom', look);
      latest.current?.onMiddle(null);
    };
  }, [map, isEditing]);
  const lookAt = editing?.lookAt ?? null;
  useEffect(() => {
    if (!map || !lookAt) return;
    const [lng, lat] = lookAt.at;
    map.jumpTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), LOOK_ZOOM) });
  }, [map, lookAt]);
  const isArmed = editing?.armed === true;
  useEffect(() => {
    if (map) map.getCanvas().style.cursor = isArmed ? 'crosshair' : '';
  }, [map, isArmed]);

  return <div ref={container} style={{ height: '100%' }} />;
}
