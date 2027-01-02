import type { Outline, Position } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { removedOf, type BoundaryContent } from './boundary-layers.ts';
import { replaceBackgrounds, update } from './boundary-updates.ts';

const outline: Outline = { type: 'MultiPolygon', coordinates: [] };
const district = (districtId: string) => ({
  ...{ districtId, outline, name: { uk: districtId, en: districtId } },
});
const published = [district('west'), district('east')];
const at: Position = [30, 50];
const first: BoundaryContent = {
  ...{ published, draft: [], removed: removedOf(published, []), problems: [], highlighted: null },
  ...{ points: [at], chosen: at, moving: [] },
};

function drawnBy(now: BoundaryContent, before?: BoundaryContent): string[] {
  const drawn: string[] = [];
  update(
    { getSource: ((id: string) => ({ setData: () => drawn.push(id) })) as never },
    ...([now, before] as const),
  );
  return drawn.sort();
}

test('stage3-boundary-move AC-NFR-02 (sources only) ADM-02 G-13: a move draws the working borders and the points again, and nothing else', () => {
  expect(drawnBy(first)).toEqual([
    'draft',
    'highlight',
    'moving',
    'names',
    'points',
    'problems',
    'published',
  ]);
  expect(drawnBy({ ...first }, first)).toEqual([]);
  const draft = [district('west')];
  const moved = { ...first, draft, removed: removedOf(published, draft), points: [at], chosen: at };
  expect(drawnBy(moved, first)).toEqual(['draft', 'points']);
  // While a point is dragged, and when a place is shown.
  expect(drawnBy({ ...first, moving: [[at, [31, 50]]] }, first)).toEqual(['moving']);
  expect(drawnBy({ ...first, highlighted: outline }, first)).toEqual(['highlight']);
  const hidden = [district('hidden')];
  expect(
    drawnBy({ ...first, draft: hidden, removed: removedOf(published, hidden) }, first),
  ).toEqual(['draft', 'names']);
});

test('stage3-boundary-move AC-NFR-02 (files only) ADM-02 G-13: a new release replaces the background under the same map', () => {
  const calls: string[] = [];
  const say = (what: string) => (it: string | { id: string }, under?: unknown) => {
    const id = typeof it === 'string' ? it : it.id;
    calls.push([what, id, typeof under === 'string' ? under : ''].join(' ').trim());
  };
  const map = {
    ...{ addSource: say('source'), addLayer: say('layer') },
    ...{ removeSource: say('no source'), removeLayer: say('no layer') },
  } as unknown as Parameters<typeof replaceBackgrounds>[0];
  replaceBackgrounds(map, ['old'], ['new', 'more']);
  const layers = (id: string) => ['streets', 'areas', 'buildings'].map((name) => `${id}-${name}`);
  expect(calls).toEqual([
    ...layers('background-0').map((id) => `no layer ${id}`),
    'no source background-0',
    ...['background-0', 'background-1'].flatMap((id) => [
      `source ${id}`,
      ...layers(id).map((it) => `layer ${it} GAP-fill`),
    ]),
  ]);
});
