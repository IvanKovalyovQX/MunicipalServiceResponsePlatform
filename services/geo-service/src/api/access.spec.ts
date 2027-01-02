import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import type { StaffRole } from '@msrp/contracts';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  type Actor,
} from '@msrp/service-kit';
import type { ExecutionContext } from '@nestjs/common';
import { expect, test } from 'vitest';
import { CallerGuard } from './access.ts';
import { BoundaryDraftController } from './boundary-draft.controller.ts';
import { CitiesController } from './cities.controller.ts';
import { CityAdminController } from './city-admin.controller.ts';
import { DistrictFollowController } from './district-follow.controller.ts';
import { HealthController } from './health.controller.ts';
import { InternalCitiesController } from './internal-cities.controller.ts';
import { ObjectsController } from './objects.controller.ts';

const TOKEN = 'g-token';
const NOW = new Date('2027-01-01T10:00:00Z');
const clock = { now: () => NOW };
const keys = generateKeyPairSync('ed25519');
const stranger = generateKeyPairSync('ed25519');
const callerTokens = {
  ...{ analytics: 'a-token', identity: 'i-token', complaint: 'c-token', catalog: 'k-token' },
};
const guard = new CallerGuard({
  ...{ gatewayToken: TOKEN, callerTokens, assertionKey: keys.publicKey, clock },
});

const session = { accountId: 'staff-1', sessionId: 's', sessionStartedAt: NOW.toISOString() };
const staff = (role: StaffRole): Actor => ({
  ...{ ...session, type: 'STAFF', role, cityId: null, unitIds: [] },
});
const signed = (actor: Actor, { audience = 'geo-service', key = keys.privateKey, at = NOW } = {}) =>
  signAssertion(actor, audience, key, { now: () => at });

/** `passed`, or the status of the refusal. */
function ask(handler: unknown, headers: Record<string, string | undefined> = {}) {
  const request: { header: (name: string) => string | undefined; staffId?: string } = {
    header: (name) => headers[name],
  };
  const context = {
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  try {
    return guard.canActivate(context) ? ['passed', request.staffId] : ['stopped'];
  } catch (error) {
    return [(error as { status: number }).status];
  }
}
const handlersOf = ({ prototype }: { prototype: object }) =>
  Object.getOwnPropertyNames(prototype)
    .filter((name) => name !== 'constructor')
    .map((name) => [name, Reflect.get(prototype, name) as unknown] as const);

test('stage3-cities AC-01 (guard only) ADM-01 O-2: every present read and health check stays open', () => {
  const open = [CitiesController, ObjectsController, HealthController].flatMap(handlersOf);
  expect(open.map(([name]) => name)).toEqual([
    ...['listCities', 'listDistricts'],
    ...['searchObjects', 'getObject', 'listStreetSegments', 'listNearbyObjects'],
    ...['live', 'ready'],
  ]);
  for (const [name, handler] of open) {
    expect(ask(handler), name).toEqual(['passed', undefined]);
    expect(ask(handler, { [SERVICE_TOKEN_HEADER]: 'guess' }), name).toEqual(['passed', undefined]);
  }
  // A route that does not say who may call it.
  for (const token of [TOKEN, ...Object.values(callerTokens)]) {
    expect(ask(() => undefined, { [SERVICE_TOKEN_HEADER]: token })).toEqual([401]);
  }
});

test('stage3-cities AC-01 stage3-boundary-drafts AC-01 stage3-boundary-preview AC-08 stage3-boundary-publish AC-03 stage3-district-follow AC-02 (guard only) ROLE-01 ROLE-02: only a platform admin through the gateway passes', () => {
  const admin = signed(staff('PLATFORM_ADMIN'));
  const routes = [
    ...[CityAdminController, BoundaryDraftController, DistrictFollowController],
  ].flatMap(handlersOf);
  expect(routes.map(([name]) => name)).toEqual([
    ...['cities', 'add', 'change', 'read', 'readChanges', 'readPublication', 'publish', 'save'],
    'change',
  ]);
  for (const [name, handler] of routes) {
    const withToken = (assertion?: string) =>
      ask(handler, { [SERVICE_TOKEN_HEADER]: TOKEN, [ASSERTION_HEADER]: assertion });
    expect(withToken(admin), name).toEqual(['passed', 'staff-1']);

    expect(ask(handler), name).toEqual([401]);
    expect(ask(handler, { [ASSERTION_HEADER]: admin }), name).toEqual([401]);
    const guessed = { [SERVICE_TOKEN_HEADER]: 'guess', [ASSERTION_HEADER]: admin };
    expect(ask(handler, guessed), name).toEqual([401]);
    const resident: Actor = { ...session, type: 'RESIDENT', emailConfirmed: true };
    const useless = [
      ...[undefined, '', 'made.up', signed(resident)],
      signed(staff('PLATFORM_ADMIN'), { audience: 'catalog-service' }),
      signed(staff('PLATFORM_ADMIN'), { key: stranger.privateKey }),
      signed(staff('PLATFORM_ADMIN'), { at: new Date(NOW.getTime() - 60_000) }),
    ];
    for (const assertion of useless) expect(withToken(assertion), name).toEqual([401]);
    for (const role of ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const) {
      expect(withToken(signed(staff(role))), `${name} ${role}`).toEqual([403]);
    }
  }
});

test('stage3-disabled-city AC-NFR-01 (guard only) E-09: three services read every city, and nothing else opens it', () => {
  const { catalog, ...three } = callerTokens;
  const all = handlersOf(InternalCitiesController);
  expect(all.map(([name]) => name)).toEqual(['allCities', 'preparedCities']);
  const routes = all.filter(([name]) => name === 'allCities');
  const admin = signed(staff('PLATFORM_ADMIN'));
  for (const [, handler] of routes) {
    for (const token of Object.values(three)) {
      expect(ask(handler, { [SERVICE_TOKEN_HEADER]: token }), token).toEqual(['passed', undefined]);
    }
    expect(ask(handler)).toEqual([401]);
    for (const token of ['', 'guess', TOKEN, catalog]) {
      const headers = { [SERVICE_TOKEN_HEADER]: token, [ASSERTION_HEADER]: admin };
      expect(ask(handler, headers), token).toEqual([401]);
    }
  }
  for (const [name, handler] of handlersOf(CityAdminController)) {
    for (const token of Object.values(callerTokens)) {
      const headers = { [SERVICE_TOKEN_HEADER]: token, [ASSERTION_HEADER]: admin };
      expect(ask(handler, headers), name).toEqual([401]);
    }
  }
});

test('stage3-new-city-catalog AC-01, stage3-new-city-staff AC-04 (guard only) D-04: two services read the cities that wait to be opened', () => {
  const [, prepared] = handlersOf(InternalCitiesController).find(
    ([name]) => name === 'preparedCities',
  )!;
  const { catalog, identity, ...others } = callerTokens;
  for (const token of [catalog, identity]) {
    expect(ask(prepared, { [SERVICE_TOKEN_HEADER]: token })).toEqual(['passed', undefined]);
  }
  expect(ask(prepared)).toEqual([401]);
  for (const token of ['', 'guess', TOKEN, ...Object.values(others)]) {
    const headers = {
      ...{ [SERVICE_TOKEN_HEADER]: token },
      [ASSERTION_HEADER]: signed(staff('PLATFORM_ADMIN')),
    };
    expect(ask(prepared, headers), token).toEqual([401]);
  }
});
