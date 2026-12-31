import type { StaffRole } from '@msrp/contracts';
import type { HelpSlug } from '@msrp/ui/help';

/** What the portal offers to each role. The server checks every request on its own (ROLE-02). */
export const PORTAL_PATHS = [
  '/',
  '/complaints',
  '/complaints/unrouted',
  '/moderation',
  '/requests',
  '/staff',
  '/statistics',
  '/help',
] as const;
export type PortalPath = (typeof PORTAL_PATHS)[number];

const isApprover = (role: StaffRole) => role === 'PORTAL_ADMIN' || role === 'PLATFORM_ADMIN';

export function canOpen(role: StaffRole, path: PortalPath): boolean {
  if (path === '/' || path === '/complaints' || path === '/help') return true;
  if (path === '/moderation') return role === 'PORTAL_ADMIN';
  const isForViewers = path === '/complaints/unrouted' || path === '/statistics';
  return isForViewers ? role !== 'EXECUTOR' : isApprover(role);
}

export const menuFor = (role: StaffRole): PortalPath[] =>
  PORTAL_PATHS.filter((path) => canOpen(role, path));

const COMPLAINT_HELP = {
  EXECUTOR: 'complaints-executor',
  CONTROLLER: 'complaints-view',
  PORTAL_ADMIN: 'complaints-portal-admin',
  PLATFORM_ADMIN: 'complaints-view',
} as const satisfies Record<StaffRole, HelpSlug>;

const WITHOUT_ARTICLE: readonly PortalPath[] = ['/', '/help'];

/** The article about a section for this role (DOC-04). */
export function helpFor(role: StaffRole, path: PortalPath): HelpSlug | undefined {
  if (WITHOUT_ARTICLE.includes(path) || !canOpen(role, path)) return undefined;
  if (path === '/statistics') return 'statistics';
  return path === '/requests' || path === '/staff' ? 'staff-management' : COMPLAINT_HELP[role];
}

/** Roles that this role can grant (DF-15). */
export function grantableRoles(role: StaffRole): StaffRole[] {
  if (role === 'PLATFORM_ADMIN') return ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', role];
  return role === 'PORTAL_ADMIN' ? ['EXECUTOR', 'CONTROLLER'] : [];
}

const HERE = 'http://portal.invalid';
const CARD = /^\/complaints\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const ARTICLE = /^\/help\/[a-z\d]+(?:-[a-z\d]+)*$/;

/**
 * The page to open after sign-in: a section, a complaint, a help article, or a list or statistics
 * with what was chosen there. Anything else becomes the first page.
 */
export function toPortalPath(value: string | null): string {
  if (!value?.startsWith('/') || !URL.canParse(value, HERE)) return '/';
  const { origin, pathname, search } = new URL(value, HERE);
  if (origin !== HERE) return '/';
  if (CARD.test(pathname) || ARTICLE.test(pathname)) return pathname;
  if (!PORTAL_PATHS.some((path) => path === pathname)) return '/';
  const keepsChoice = pathname.startsWith('/complaints') || pathname === '/statistics';
  return keepsChoice ? pathname + search : pathname;
}
