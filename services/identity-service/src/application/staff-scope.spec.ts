import type { StaffRole } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';
import { expect, test, vi } from 'vitest';
import { upstreamUnavailable } from '../infrastructure/read-upstream.ts';
import { readCityUnits, readCityUnitsFor, requireOpeningRight } from './staff-scope.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-000000000001';
const UNIT = { id: 'u1', districtId: 'd1', name: { uk: 'С', en: 'S' }, active: true };
const known = { id: CITY, name: { uk: 'Місто', en: 'City' } };
type State = 'open' | 'waiting' | 'neither';
function directories(state: State) {
  const geo = {
    city: vi.fn(() => Promise.resolve(state === 'open' ? known : null)),
    isWaiting: vi.fn(() => Promise.resolve(state === 'waiting')),
    cityForDisplay: vi.fn(() => Promise.reject(new Error('not asked'))),
  };
  const catalog = {
    units: vi.fn(() => Promise.resolve([UNIT])),
    unitsForDisplay: vi.fn(() => Promise.reject(new Error('not asked'))),
  };
  return { geo, catalog };
}
/** What the caller gets: an error with its field, or the units with the mark. */
const outcomeOf = (work: Promise<object>) =>
  work.then(
    ({ units, isWaiting = false }: { units?: unknown; isWaiting?: boolean }) => ({
      units,
      isWaiting,
    }),
    (error: unknown) => {
      if (!(error instanceof ProblemError)) throw error;
      return [error.status, error.code, error.errors?.[0]?.field];
    },
  );
const UNKNOWN = [400, 'VALIDATION_FAILED', 'cityId'];

test.each(['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const)(
  'stage3-new-city-staff AC-03 (reading only) STF-01 D-01: a public request for %s never asks whether a city waits',
  async (role) => {
    for (const state of ['waiting', 'neither'] as const) {
      const given = directories(state);
      expect(await outcomeOf(readCityUnits(given, { role, cityId: CITY })), state).toEqual(UNKNOWN);
      expect(given.geo.isWaiting).not.toHaveBeenCalled();
      expect(given.geo.cityForDisplay).not.toHaveBeenCalled();
    }
  },
);

test.each<[State, StaffRole, unknown]>([
  ['open', 'PLATFORM_ADMIN', { units: [UNIT], isWaiting: false }],
  ['open', 'PORTAL_ADMIN', { units: [UNIT], isWaiting: false }],
  ['waiting', 'PLATFORM_ADMIN', { units: [UNIT], isWaiting: true }],
  ['waiting', 'PORTAL_ADMIN', [403, 'FORBIDDEN', undefined]],
  ['neither', 'PLATFORM_ADMIN', UNKNOWN],
  ['neither', 'PORTAL_ADMIN', UNKNOWN],
])(
  'stage3-new-city-staff AC-01 AC-02 AC-05 (rule only) STF-03 ROLE-02 D-02: in a city that is %s, a decision of %s',
  async (state, role, expected) => {
    const given = directories(state);
    const wanted = { role: 'EXECUTOR', cityId: CITY } as const;
    expect(await outcomeOf(readCityUnitsFor({ role }, given, wanted))).toEqual(expected);
    expect(given.geo.isWaiting).toHaveBeenCalledTimes(state === 'open' ? 0 : 1);
  },
);

test('stage3-new-city-staff AC-05 (reading only) D-03: a controller and a portal admin do not wait for the catalog', async () => {
  for (const role of ['CONTROLLER', 'PORTAL_ADMIN'] as const) {
    const given = directories('waiting');
    const read = readCityUnitsFor({ role: 'PLATFORM_ADMIN' }, given, { role, cityId: CITY });
    expect(await outcomeOf(read)).toEqual({ units: [], isWaiting: true });
    expect(given.catalog.units).not.toHaveBeenCalled();
  }
});

test.each(['city', 'isWaiting', 'units'] as const)(
  'stage3-new-city-staff AC-06 (reading only) D-04: without an answer of "%s" there is no decision',
  async (what) => {
    const given = directories('waiting');
    const failing = what === 'units' ? given.catalog.units : given.geo[what];
    failing.mockRejectedValue(upstreamUnavailable());
    const wanted = { role: 'EXECUTOR', cityId: CITY } as const;
    const read = readCityUnitsFor({ role: 'PLATFORM_ADMIN' }, given, wanted);
    expect(await outcomeOf(read)).toEqual([502, 'UPSTREAM_UNAVAILABLE', undefined]);
  },
);

test('stage3-new-city-staff AC-06 (reading only) D-04: one limit holds for all readings of a decision', async () => {
  const given = directories('waiting');
  const wanted = { role: 'EXECUTOR', cityId: CITY } as const;
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const { until } = await readCityUnitsFor({ role: 'PLATFORM_ADMIN' }, given, wanted);
  // The gateway gives up after 5 seconds.
  expect(timeout).toHaveBeenCalledExactlyOnceWith(4_000);
  timeout.mockRestore();
  expect(until).toBeInstanceOf(AbortSignal);
  for (const reading of [given.geo.city, given.geo.isWaiting, given.catalog.units]) {
    expect(reading).toHaveBeenCalledExactlyOnceWith(CITY, until);
  }
});

test('stage3-new-city-staff AC-02 (rule only) D-02: the right is asked only for a city that waits', () => {
  const waiting = { cityId: CITY, units: [], isWaiting: true } as const;
  expect(() => requireOpeningRight({ role: 'PORTAL_ADMIN' }, waiting)).toThrow('Not allowed');
  expect(() => requireOpeningRight({ role: 'PLATFORM_ADMIN' }, waiting)).not.toThrow();
  const open = { cityId: CITY, units: [] };
  expect(() => requireOpeningRight({ role: 'PORTAL_ADMIN' }, open)).not.toThrow();
});
