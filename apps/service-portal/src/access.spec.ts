import { expect, test } from 'vitest';
import { canOpen, grantableRoles, helpFor, menuFor, PORTAL_PATHS, toPortalPath } from './access.ts';

const CARD = '00000000-0000-4000-8000-00000000000a';
const LISTS = ['/complaints', '/complaints/unrouted'] as const;
test.each([
  ['EXECUTOR', ['/', '/complaints', '/help']],
  ['CONTROLLER', ['/', ...LISTS, '/statistics', '/help']],
  ['PORTAL_ADMIN', ['/', ...LISTS, '/moderation', '/requests', '/staff', '/statistics', '/help']],
  ['PLATFORM_ADMIN', ['/', ...LISTS, '/requests', '/staff', '/statistics', '/help']],
] as const)(
  'stage1-sign-in AC-63, stage1-queue AC-48, stage1-moderation AC-43, stage1-help-portal AC-01, stage2-city-statistics AC-09 (menu only) ROLE-01: %s sees and opens only its sections',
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

const VIEW = 'complaints-view';
const MANAGE = 'complaints-portal-admin';
test.each([
  ['EXECUTOR', ['complaints-executor', undefined, undefined, undefined, undefined]],
  ['CONTROLLER', [VIEW, VIEW, undefined, undefined, undefined]],
  ['PORTAL_ADMIN', [MANAGE, MANAGE, MANAGE, 'staff-management', 'staff-management']],
  ['PLATFORM_ADMIN', [VIEW, VIEW, undefined, 'staff-management', 'staff-management']],
] as const)(
  'stage1-help-portal AC-07, stage2-help-statistics AC-03 DOC-04: the article that each section opens for %s',
  (role, articles) => {
    const sections = [...LISTS, '/moderation', '/requests', '/staff'] as const;
    expect(sections.map((path) => helpFor(role, path))).toEqual(articles);
    expect(helpFor(role, '/')).toBeUndefined();
    expect(helpFor(role, '/help')).toBeUndefined();
    // stage2-help-statistics AC-03
    expect(helpFor(role, '/statistics')).toBe(role === 'EXECUTOR' ? undefined : 'statistics');
  },
);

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

test.each([
  ['/statistics', '/statistics'],
  ['/statistics?period=2026-Q1', '/statistics?period=2026-Q1'],
  [`/statistics?period=2026&cityId=${CARD}`, `/statistics?period=2026&cityId=${CARD}`],
  [
    `/statistics?districtId=${CARD}&departmentId=none`,
    `/statistics?districtId=${CARD}&departmentId=none`,
  ],
  ['/statistics/x?period=2026', '/'],
  ['https://evil.example/statistics?period=2026', '/'],
])(
  'stage2-city-statistics AC-09, stage2-statistics-breakdown AC-09 (address only): returns after sign-in from %s to %s',
  (value, path) => {
    expect(toPortalPath(value)).toBe(path);
  },
);

test.each([
  ['/help', '/help'],
  ['/help?q=1', '/help'],
  ['/help/complaints-executor', '/help/complaints-executor'],
  ['/help/complaints-executor?x=1', '/help/complaints-executor'],
  ['/help/staff-access', '/help/staff-access'],
  // Not an article, which the page itself says.
  ['/help/constructor', '/help/constructor'],
  ['/help/', '/'],
  ['/help/A', '/'],
  ['/help/a--b', '/'],
  ['/help/-a', '/'],
  ['/help/a-', '/'],
  ['/help/a/b', '/'],
  ['/help/../2fa', '/'],
  ['/helpx', '/'],
  ['https://evil.example/help', '/'],
])('stage1-help-portal AC-03: returns after sign-in from %s to %s', (value, path) => {
  expect(toPortalPath(value)).toBe(path);
});
