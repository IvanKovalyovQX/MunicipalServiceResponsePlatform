import { expect, test } from 'vitest';
import { describeScopes } from './staff-views.ts';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const catalog = { unitsForDisplay: () => Promise.reject(new Error('not asked')) } as never;

test('stage3-disabled-city AC-NFR-02 (identity-service only): a city that cannot be read keeps its ID, without a mark', async () => {
  const geo = {
    city: () => Promise.reject(new Error('not asked')),
    isWaiting: () => Promise.reject(new Error('not asked')),
    cityForDisplay: () => Promise.reject(new Error('down')),
  };
  const rows = [{ cityId: ID, unitIds: [] }];
  const [described] = await describeScopes({ geo, catalog }, rows);
  expect(described?.city).toEqual({ id: ID, name: { uk: '—', en: '—' } });
});

test('stage3-new-city-staff AC-06 (names only) D-04: names that come too late do not hold up the answer to a save', async () => {
  const geo = {
    city: () => Promise.reject(new Error('not asked')),
    isWaiting: () => Promise.reject(new Error('not asked')),
    cityForDisplay: () => new Promise<never>(() => undefined),
  };
  const until = AbortSignal.abort();
  const read = { cityId: ID, units: [], until };
  const [described] = await describeScopes({ geo, catalog }, [{ cityId: ID, unitIds: [] }], read);
  expect(described?.city).toEqual({ id: ID, name: { uk: '—', en: '—' } });
});
