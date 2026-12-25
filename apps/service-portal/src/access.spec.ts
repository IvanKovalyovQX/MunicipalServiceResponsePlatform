import { expect, test } from 'vitest';
import { canOpen, grantableRoles, menuFor, PORTAL_PATHS, toPortalPath } from './access.ts';

const CARD = '00000000-0000-4000-8000-00000000000a';
const LISTS = ['/complaints', '/complaints/unrouted'] as const;
test.each([
  ['EXECUTOR', ['/', '/complaints']],
  ['CONTROLLER', ['/', ...LISTS]],
  ['PORTAL_ADMIN', ['/', ...LISTS, '/moderation', '/requests', '/staff']],
  ['PLATFORM_ADMIN', ['/', ...LISTS, '/requests', '/staff']],
] as const)(
  'stage1-sign-in AC-63, stage1-queue AC-48, stage1-moderation AC-43 ROLE-01: %s sees and opens only its sections',
  (role, paths) => {
    expect(menuFor(role)).toEqual(paths);
    for (const path of PORTAL_PATHS) {
      expect(canOpen(role, path)).toBe((paths as readonly string[]).includes(path));
    }
  },
);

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
  ['/staff?x=1', '/staff'],
  ['/moderation', '/moderation'],
  ['/moderation/x', '/'],
  ['/complaints?status=OPEN&mine=true', '/complaints?status=OPEN&mine=true'],
  ['/complaints/unrouted?from=2026-12-01', '/complaints/unrouted?from=2026-12-01'],
  [`/complaints/${CARD}`, `/complaints/${CARD}`],
  [`/complaints/${CARD}?x=1`, `/complaints/${CARD}`],
  ['/complaints/other', '/'],
  [`/complaints/${CARD}/take`, '/'],
  ['/complaints/../2fa', '/'],
  ['https://evil.example/complaints', '/'],
  [null, '/'],
  ['/2fa', '/'],
  ['//evil.example', '/'],
  ['/\\evil.example', '/'],
  ['https://evil.example', '/'],
])('returns after sign-in from %s to %s', (value, path) => {
  expect(toPortalPath(value)).toBe(path);
});
