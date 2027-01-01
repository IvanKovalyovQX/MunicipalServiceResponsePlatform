import { generateKeyPairSync } from 'node:crypto';
import { SERVICE_TOKEN_HEADER, systemClock } from '@msrp/service-kit';
import type { ExecutionContext } from '@nestjs/common';
import { expect, test } from 'vitest';
import { AccessGuard } from './access.ts';
import { CategoryUseController } from './category-use.controller.ts';
import { EventHistoryController } from './event-history.controller.ts';
import { InternalController } from './internal.controller.ts';
import { OpenComplaintsController } from './open-complaints.controller.ts';

const TOKENS = {
  ...{ gatewayToken: 'gateway', notificationToken: 'notification', categoryToken: 'category' },
  ...{ analyticsToken: 'analytics', mapToken: 'map' },
};
const guard = new AccessGuard({
  ...TOKENS,
  assertionKey: generateKeyPairSync('ed25519').publicKey,
  clock: systemClock,
});
/** The status of a refusal, or 200. */
function call(handler: unknown, token?: string): number {
  const header = (name: string) => (name === SERVICE_TOKEN_HEADER ? token : undefined);
  const context = {
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => ({ header }) }),
  } as unknown as ExecutionContext;
  try {
    return guard.canActivate(context) ? 200 : 403;
  } catch (error) {
    return (error as { status: number }).status;
  }
}
const handlersOf = (controller: { prototype: object }) =>
  Object.entries(Object.getOwnPropertyDescriptors(controller.prototype))
    .filter(([name]) => name !== 'constructor')
    .map(([, { value }]) => value as unknown);

test('stage3-map-publish AC-01 (the guard only) ROLE-02: the open complaints are for geo-service, and its credential opens nothing else', () => {
  const [count] = handlersOf(OpenComplaintsController);
  expect(call(count, 'map')).toBe(200);
  for (const token of [
    undefined,
    '',
    'guess',
    'gateway',
    'notification',
    'category',
    'analytics',
  ]) {
    expect(call(count, token), token).toBe(401);
  }
  for (const [controller, token] of [
    [CategoryUseController, 'category'],
    [EventHistoryController, 'analytics'],
    [InternalController, 'notification'],
  ] as const) {
    const handlers = handlersOf(controller);
    expect(handlers.length).toBeGreaterThan(0);
    for (const handler of handlers) {
      expect(call(handler, token)).toBe(200);
      expect(call(handler, 'map')).toBe(401);
    }
  }
});
