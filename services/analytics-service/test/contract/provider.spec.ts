import 'reflect-metadata';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
  type StaffActor,
} from '@msrp/service-kit';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { createAnalyticsApp } from '../../src/app.ts';
import type { CityStructure } from '@msrp/contracts/internal';
import type { ZoneAnswer } from '../../src/application/city-zones.ts';
import { Summaries } from '../../src/application/summary.ts';
import type { Pair } from '../../src/domain/breakdown.ts';

const NOW = new Date('2026-03-30T12:00:00Z');
const TOKEN = 'the-real-credential';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const DISTRICT = 'd0000000-0000-4000-8000-000000000001';
const DEPARTMENT = 'e0000000-0000-4000-8000-000000000001';
const UNIT = 'b0000000-0000-4000-8000-000000000001';
const counts = {
  ...{ submitted: 3, closed: 3, rejected: 1, onTime: 1, reopened: 0, resolutionMs: 6652829000 },
};
const structure: CityStructure = {
  districts: [{ id: DISTRICT, name: { uk: 'Північний', en: 'North' }, active: true }],
  ...{ departments: [], units: [] },
};
const withUnit: CityStructure = {
  ...structure,
  departments: [{ id: DEPARTMENT, name: { uk: 'Дороги', en: 'Roads' }, active: true }],
  units: [
    { id: UNIT, departmentId: DEPARTMENT, districtId: DISTRICT, overdueThresholdPercent: 24 },
  ],
};
const pairOf = (unitId: string | null, active: number, overdue: number): Pair => ({
  ...{ districtId: DISTRICT, unitId, active, overdue, current: counts, previous: counts },
});
let pairs: readonly Pair[];
let zone: ZoneAnswer;
let known: CityStructure;
const structureOf = () => Promise.resolve(known);
/** Everything but the database, geo-service and catalog-service is real. The API tests prove the figures. */
const summaries = new Summaries(
  {
    read: () =>
      Promise.resolve({
        ...{ lastReadAt: NOW, completedAt: NOW, firstSubmittedAt: NOW },
        pairs,
      }),
  },
  { zoneOf: () => Promise.resolve(zone) },
  { structureOf, readAgain: structureOf },
  { upToDateAt: NOW, wasRefused: false },
  { now: () => NOW },
);

let app: Awaited<ReturnType<typeof createAnalyticsApp>>;
beforeAll(async () => {
  app = await createAnalyticsApp({
    ...{ store: { ping: () => Promise.resolve() }, summaries },
    access: { gatewayToken: TOKEN, assertionKey: publicKey, clock: systemClock },
  });
  await app.listen(0, '127.0.0.1');
});
afterAll(() => app.close());

test('stage2-city-statistics: analytics-service honours the contract of the gateway', async () => {
  const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
  const file = '../../../../pacts/api-gateway-analytics-service.json';
  const admin: StaffActor = {
    ...{ type: 'STAFF', role: 'PLATFORM_ADMIN', cityId: null, unitIds: [] },
    ...{ accountId: randomUUID(), sessionId: randomUUID() },
    sessionStartedAt: NOW.toISOString(),
  };
  await new Verifier({
    provider: 'analytics-service',
    providerBaseUrl: `http://127.0.0.1:${port}`,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = TOKEN;
      req.headers[ASSERTION_HEADER] = signAssertion(
        ...([admin, 'analytics-service', privateKey, systemClock] as const),
      );
      next();
    },
    stateHandlers: {
      'statistics of the city exist': () => {
        zone = { timeZone: 'Europe/Kyiv' };
        known = structure;
        pairs = [pairOf(null, 10, 3)];
        return Promise.resolve();
      },
      'a unit of the city is above its threshold': () => {
        zone = { timeZone: 'Europe/Kyiv' };
        known = withUnit;
        pairs = [pairOf(UNIT, 4, 1)];
        return Promise.resolve();
      },
      'the district is of another city': () => {
        zone = { timeZone: 'Europe/Kyiv' };
        known = { ...structure, districts: [] };
        return Promise.resolve();
      },
      'the city does not exist': () => {
        zone = { timeZone: null, reason: 'NOT_LISTED' };
        return Promise.resolve();
      },
    },
    logLevel: 'warn',
  }).verifyProvider();
});
