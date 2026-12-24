import type { StaffRole } from '@msrp/contracts';

/** What the portal offers to each role. The server checks every request on its own (ROLE-02). */
export const PORTAL_PATHS = ['/', '/requests', '/staff'] as const;
export type PortalPath = (typeof PORTAL_PATHS)[number];

const isApprover = (role: StaffRole) => role === 'PORTAL_ADMIN' || role === 'PLATFORM_ADMIN';

export const canOpen = (role: StaffRole, path: PortalPath): boolean =>
  path === '/' || isApprover(role);

export const menuFor = (role: StaffRole): PortalPath[] =>
  PORTAL_PATHS.filter((path) => canOpen(role, path));

/** Roles that this role can grant (DF-15). */
export function grantableRoles(role: StaffRole): StaffRole[] {
  if (role === 'PLATFORM_ADMIN') return ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', role];
  return role === 'PORTAL_ADMIN' ? ['EXECUTOR', 'CONTROLLER'] : [];
}

/** The section to open after sign-in. Anything but a section of the portal becomes the first page. */
export const toPortalPath = (value: string | null): PortalPath =>
  PORTAL_PATHS.find((path) => path === value) ?? '/';
