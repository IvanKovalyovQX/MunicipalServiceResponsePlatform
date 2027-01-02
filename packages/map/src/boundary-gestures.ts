import type { Position } from '@msrp/contracts';
import type { MapLibreMap, MapMouseEvent, MapTouchEvent } from 'maplibre-gl';
import { POINTS_ZOOM } from './boundary-layers.ts';

export interface GestureTarget {
  readonly points: readonly Position[];
  /** The only point that can be dragged. */
  readonly chosen: Position | null;
  /** The next click gives the chosen point its new place. */
  readonly armed: boolean;
  readonly onChoose: (at: Position) => void;
  /** Once for each drag or armed click that came to its end. */
  readonly onMove: (to: Position) => void;
}

/** In pixels around a point. A finger covers more than a pointer. */
const REACH = { mouse: 12, touch: 22 } as const;
/** A hand is never quite still. */
const STILL = 3;

interface Spot {
  readonly x: number;
  readonly y: number;
}
type Pointed = MapMouseEvent | MapTouchEvent;
type GestureMap = Pick<
  MapLibreMap,
  'on' | 'off' | 'project' | 'unproject' | 'getZoom' | 'getContainer'
>;

/**
 * The rules of editing on the map. `target` is asked at every event, and nothing when nothing may
 * be changed. `show` draws a place while it is not yet decided. `page` hears what happens outside
 * of the map: a gesture that is cut short there moves nothing.
 */
export function watchGestures(
  map: GestureMap,
  target: () => GestureTarget | null,
  show: (at: Position | null) => void,
  page: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
): () => void {
  let from: Spot | null = null;
  let dragged: Position | null = null;
  const away = ([longitude, latitude]: Position, { x, y }: Spot) => {
    const place = map.project([longitude, latitude]);
    return Math.hypot(place.x - x, place.y - y);
  };
  const placeOf = ({ x, y }: Spot): Position => {
    const { lng, lat } = map.unproject([x, y]).wrap();
    return [lng, lat];
  };
  const stop = () => {
    if (!from) return;
    from = null;
    show(null);
  };
  const isInside = ({ x, y }: Spot) => {
    const { clientWidth, clientHeight } = map.getContainer();
    return x >= 0 && y >= 0 && x <= clientWidth && y <= clientHeight;
  };

  const begin = (reach: number) => (event: Pointed) => {
    // A second finger zooms.
    if ('points' in event && event.points.length > 1) return stop();
    const now = target();
    if (!now?.chosen || now.armed || map.getZoom() < POINTS_ZOOM) return;
    if (away(now.chosen, event.point) > reach) return;
    // Otherwise the map itself would move.
    event.preventDefault();
    from = event.point;
    dragged = now.chosen;
  };
  /** The keyboard may have removed the point, or chosen another one, while it was held. */
  const isStillChosen = () => {
    const chosen = target()?.chosen;
    return chosen?.[0] === dragged?.[0] && chosen?.[1] === dragged?.[1];
  };
  const drag = ({ point }: Pointed) => {
    if (!from) return;
    if (!target()?.chosen || !isStillChosen()) return stop();
    show(placeOf(point));
  };
  const end = ({ point }: Pointed) => {
    if (!from) return;
    const isMoved = Math.hypot(point.x - from.x, point.y - from.y) >= STILL;
    stop();
    if (isMoved && isInside(point) && isStillChosen()) target()?.onMove(placeOf(point));
  };
  const click = ({ point }: MapMouseEvent) => {
    const now = target();
    if (!now) return;
    if (now.armed) return now.onMove(placeOf(point));
    if (map.getZoom() < POINTS_ZOOM) return;
    let best: { readonly at: Position; readonly away: number } | undefined;
    for (const at of now.points) {
      const distance = away(at, point);
      if (distance <= REACH.mouse && (!best || distance < best.away)) best = { at, away: distance };
    }
    if (best) now.onChoose(best.at);
  };

  const [beginMouse, beginTouch] = [begin(REACH.mouse), begin(REACH.touch)];
  map.on('mousedown', beginMouse);
  map.on('touchstart', beginTouch);
  map.on('mousemove', drag);
  map.on('touchmove', drag);
  map.on('mouseup', end);
  map.on('touchend', end);
  map.on('touchcancel', stop);
  map.on('click', click);

  const onKey = (event: Event) => {
    if ((event as KeyboardEvent).key === 'Escape') stop();
  };
  /** A window that opens takes the focus. */
  const onFocus = ({ target: element }: Event) => {
    if ((element as Element | null)?.closest('dialog')) stop();
  };
  const outside = [
    ['keydown', onKey],
    ['focusin', onFocus],
    ['pointercancel', stop],
    // The map hears its own release first, so this one was outside of it.
    ['mouseup', stop],
  ] as const;
  for (const [type, listener] of outside) page.addEventListener(type, listener);

  return () => {
    map.off('mousedown', beginMouse);
    map.off('touchstart', beginTouch);
    map.off('mousemove', drag);
    map.off('touchmove', drag);
    map.off('mouseup', end);
    map.off('touchend', end);
    map.off('touchcancel', stop);
    map.off('click', click);
    for (const [type, listener] of outside) page.removeEventListener(type, listener);
  };
}
