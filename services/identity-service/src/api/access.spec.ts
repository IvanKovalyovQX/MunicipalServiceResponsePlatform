import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import { SERVICE_TOKEN_HEADER, systemClock } from '@msrp/service-kit';
import type { ExecutionContext } from '@nestjs/common';
import { expect, test } from 'vitest';
import { AccessGuard } from './access.ts';
import { InternalController } from './internal.controller.ts';

const { publicKey: assertionKey } = generateKeyPairSync('ed25519');
const guard = new AccessGuard({
  ...{ gatewayToken: 'g-token', notificationToken: 'n-token', complaintToken: 'c-token' },
  ...{ assertionKey, clock: systemClock },
});

type Route = 'controllers' | 'controllerContact' | 'names' | 'introspect';
function isAdmitted(route: Route, token: string | undefined): boolean {
  const context = {
    getHandler: (): unknown => Reflect.get(InternalController.prototype, route),
    switchToHttp: () => ({
      getRequest: () => ({
        header: (name: string) => (name === SERVICE_TOKEN_HEADER ? token : undefined),
      }),
    }),
  } as unknown as ExecutionContext;
  try {
    return guard.canActivate(context);
  } catch (error) {
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    return false;
  }
}

test('stage2-threshold-email AC-07 (guard only) D-01: only notification-service reads who the controllers are', () => {
  for (const route of ['controllers', 'controllerContact'] as const) {
    expect(isAdmitted(route, 'n-token'), route).toBe(true);
    for (const token of [undefined, '', 'guess', 'g-token', 'c-token']) {
      expect(isAdmitted(route, token), `${route} ${token}`).toBe(false);
    }
  }
  // The others are real credentials, each with a route of its own.
  expect(isAdmitted('introspect', 'g-token')).toBe(true);
  expect(isAdmitted('names', 'c-token')).toBe(true);
});
