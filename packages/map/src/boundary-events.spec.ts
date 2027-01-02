import type { MapLibreMap } from 'maplibre-gl';
import { expect, test, vi } from 'vitest';
import { watchErrors } from './map-error.ts';

/** A map that says what it is told to say. */
function setUp() {
  const listeners: Record<string, (event: object) => void> = {};
  const map = {
    on: (type: string, listener: (event: object) => void) => (listeners[type] = listener),
  } as unknown as Pick<MapLibreMap, 'on'>;
  const handlers = { onError: vi.fn(), onBackgroundError: vi.fn() };
  watchErrors(map, () => handlers);
  const opens = (sourceId: string) =>
    listeners.sourcedata?.({ sourceId, sourceDataType: 'metadata' });
  const fails = (event: object) => listeners.error?.(event);
  return { ...handlers, opens, fails };
}

test.each([
  ['first of all', [], ['background-1']],
  ['after the others', ['background-0', 'background-2', 'published'], ['background-1']],
  ['with all the others', [], ['background-0', 'background-1', 'background-2']],
])(
  'stage3-boundary-page AC-03 (events only) ADM-02 G-6: a district file that fails %s leaves the map and is reported',
  (_when, opened, failed) => {
    const map = setUp();
    opened.forEach(map.opens);
    for (const sourceId of failed) map.fails({ sourceId });
    expect(map.onBackgroundError).toHaveBeenCalledTimes(failed.length);
    expect(map.onError).not.toHaveBeenCalled();
  },
);

test('stage3-boundary-page AC-09 (events only) ADM-02 G-6: a lost tile says nothing, and a map that never opened is replaced', () => {
  const map = setUp();
  map.fails({ sourceId: 'background-0', tile: {} });
  map.fails({ sourceId: 'published', tile: {} });
  expect(map.onBackgroundError).not.toHaveBeenCalled();
  expect(map.onError).not.toHaveBeenCalled();
  map.fails({});
  expect(map.onError).toHaveBeenCalledTimes(1);
  map.opens('published');
  map.fails({});
  expect(map.onError).toHaveBeenCalledTimes(1);
});
