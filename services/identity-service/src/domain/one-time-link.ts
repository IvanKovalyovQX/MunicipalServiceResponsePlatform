export type LinkKind =
  'email-confirmation' | 'password-reset' | 'staff-access-approved' | 'staff-password-reset';

/** Hours of validity (DF-06). */
export const LINK_HOURS = {
  'email-confirmation': 24,
  'password-reset': 1,
  'staff-access-approved': 72,
  'staff-password-reset': 1,
} as const satisfies Record<LinkKind, number>;

/** For staff who never set a password, a recovery link replaces the approval link. */
export const FIRST_PASSWORD_HOURS = LINK_HOURS['staff-access-approved'];

export const RESIDENT_PASSWORD_LINKS: readonly LinkKind[] = ['password-reset'];
export const STAFF_PASSWORD_LINKS: readonly LinkKind[] = [
  'staff-access-approved',
  'staff-password-reset',
];

export interface LinkState {
  readonly expiresAt: Date | null;
  readonly usedAt: Date | null;
  readonly cancelledAt: Date | null;
}

/** Works once, and not from the exact moment of expiry. */
export function isLinkUsable({ expiresAt, usedAt, cancelledAt }: LinkState, now: Date): boolean {
  return usedAt === null && cancelledAt === null && expiresAt !== null && now < expiresAt;
}
