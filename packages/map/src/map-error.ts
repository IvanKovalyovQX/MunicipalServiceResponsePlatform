import type { MapLibreMap } from 'maplibre-gl';

export interface MapFailure {
  /** Whether the error is about one tile. */
  readonly ofTile: boolean;
  /** Whether the tile archive has been opened. */
  readonly opened: boolean;
}

/** Only a map that has not opened is replaced by a message. A lost tile leaves the rest usable. */
export const preventsOpening = ({ ofTile, opened }: MapFailure): boolean => !ofTile && !opened;

/** The sources under a map of boundaries begin with this. The map can do without them. */
export const BACKGROUND = 'background-';

export interface LossHandlers {
  /** The map cannot be opened at all. */
  readonly onError: () => void;
  /** An archive of the background cannot be opened, maybe one of several. The map stays. */
  readonly onBackgroundError?: (() => void) | undefined;
}

/** `handlers` is asked at every error, because those of a page change with each rendering. */
export function watchErrors(map: Pick<MapLibreMap, 'on'>, handlers: () => LossHandlers): void {
  let opened = false;
  map.on('sourcedata', ({ sourceDataType }) => {
    if (sourceDataType === 'metadata') opened = true;
  });
  map.on('error', (event) => {
    const ofTile = 'tile' in event;
    // The library adds the name of the source, and its types do not say so.
    const { sourceId } = event as { readonly sourceId?: string };
    if (sourceId?.startsWith(BACKGROUND)) {
      if (!ofTile) handlers().onBackgroundError?.();
    } else if (preventsOpening({ ofTile, opened })) handlers().onError();
  });
}
