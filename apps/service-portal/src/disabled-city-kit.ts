import type { AdminCity, CityRef, StaffMe } from '@msrp/contracts';
import { answers, queries, requested, visitedBy } from './portal-story-kit.tsx';
import { january } from './statistics/story-data.ts';
import { cityA, portalAdmin, staff, petro } from './story-kit.tsx';

/** stage3-disabled-city: a server with one open and one disabled city. For stories only. */
export const ALPHA = {
  id: '00000000-0000-4000-8000-00000000000a',
  name: { uk: 'Альфа', en: 'Alpha' },
  timezone: 'Europe/Kyiv',
};
export const BETA = {
  id: '00000000-0000-4000-8000-00000000000b',
  name: { uk: 'Бета', en: 'Beta' },
  timezone: 'Asia/Tokyo',
};
export const DISABLED = { uk: 'Бета (вимкнене)', en: 'Beta (disabled)' };
/** 80 characters without a space. */
export const LONG = { uk: 'Довгемісто'.repeat(8), en: 'Long-town-'.repeat(8) };

export const off = (city: typeof BETA): CityRef => ({ ...city, enabled: false });
export const on = (city: typeof ALPHA): CityRef => ({ ...city, enabled: true });
const admin = (city: CityRef & { timezone: string }): AdminCity => ({
  ...{ id: city.id, name: city.name, timezone: city.timezone },
  ...{ enabled: city.enabled !== false, version: 1 },
});

export const list = (items: readonly object[], nextCursor: string | null = null) =>
  Promise.resolve(Response.json({ items, nextCursor }));
export const refusal = (status: number, code: string) =>
  Promise.resolve(Response.json({ code, status }, { status }));
/** The disabled city is on the first page, so only sorting puts it after the other one. */
export const twoPages = (query: URLSearchParams) =>
  query.has('cursor')
    ? list([admin({ ...ALPHA, enabled: true })])
    : list([admin({ ...BETA, enabled: false })], 'next');

const name = (en: string) => ({ uk: en, en });
export const UNITS = [{ id: 'unit-1', districtId: 'north', name: name('Roads, North') }];
export const FILTERS = {
  items: UNITS.map((unit) => ({ ...unit, active: false })),
  categories: [
    { id: 'pits', name: name('Pits'), enabled: true },
    { id: 'lamps', name: name('Lamps'), enabled: false },
  ],
  districts: [
    { id: 'north', name: name('North') },
    { id: 'south', name: name('South') },
  ],
};

export const adminOf = (city: CityRef): StaffMe => ({ ...portalAdmin, city });
export const requestIn = (city: CityRef) => ({
  ...{ ...petro, city },
  units: [{ ...UNITS[0]!, state: 'INACTIVE' as const }],
});
const accountsIn = (city: CityRef) => staff.map((it) => (it.city ? { ...it, city } : it));

/** The public routes do not know the disabled city. */
export const serves =
  (who: StaffMe, city: CityRef = off(BETA)) =>
  () => {
    const restore = visitedBy(who)();
    answers.set('/admin/cities', twoPages);
    answers.set(`/cities/${BETA.id}/units`, () => refusal(404, 'NOT_FOUND'));
    answers.set('/analytics/summary', () =>
      Promise.resolve(Response.json({ ...january, cityId: BETA.id })),
    );
    answers.set('/complaints/units', () => Promise.resolve(Response.json(FILTERS)));
    answers.set(`/cities/${ALPHA.id}/units`, () => list(UNITS));
    answers.set('/cities', () => list([{ ...cityA, ...ALPHA }]));
    answers.set('/staff/access-requests', () => list([requestIn(city)]));
    answers.set('/staff/accounts', () => list(accountsIn(city)));
    return restore;
  };

/** The requests for an address, with their queries. */
export const askedFor = (end: string) =>
  requested.flatMap((path, index) => (path.endsWith(end) ? [queries[index] ?? ''] : []));
