import type { AdminCity, AdminDepartment, AdminUnit, CityRef, StaffMe } from '@msrp/contracts';
import { adminOf, ALPHA, BETA, list, refusal, requestIn } from './disabled-city-kit.ts';
import { answers, visitedBy } from './portal-story-kit.tsx';
import { january } from './statistics/story-data.ts';
import { cityA, platformAdmin, staff } from './story-kit.tsx';

/** stage3-new-city-staff: a server with cities in every state. For stories only. */
export const GAMMA = {
  id: '00000000-0000-4000-8000-00000000000c',
  name: { uk: 'Гамма', en: 'Gamma' },
  timezone: 'Europe/Kyiv',
};
const DELTA = { ...GAMMA, id: '00000000-0000-4000-8000-00000000000d' };
export const WAITING = { uk: 'Гамма (ще не відкрите)', en: 'Gamma (not open yet)' };
export const WITHOUT_MAP = { uk: 'Дельта (ще не відкрите)', en: 'Delta (not open yet)' };

export const waits = (city: typeof GAMMA): CityRef => ({
  ...city,
  ...{ enabled: false, awaitsOpening: true },
});
const admin = (city: typeof GAMMA, more: Partial<AdminCity>): AdminCity => ({
  ...{ ...city, enabled: false, version: 1 },
  ...more,
});
const waiting = (city: typeof GAMMA) => admin(city, { awaitsOpening: true, hasMap: true });

/** The one that waits is on the second page. */
const everyCity = (city: typeof GAMMA) => (query: URLSearchParams) =>
  query.has('cursor')
    ? list([waiting(city)])
    : list(
        [
          admin(ALPHA, { enabled: true, awaitsOpening: false, hasMap: true }),
          admin(BETA, { awaitsOpening: false, hasMap: true }),
          admin(
            { ...DELTA, name: { uk: 'Дельта', en: 'Delta' } },
            { awaitsOpening: true, hasMap: false },
          ),
        ],
        'next',
      );

const ROADS: AdminDepartment = {
  ...{ id: 'roads', name: { uk: 'Дороги', en: 'Roads' } },
  ...{ enabled: true, version: 1 },
};
const unit = (id: string, uk: string, en: string, districtActive = true): AdminUnit => ({
  ...{ id, districtId: `of-${id}`, districtName: { uk, en }, districtActive },
  ...{ departmentId: ROADS.id, overdueThresholdPercent: 20 },
});
const PAGES = [
  [unit('north', 'Північ', 'North'), unit('gone', 'Захід', 'West', false)],
  [unit('south', 'Південь', 'South')],
] as const;
/** As the form names them: the hidden district is not there. */
export const OFFERED = {
  uk: ['Дороги, Південь', 'Дороги, Північ'],
  en: ['Roads, North', 'Roads, South'],
};

/** The units and the list of every city, which a story can take away for a while. */
export const WAITING_UNITS = `/admin/cities/${GAMMA.id}/units`;
export const servesUnits = () =>
  answers.set(WAITING_UNITS, (query) =>
    query.has('cursor') ? list(PAGES[1]) : list(PAGES[0], 'next'),
  );
export const servesCities = (city = GAMMA) => answers.set('/admin/cities', everyCity(city));

/** Answers are found by the end of the address, so the longer ones come first. */
export const servesWaiting =
  (who: StaffMe = platformAdmin, city = GAMMA) =>
  () => {
    const restore = visitedBy(who)();
    servesCities(city);
    servesUnits();
    answers.set(`/admin/cities/${GAMMA.id}/departments`, () => list([ROADS]));
    answers.set(`/cities/${GAMMA.id}/units`, () => refusal(404, 'NOT_FOUND'));
    answers.set('/analytics/summary', () =>
      Promise.resolve(Response.json({ ...january, cityId: GAMMA.id })),
    );
    answers.set('/complaints/units', () =>
      Promise.resolve(Response.json({ items: [], categories: [], districts: [] })),
    );
    answers.set('/cities', () => list([{ ...cityA, ...ALPHA }]));
    const own = waits(city);
    answers.set('/staff/access-requests', () => list([{ ...requestIn(own), units: [] }]));
    answers.set('/staff/accounts', () =>
      list(staff.map((it) => (it.city ? { ...it, city: own, units: [] } : it))),
    );
    return restore;
  };
export const adminOfWaiting = (city = GAMMA) => adminOf(waits(city));
