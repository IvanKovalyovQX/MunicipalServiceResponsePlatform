import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { beforeEach, expect, test } from 'vitest';
import { PortalApi } from '../../src/api.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, eachLike, integer, regex, string, uuid } = MatchersV3;
const SESSION = '__Host-msrp_staff=staff-session';
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const DEPARTMENT = 'e0000000-0000-4000-8000-000000000001';
const DISTRICT = 'd0000000-0000-4000-8000-000000000001';
const path = '/api/v1/staff/analytics/summary';
const browser = actAsBrowser('http://localhost:5174');
beforeEach(() => {
  browser.cookie = SESSION;
});
const pact = new PactV3({
  consumer: 'service-portal',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const headers = { Cookie: SESSION };
const day = regex('^\\d{4}-\\d\\d-\\d\\d$', '2026-01-01');
const figures = {
  ...{ submitted: integer(3), closed: integer(3), rejected: integer(1), onTime: integer(1) },
  ...{ reopened: integer(0), resolutionSeconds: integer(6652829) },
};
const part = {
  ...{ id: uuid(DISTRICT), name: { uk: string('Північний'), en: string('North') } },
  ...{ isActive: boolean(true), current: figures },
  overdueNow: { active: integer(4), overdue: integer(2) },
};
const breakdown = {
  districts: eachLike(part),
  // Without a name only for `none` and `unknown`.
  departments: [{ ...part, id: 'none', name: null, isActive: null }],
};
const common = {
  ...{ cityId: uuid(CITY), timezone: string('Europe/Kyiv'), today: day },
  period: { id: string('2026-01'), from: day, to: day, isUnfinished: boolean(false) },
  previousPeriod: { id: string('2025-12'), from: day, to: day },
};

test('stage2-city-statistics AC-08 (contract only): the figures of a chosen city and period', async () => {
  pact
    .given('statistics of the city exist')
    .uponReceiving('a request for the statistics of a city')
    .withRequest({ method: 'GET', path, query: { period: '2026-01', cityId: CITY }, headers })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        ...{ ...common, firstDay: day, current: figures, previous: figures },
        overdueNow: { active: integer(10), overdue: integer(3) },
        upToDateAt: regex('^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z$', '2026-03-30T12:00:00.000Z'),
        ...{ isLate: boolean(false), history: 'COMPLETE' },
      },
    });
  await pact.executeTest(async ({ url }) => {
    const found = await new PortalApi(url).getStatistics({ period: '2026-01', cityId: CITY });
    expect(found).toMatchObject({ cityId: CITY, current: { resolutionSeconds: 6652829 } });
  });
});

test('stage2-city-statistics AC-07 (a) (contract only): statistics that are prepared', async () => {
  pact
    .given('statistics are being prepared')
    .uponReceiving('a request for the statistics of the own city')
    .withRequest({ method: 'GET', path, headers })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        ...{ ...common, firstDay: null, current: null, previous: null, overdueNow: null },
        breakdown: null,
        ...{ upToDateAt: null, isLate: boolean(true), history: 'PREPARING' },
      },
    });
  await pact.executeTest(async ({ url }) => {
    const found = await new PortalApi(url).getStatistics({});
    expect(found).toMatchObject({ history: 'PREPARING', current: null });
  });
});

test('stage2-city-statistics AC-09 (contract only): a period that has not begun', async () => {
  pact
    .given('the period has not begun')
    .uponReceiving('a request for the statistics of a future period')
    .withRequest({ method: 'GET', path, query: { period: '2099' }, headers })
    .willRespondWith({
      status: 400,
      headers: { 'Content-Type': 'application/problem+json' },
      // The page removes from its address what is named here.
      body: { code: 'VALIDATION_FAILED', errors: [{ field: 'period' }] },
    });
  await pact.executeTest(async ({ url }) => {
    await expect(new PortalApi(url).getStatistics({ period: '2099' })).rejects.toMatchObject({
      ...{ status: 400, errors: [{ field: 'period' }] },
    });
  });
});

const chosen = { period: '2026-01', cityId: CITY, districtId: DISTRICT };

test('stage2-statistics-breakdown AC-08 (contract only): districts and departments of a chosen part', async () => {
  const query = { ...chosen, departmentId: 'none' };
  pact
    .given('statistics of the city exist')
    .uponReceiving('a request for the statistics of a district without a department')
    .withRequest({ method: 'GET', path, query, headers })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        ...{ ...common, firstDay: day, current: figures, previous: figures, breakdown },
        ...{ overdueNow: { active: integer(1), overdue: integer(1) }, history: 'COMPLETE' },
      },
    });
  await pact.executeTest(async ({ url }) => {
    const found = await new PortalApi(url).getStatistics(query);
    expect(found.breakdown).toMatchObject({
      ...{
        districts: [{ id: DISTRICT, isActive: true }],
        departments: [{ id: 'none', name: null }],
      },
    });
  });
});

test('stage2-statistics-breakdown AC-09 (contract only): a refused district is named', async () => {
  pact
    .given('the district is of another city')
    .uponReceiving('a request for the statistics of a district of another city')
    .withRequest({ method: 'GET', path, query: chosen, headers })
    .willRespondWith({
      status: 400,
      headers: { 'Content-Type': 'application/problem+json' },
      body: { code: 'VALIDATION_FAILED', errors: [{ field: 'districtId' }] },
    });
  await pact.executeTest(async ({ url }) => {
    await expect(new PortalApi(url).getStatistics(chosen)).rejects.toMatchObject({
      ...{ status: 400, errors: [{ field: 'districtId' }] },
    });
  });
});

test('stage2-overdue-alert AC-03 (contract only): a unit above its threshold', async () => {
  const alert = {
    ...{ districtId: uuid(DISTRICT), departmentId: uuid(DEPARTMENT) },
    ...{ active: integer(4), overdue: integer(1), thresholdPercent: integer(24) },
  };
  pact
    .given('a unit of the city is above its threshold')
    .uponReceiving('a request for the statistics of a city with a unit above its threshold')
    .withRequest({ method: 'GET', path, query: { cityId: CITY }, headers })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: { ...common, breakdown: { alerts: eachLike(alert) }, history: 'COMPLETE' },
    });
  await pact.executeTest(async ({ url }) => {
    const { breakdown } = await new PortalApi(url).getStatistics({ cityId: CITY });
    expect(breakdown?.alerts).toEqual([
      {
        ...{ districtId: DISTRICT, departmentId: DEPARTMENT },
        ...{ active: 4, overdue: 1, thresholdPercent: 24 },
      },
    ]);
  });
});
