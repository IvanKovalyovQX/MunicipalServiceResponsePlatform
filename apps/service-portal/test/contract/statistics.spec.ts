import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { beforeEach, expect, test } from 'vitest';
import { PortalApi } from '../../src/api.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, integer, regex, string, uuid } = MatchersV3;
const SESSION = '__Host-msrp_staff=staff-session';
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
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
      body: { code: 'VALIDATION_FAILED' },
    });
  await pact.executeTest(async ({ url }) => {
    await expect(new PortalApi(url).getStatistics({ period: '2099' })).rejects.toMatchObject({
      status: 400,
    });
  });
});
