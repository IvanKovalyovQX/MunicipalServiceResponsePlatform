/** Engines still know the zone of Ukraine by its old name, some by both. */
const RENAMED: ReadonlyMap<string, string> = new Map([['Europe/Kiev', 'Europe/Kyiv']]);

/** `UTC`, `EST` and `Etc/GMT+2` name an offset, not a region. */
const isRegion = (zone: string) => zone.includes('/') && !zone.startsWith('Etc/');

/**
 * ADM-01. The time zones that an admin may choose for a city, in the order of their names. The
 * lists of the browser and of the server can differ a little: the server decides.
 */
export const regionZones = (known = Intl.supportedValuesOf('timeZone')): readonly string[] =>
  [...new Set(known.map((zone) => RENAMED.get(zone) ?? zone).filter(isRegion))].toSorted();

export const TIME_ZONES = regionZones();
