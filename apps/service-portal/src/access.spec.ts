import { expect, test } from 'vitest';
import { canOpen, grantableRoles, menuFor, toPortalPath } from './access.ts';

test.each([
  ['EXECUTOR', ['/']],
  ['CONTROLLER', ['/']],
  ['PORTAL_ADMIN', ['/', '/requests', '/staff']],
  ['PLATFORM_ADMIN', ['/', '/requests', '/staff']],
] as const)('AC-63 ROLE-01: %s sees and opens only its sections', (role, paths) => {
  expect(menuFor(role)).toEqual(paths);
  for (const path of ['/', '/requests', '/staff'] as const) {
    expect(canOpen(role, path)).toBe((paths as readonly string[]).includes(path));
  }
});

test.each([
  ['EXECUTOR', []],
  ['CONTROLLER', []],
  ['PORTAL_ADMIN', ['EXECUTOR', 'CONTROLLER']],
  ['PLATFORM_ADMIN', ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN']],
] as const)('AC-38 STF-03: %s is offered only the roles it can grant', (role, roles) => {
  expect(grantableRoles(role)).toEqual(roles);
});

test.each([
  ['/requests', '/requests'],
  ['/staff', '/staff'],
  [null, '/'],
  ['/2fa', '/'],
  ['//evil.example', '/'],
  ['/\\evil.example', '/'],
  ['https://evil.example', '/'],
])('returns after sign-in from %s to %s', (value, path) => {
  expect(toPortalPath(value)).toBe(path);
});
