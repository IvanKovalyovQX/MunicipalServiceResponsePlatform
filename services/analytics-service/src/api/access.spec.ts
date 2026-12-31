import 'reflect-metadata';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { StaffRole } from '@msrp/contracts';
import { signAssertion, systemClock, type Actor, type StaffActor } from '@msrp/service-kit';
import { Controller, Get, type ExecutionContext } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createAnalyticsApp } from '../app.ts';
import type { SummaryRequest } from '../application/summary.ts';
import { AccessGuard } from './access.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-00000000000b';
const TOKEN = 'token-of-the-gateway';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const access = { gatewayToken: TOKEN, assertionKey: publicKey, clock: systemClock };
const read = vi.fn<(request: SummaryRequest) => Promise<never>>(() => Promise.resolve({} as never));
const ping = vi.fn(() => Promise.resolve());

let app: Awaited<ReturnType<typeof createAnalyticsApp>>;
let url = '';
beforeAll(async () => {
  app = await createAnalyticsApp({ store: { ping }, summaries: { read }, access });
  await app.listen(0, '127.0.0.1');
  const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
  url = `http://127.0.0.1:${port}`;
});
afterAll(() => app.close());
beforeEach(() => read.mockClear());

const session = {
  ...{ accountId: randomUUID(), sessionId: randomUUID() },
  sessionStartedAt: '2026-03-30T12:00:00.000Z',
};
const staff = (role: StaffRole, cityId: string | null = CITY): StaffActor => ({
  ...{ ...session, type: 'STAFF', role, unitIds: [] },
  cityId: role === 'PLATFORM_ADMIN' ? null : cityId,
});
const signed = (actor: Actor, audience = 'analytics-service', clock = systemClock) =>
  signAssertion(actor, audience, privateKey, clock);

async function ask(
  query: string,
  actor: Actor | string | undefined,
  token: string | undefined = TOKEN,
) {
  const assertion = typeof actor === 'object' ? signed(actor) : actor;
  const response = await fetch(`${url}/api/v1/staff/analytics/summary${query}`, {
    headers: {
      ...(token === undefined ? {} : { 'x-msrp-service-token': token }),
      ...(assertion === undefined ? {} : { 'x-msrp-assertion': assertion }),
    },
  });
  const { code } = (await response.json()) as { code?: string };
  return { status: response.status, code, cache: response.headers.get('cache-control') };
}

test('stage2-city-statistics AC-03 ROLE-01 ROLE-02 (service only): who may read which city', async () => {
  for (const role of ['CONTROLLER', 'PORTAL_ADMIN'] as const) {
    expect(await ask('?period=2026-01', staff(role))).toMatchObject({
      ...{ status: 200, cache: 'no-store' },
    });
    expect(read).toHaveBeenLastCalledWith({ cityId: CITY, isChosen: false, period: '2026-01' });
    expect(await ask(`?cityId=${CITY}`, staff(role))).toMatchObject({
      ...{ status: 400, code: 'VALIDATION_FAILED' },
    });
    expect(await ask('', staff(role, null))).toMatchObject({ status: 403 });
  }
  const admin = staff('PLATFORM_ADMIN');
  expect(await ask(`?cityId=${CITY.toUpperCase()}`, admin)).toMatchObject({ status: 200 });
  expect(read).toHaveBeenLastCalledWith({ cityId: CITY, isChosen: true, period: undefined });
  read.mockClear();
  expect(await ask('', admin)).toMatchObject({ status: 400 });
  expect(await ask('?cityId=abc', admin)).toMatchObject({ status: 400 });
  // The role is refused before the parameters are read.
  for (const query of ['', `?cityId=${CITY}`, '?period=wrong']) {
    expect(await ask(query, staff('EXECUTOR'))).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  }
  expect(read).not.toHaveBeenCalled();
});

test('stage2-city-statistics AC-03 ROLE-02 (service only): only the gateway, for staff', async () => {
  const controller = staff('CONTROLLER');
  expect(await ask('', controller)).toMatchObject({ status: 200 });
  read.mockClear();
  const past = { now: () => new Date(Date.now() - 61_000) };
  const refused = [
    await ask('', controller, 'another-token'),
    await ask('?period=wrong', controller, ''),
    await ask('', undefined),
    await ask('', 'forged.assertion'),
    await ask('', signed(controller, 'complaint-service')),
    await ask('', signed(controller, 'analytics-service', past)),
    await ask('', { ...session, type: 'RESIDENT', emailConfirmed: true }),
  ];
  for (const answer of refused) {
    expect(answer).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  }
  const withoutToken = await fetch(`${url}/api/v1/staff/analytics/summary`, {
    headers: { 'x-msrp-assertion': signed(controller) },
  });
  expect(withoutToken.status).toBe(401);
  expect(read).not.toHaveBeenCalled();
});

test('stage2-city-statistics AC-04 (parameters only): wrong parameters are refused', async () => {
  const admin = staff('PLATFORM_ADMIN');
  const wrong = [
    ...['period=2026-13', 'period=2026-Q5', 'period=26-03', 'period='],
    ...['period=2026-01&period=2026-02', 'from=2026-01-01', 'period[a]=2026-01', '%3Cb%3E=1'],
  ];
  for (const query of wrong) {
    const answer = await ask(`?cityId=${CITY}&${query}`, admin);
    expect(answer, query).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
  }
  expect(await ask(`?cityId=${CITY}&cityId=${CITY}`, admin)).toMatchObject({ status: 400 });
  expect(read).not.toHaveBeenCalled();
});

test('stage2-statistics-breakdown AC-04 (parameters only): a district and a department are IDs of one form', async () => {
  const controller = staff('CONTROLLER');
  const [one, two] = [
    'dddddddd-0000-4000-8000-00000000000a',
    'EEEEEEEE-0000-4000-8000-00000000000B',
  ];
  const fieldsOf = async (query: string) => {
    const response = await fetch(`${url}/api/v1/staff/analytics/summary?${query}`, {
      headers: { 'x-msrp-service-token': TOKEN, 'x-msrp-assertion': signed(controller) },
    });
    const { errors = [] } = (await response.json()) as { errors?: { field: string }[] };
    return [response.status, ...errors.map(({ field }) => field)];
  };
  for (const value of ['abc', '', 'none', 'unknown', `${one}&districtId=${one}`]) {
    expect(await fieldsOf(`districtId=${value}`), value).toEqual([400, 'districtId']);
  }
  for (const value of ['abc', '', 'unknown', 'NONE', 'none&departmentId=none']) {
    expect(await fieldsOf(`departmentId=${value}`), value).toEqual([400, 'departmentId']);
  }
  expect(read).not.toHaveBeenCalled();
  expect(await fieldsOf(`districtId=${one}&departmentId=none`)).toEqual([200]);
  expect(read.mock.calls[0]?.[0]).toMatchObject({ districtId: one, departmentId: 'none' });
  expect(await fieldsOf(`departmentId=${two}`)).toEqual([200]);
  expect(read.mock.calls[1]?.[0]).toMatchObject({ departmentId: two?.toLowerCase() });
  // A part of the city opens nothing for an executor.
  expect(await ask(`?departmentId=${one}`, staff('EXECUTOR'))).toMatchObject({ status: 403 });
});

test('stage2-city-statistics spec 5.1: health is open, a route without a mark is not', async () => {
  for (const kind of ['live', 'ready']) {
    expect((await fetch(`${url}/health/${kind}`)).status).toBe(200);
  }
  @Controller()
  class Forgotten {
    @Get()
    route(this: void) {
      return null;
    }
  }
  const context = { getHandler: () => Forgotten.prototype.route } as unknown as ExecutionContext;
  expect(() => new AccessGuard(access).canActivate(context)).toThrow('Not allowed');
});
