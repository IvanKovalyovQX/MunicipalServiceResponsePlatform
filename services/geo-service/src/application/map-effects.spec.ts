import { expect, test, vi } from 'vitest';
import { MapEffects, type EffectBasis, type OpenComplaintCounts } from './map-effects.ts';
import type { MapUpdateSnapshot } from './map-update.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const east = { uk: 'Східний', en: 'East' };
const facts = { isStaged: true, newestReleaseId: 'release-1', dataVersion: 2 };
const snapshot = (state: string): MapUpdateSnapshot =>
  ({
    ...{ facts, running: null, seenAt: NOW },
    update: {
      ...{ id: 'update-1', state, startedAt: NOW, finishedAt: NOW, confirmedAt: NOW },
      ...{ releaseId: 'release-1', dataVersion: 2 },
    },
  }) as unknown as MapUpdateSnapshot;

function setUp(basis: EffectBasis, state = 'READY') {
  const open: OpenComplaintCounts = {
    objects: new Map([
      ['house-8', 2],
      ['house-9', 5],
    ]),
    districts: new Map([
      ['east', 3],
      ['west', 7],
    ]),
  };
  const count = vi.fn(() => Promise.resolve(open));
  const store = {
    read: (id: string) => Promise.resolve(id === 'city-a' ? snapshot(state) : null),
    effects: () => Promise.resolve(basis),
  };
  return { count, effects: new MapEffects(store, { count }, { now: () => NOW }) };
}
const both = { hiddenObjects: ['house-8', 'house-0'], goneDistricts: [{ id: 'east', name: east }] };

test('stage3-map-publish AC-07 (counting only) ADM-04: only what the report takes away is counted', async () => {
  const { count, effects } = setUp(both);
  expect(await effects.read('city-a', 'update-1')).toEqual({
    openOnHidden: 2,
    districts: [{ name: east, openComplaints: 3 }],
  });
  expect(count).toHaveBeenCalledWith('city-a');

  const quiet = setUp({ hiddenObjects: [], goneDistricts: [] });
  expect(await quiet.effects.read('city-a', 'update-1')).toEqual({
    openOnHidden: 0,
    districts: [],
  });
  expect(quiet.count).not.toHaveBeenCalled();
});

test('stage3-map-publish AC-07 AC-01 (rules only) ADM-04: when there are no figures', async () => {
  const { count, effects } = setUp(both);
  await expect(effects.read('city-x', 'update-1')).rejects.toMatchObject({ status: 404 });
  await expect(effects.read('city-a', 'update-2')).rejects.toMatchObject({ status: 404 });
  for (const state of ['QUEUED', 'CONFIRMED', 'PUBLISHED', 'CANCELLED', 'FAILED']) {
    const other = setUp(both, state);
    await expect(other.effects.read('city-a', 'update-1'), state).rejects.toMatchObject({
      status: 409,
    });
    expect(other.count).not.toHaveBeenCalled();
  }
  count.mockRejectedValueOnce(new Error('what complaint-service wrote'));
  await expect(effects.read('city-a', 'update-1')).rejects.toMatchObject({
    status: 503,
    message: expect.not.stringContaining('wrote') as string,
  });
});
