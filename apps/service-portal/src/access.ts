import type { StaffRole } from '@msrp/contracts';

/** What the portal offers to each role. The server checks every request on its own (ROLE-02). */
export const PORTAL_PATHS = [
  '/',
  '/complaints',
  '/complaints/unrouted',
  '/moderation',
  '/requests',
  '/staff',
] as const;
export type PortalPath = (typeof PORTAL_PATHS)[number];

const isApprover = (role: StaffRole) => role === 'PORTAL_ADMIN' || role === 'PLATFORM_ADMIN';

export function canOpen(role: StaffRole, path: PortalPath): boolean {
  if (path === '/' || path === '/complaints') return true;
  if (path === '/moderation') return role === 'PORTAL_ADMIN';
  return path === '/complaints/unrouted' ? role !== 'EXECUTOR' : isApprover(role);
}

export const menuFor = (role: StaffRole): PortalPath[] =>
  PORTAL_PATHS.filter((path) => canOpen(role, path));

/** Roles that this role can grant (DF-15). */
export function grantableRoles(role: StaffRole): StaffRole[] {
  if (role === 'PLATFORM_ADMIN') return ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', role];
  return role === 'PORTAL_ADMIN' ? ['EXECUTOR', 'CONTROLLER'] : [];
}

const HERE = 'http://portal.invalid';
const CARD = /^\/complaints\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

/**
 * The page to open after sign-in: a section, or a complaint, or a list with its filters. Anything
 * else becomes the first page.
 */
export function toPortalPath(value: string | null): string {
  if (!value?.startsWith('/') || !URL.canParse(value, HERE)) return '/';
  const { origin, pathname, search } = new URL(value, HERE);
  if (origin !== HERE) return '/';
  if (CARD.test(pathname)) return pathname;
  if (!PORTAL_PATHS.some((path) => path === pathname)) return '/';
  return pathname.startsWith('/complaints') ? pathname + search : pathname;
}
