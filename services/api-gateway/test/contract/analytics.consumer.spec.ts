import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, eachLike, integer, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const DEPARTMENT = 'e0000000-0000-4000-8000-000000000001';
const DISTRICT = 'd0000000-0000-4000-8000-000000000001';
const path = '/api/v1/staff/analytics/summary';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'analytics-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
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
const answer = {
  ...{ cityId: CITY, timezone: string('Europe/Kyiv'), today: day, firstDay: day },
  period: { id: '2026-01', from: day, to: day, isUnfinished: boolean(false) },
  previousPeriod: { id: '2025-12', from: day, to: day },
  ...{ current: figures, previous: figures, isLate: boolean(false), history: 'COMPLETE' },
  overdueNow: { active: integer(10), overdue: integer(3) },
  upToDateAt: regex('^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z$', '2026-03-30T12:00:00.000Z'),
};

interface Case {
  readonly name: string;
  readonly state: string;
  readonly query: Record<string, string>;
  readonly status: number;
  readonly answer: object;
}
const cases: Case[] = [
  {
    ...{ name: 'the statistics of a chosen city', state: 'statistics of the city exist' },
    ...{ query: { period: '2026-01', cityId: CITY }, status: 200, answer },
  },
  {
    ...{ name: 'the statistics of an unknown city', state: 'the city does not exist' },
    ...{ query: { cityId: CITY }, status: 404, answer: { code: 'NOT_FOUND' } },
  },
];

const chosen = { period: '2026-01', cityId: CITY, districtId: DISTRICT };
const ofParts: Case[] = [
  {
    ...{ name: 'the statistics of a district without a department', status: 200 },
    ...{ state: 'statistics of the city exist', query: { ...chosen, departmentId: 'none' } },
    answer: { ...answer, breakdown },
  },
  {
    ...{ name: 'the statistics of a district of another city', status: 400, query: chosen },
    state: 'the district is of another city',
    answer: { code: 'VALIDATION_FAILED', errors: [{ field: 'districtId' }] },
  },
];

const alert = {
  ...{ districtId: uuid(DISTRICT), departmentId: uuid(DEPARTMENT) },
  ...{ active: integer(4), overdue: integer(1), thresholdPercent: integer(24) },
};
const ofAlerts: Case[] = [
  {
    ...{ name: 'the statistics of a city with a unit above its threshold', status: 200 },
    ...{ state: 'a unit of the city is above its threshold', query: { cityId: CITY } },
    answer: { breakdown: { alerts: eachLike(alert) } },
  },
];

test.each([
  ...cases.map((it) => ({ ...it, id: 'stage2-city-statistics AC-01 AC-04' })),
  ...ofParts.map((it) => ({ ...it, id: 'stage2-statistics-breakdown AC-02 AC-04' })),
  ...ofAlerts.map((it) => ({ ...it, id: 'stage2-overdue-alert AC-03' })),
])('$id (contract only): $name', async (it) => {
  const type = it.status < 300 ? 'application/json' : 'application/problem+json';
  const real = { [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'platform-admin' };
  pact
    .given(it.state)
    .uponReceiving(it.name)
    .withRequest({
      ...{ method: 'GET', path, query: it.query },
      // The provider test replaces the example credentials with real ones.
      headers: Object.fromEntries(
        Object.entries(real).map(([header, value]) => [header, string(value)]),
      ),
    })
    .willRespondWith({
      status: it.status,
      headers: { 'Content-Type': regex(`${type.replace('+', '\\+')}.*`, type) },
      body: it.answer,
    });
  await pact.executeTest(async ({ url }) => {
    const response = await new HttpUpstream(url).send({
      ...{ method: 'GET', path, headers: real, correlationId: CITY },
      query: `?${new URLSearchParams(it.query).toString()}`,
    });
    expect(response.status).toBe(it.status);
  });
});
