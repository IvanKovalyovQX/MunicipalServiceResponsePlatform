import { afterEach, expect, test } from 'vitest';
import { DATABASES } from './databases.ts';
import { isPartialName, setName, timeOfSet } from './set-name.ts';

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

test.each(['UTC', 'Europe/Kyiv'])(
  'AC-01 NFR-07: the set name is the UTC time of the first snapshot (computer in %s)',
  (TZ) => {
    process.env.TZ = TZ;
    const takenAt = new Date('2026-12-27T10:15:00.900Z');
    expect(setName(takenAt)).toBe('20261227T101500Z');
    expect(timeOfSet('20261227T101500Z')).toEqual(new Date('2026-12-27T10:15:00Z'));
  },
);

test('AC-07 NFR-07: a .partial or foreign name is not a finished set', () => {
  expect(timeOfSet('20261227T101500Z')).not.toBeNull();
  for (const name of [
    ...['20261227T101500Z.partial', 'notes', '', '..', '../20261227T101500Z', '20261327T101500Z'],
    ...['20260230T101500Z', '20261227T101500Z\n', '20261227T101500Z.partial.partial'],
  ]) {
    expect(timeOfSet(name), name).toBeNull();
  }
  expect(isPartialName('20261227T101500Z.partial')).toBe(true);
  for (const name of ['20261227T101500Z', 'x.partial', '../20261227T101500Z.partial']) {
    expect(isPartialName(name), name).toBe(false);
  }
});

test('AC-01 NFR-07: snapshots are planned in the order complaint, identity, catalog, geo, media, notification, analytics', () => {
  expect(DATABASES).toEqual([
    'complaint',
    'identity',
    'catalog',
    'geo',
    'media',
    'notification',
    'analytics',
  ]);
});
