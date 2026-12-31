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

const NOW = new Date('2026-03-30T12:00:00Z');
const TOKEN = 'the-real-credential';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const DISTRICT = 'd0000000-0000-4000-8000-000000000001';
const counts = {
  ...{ submitted: 3, closed: 3, rejected: 1, onTime: 1, reopened: 0, resolutionMs: 6652829000 },
};
const structure: CityStructure = {
  districts: [{ id: DISTRICT, name: { uk: 'Північний', en: 'North' }, active: true }],
  ...{ departments: [], units: [] },
};
let zone: ZoneAnswer;
let known: CityStructure;
const structureOf = () => Promise.resolve(known);
/** Everything but the database, geo-service and catalog-service is real. The API tests prove the figures. */
const summaries = new Summaries(
  {
    read: () =>
      Promise.resolve({
        ...{ lastReadAt: NOW, completedAt: NOW, firstSubmittedAt: NOW },
        pairs: [
          {
            ...{ districtId: DISTRICT, unitId: null, active: 10, overdue: 3 },
            ...{ current: counts, previous: counts },
          },
        ],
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
