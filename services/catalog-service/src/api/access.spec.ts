import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import { SERVICE_TOKEN_HEADER, systemClock } from '@msrp/service-kit';
import type { ExecutionContext } from '@nestjs/common';
import { expect, test } from 'vitest';
import { CallerGuard } from './access.ts';
import { CatalogController } from './catalog.controller.ts';

const tokens = {
  ...{ gateway: 'g-token', identity: 'i-token', media: 'm-token', complaint: 'c-token' },
  ...{ analytics: 'a-token', notification: 'n-token' },
};
const { publicKey } = generateKeyPairSync('ed25519');
const guard = new CallerGuard({ tokens, assertionKey: publicKey, clock: systemClock });

type Route =
  | ('structure' | 'allUnits' | 'fileLimits' | 'submissionRules' | 'units' | 'categories')
  | 'filters';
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

test('stage2-threshold-email AC-07 (guard only) D-02: the credential of the emails opens the units and nothing else', () => {
  const { notification, identity, complaint, ...others } = tokens;
  for (const token of [notification, identity, complaint]) {
    expect(isAdmitted('allUnits', token), token).toBe(true);
  }
  for (const token of [undefined, 'guess', ...Object.values(others)]) {
    expect(isAdmitted('allUnits', token), String(token)).toBe(false);
  }
  const elsewhere = ['structure', 'fileLimits', 'submissionRules', 'units', 'categories'] as const;
  for (const route of elsewhere) expect(isAdmitted(route, notification), route).toBe(false);
});

test('stage3-disabled-city AC-NFR-01 (guard only): only complaint-service reads the filters of a city', () => {
  const { complaint, ...others } = tokens;
  expect(isAdmitted('filters', complaint)).toBe(true);
  for (const token of [undefined, '', 'guess', ...Object.values(others)]) {
    expect(isAdmitted('filters', token), String(token)).toBe(false);
  }
});
