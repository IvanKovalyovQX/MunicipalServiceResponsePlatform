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
import { MessageProviderPact, Verifier } from '@pact-foundation/pact';
import type { DomainEvent } from '@msrp/contracts/events';
import type pg from 'pg';
import { afterAll, beforeAll, test } from 'vitest';
import { createAnalyticsApp } from '../../src/app.ts';
import type { CityStructure } from '@msrp/contracts/internal';
import type { ZoneAnswer } from '../../src/application/city-zones.ts';
import { Summaries } from '../../src/application/summary.ts';
import type { Pair } from '../../src/domain/breakdown.ts';
import { addExceeded, outboxStore } from '../../src/infrastructure/outbox.ts';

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

/** The real writing and reading of the outbox, over a client that keeps one row. */
async function publishedEvent(): Promise<DomainEvent> {
  let row: object | undefined;
  const client = {
    query: (text: string, values: unknown[] = []) => {
      if (text.includes('INSERT INTO outbox')) {
        const [id, type, payload, correlation_id, occurred_at] = values;
        row = { id, type, payload, correlation_id, occurred_at };
      }
      return Promise.resolve({ rows: text.trimStart().startsWith('SELECT') ? [row] : [] });
    },
    release: () => undefined,
  } as unknown as pg.PoolClient;
  const pool = { connect: () => Promise.resolve(client) } as unknown as pg.Pool;
  const place = { cityId: randomUUID(), districtId: DISTRICT, departmentId: DEPARTMENT };
  const figures = { active: 4, overdue: 1, thresholdPercent: 20 };
  await addExceeded(client, { ...place, unitId: UNIT, ...figures }, randomUUID(), NOW);
  const events: DomainEvent[] = [];
  const publish = (event: DomainEvent) => Promise.resolve(void events.push(event));
  await outboxStore(pool, { now: () => NOW }).publishBatch(1, publish);
  if (!events[0]) throw new Error('No event was published');
  return events[0];
}

test('stage2-threshold-email AC-08 ANL-05: notification-service learns about a unit above its threshold', async () => {
  const file = '../../../../pacts/notification-service-analytics-service-events.json';
  await new MessageProviderPact({
    provider: 'analytics-service-events',
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    messageProviders: { 'a unit above its threshold': publishedEvent },
    stateHandlers: { 'a unit is above its threshold': () => Promise.resolve() },
    logLevel: 'warn',
  }).verify();
});
