import type { FeatureIdentifier } from 'maplibre-gl';
import { expect, test } from 'vitest';
import { highlight } from './highlight.ts';

/** Keeps feature states as MapLibre does: by layer and ID, until they are removed. */
function fakeMap() {
  const states = new Map<string, Set<string>>();
  return {
    selected: () =>
      Object.fromEntries([...states].map(([layer, ids]) => [layer, [...ids].toSorted()])),
    map: {
      removeFeatureState({ sourceLayer }: FeatureIdentifier) {
        states.delete(sourceLayer!);
      },
      setFeatureState({ source, sourceLayer, id }: FeatureIdentifier, state: unknown) {
        expect(source).toBe('district');
        expect(state).toEqual({ selected: true });
        states.set(sourceLayer!, (states.get(sourceLayer!) ?? new Set()).add(String(id)));
      },
    } as unknown as Parameters<typeof highlight>[0],
  };
}
const inEveryLayer = (...ids: string[]) => ({ buildings: ids, streets: ids, areas: ids });

test('AC-01 AC-10 MAP-04: the object of the window is highlighted, whatever its type', () => {
  const { map, selected } = fakeMap();
  highlight(map, ['house']);
  expect(selected()).toEqual(inEveryLayer('house'));
});

test('AC-29 MAP-06: every section of a street is highlighted', () => {
  const { map, selected } = fakeMap();
  highlight(map, ['first', 'second', 'third']);
  expect(selected()).toEqual(inEveryLayer('first', 'second', 'third'));
});

test('AC-01: a new choice replaces the old one, and an empty one removes it', () => {
  const { map, selected } = fakeMap();
  highlight(map, ['first', 'second']);
  highlight(map, ['house']);
  expect(selected()).toEqual(inEveryLayer('house'));
  highlight(map, []);
  expect(selected()).toEqual({});
});
