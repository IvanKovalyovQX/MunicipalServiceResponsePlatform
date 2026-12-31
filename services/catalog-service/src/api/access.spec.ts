import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import { SERVICE_TOKEN_HEADER, systemClock } from '@msrp/service-kit';
import type { ExecutionContext } from '@nestjs/common';
import { expect, test } from 'vitest';
import { CallerGuard } from './access.ts';
import { CatalogController } from './catalog.controller.ts';

const tokens = {
  ...{ gateway: 'g-token', identity: 'i-token', media: 'm-token', complaint: 'c-token' },
  analytics: 'a-token',
};
const { publicKey } = generateKeyPairSync('ed25519');
const guard = new CallerGuard({ tokens, assertionKey: publicKey, clock: systemClock });

type Route = 'structure' | 'allUnits' | 'fileLimits' | 'submissionRules' | 'units' | 'categories';
function isAdmitted(route: Route, token: string | undefined): boolean {
  const context = {
    getHandler: (): unknown => Reflect.get(CatalogController.prototype, route),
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

test('stage2-statistics-breakdown AC-07 (guard only): one credential opens the structure and nothing else', () => {
  const { analytics, ...others } = tokens;
  expect(isAdmitted('structure', analytics)).toBe(true);
  for (const token of [undefined, '', 'guess', ...Object.values(others)]) {
    expect(isAdmitted('structure', token), String(token)).toBe(false);
  }
  const elsewhere = {
    ...{ allUnits: tokens.complaint, fileLimits: tokens.media, submissionRules: tokens.complaint },
    ...{ units: tokens.gateway, categories: tokens.gateway },
  };
  for (const [route, token] of Object.entries(elsewhere) as [Route, string][]) {
    expect(isAdmitted(route, token), route).toBe(true);
    expect(isAdmitted(route, analytics), route).toBe(false);
  }
});
