export interface MapFailure {
  /** Whether the error is about one tile. */
  readonly ofTile: boolean;
  /** Whether the tile archive has been opened. */
  readonly opened: boolean;
}

/** Only a map that has not opened is replaced by a message. A lost tile leaves the rest usable. */
export const preventsOpening = ({ ofTile, opened }: MapFailure): boolean => !ofTile && !opened;
