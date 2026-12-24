export interface GoogleProfile {
  readonly emailVerified: boolean;
}
export interface ExistingAccounts {
  /** The resident already linked to this Google subject. */
  readonly linkedId: string | null;
  /** The resident with the same email address. */
  readonly byEmail: { readonly id: string; readonly confirmed: boolean } | null;
}

export type GoogleDecision =
  | { readonly action: 'SIGN_IN'; readonly citizenId: string }
  | { readonly action: 'REFUSE_UNVERIFIED' }
  | { readonly action: 'LINK'; readonly citizenId: string }
  /** The password may belong to someone who does not own the address, so it is removed. */
  | { readonly action: 'TAKE_OVER_UNCONFIRMED'; readonly citizenId: string }
  | { readonly action: 'CREATE' };

/** AUTH-06, DF-12. The order of the rules matters. */
export function decideGoogleSignIn(
  profile: GoogleProfile,
  { linkedId, byEmail }: ExistingAccounts,
): GoogleDecision {
  if (linkedId) return { action: 'SIGN_IN', citizenId: linkedId };
  if (!profile.emailVerified) return { action: 'REFUSE_UNVERIFIED' };
  if (!byEmail) return { action: 'CREATE' };
  return {
    action: byEmail.confirmed ? 'LINK' : 'TAKE_OVER_UNCONFIRMED',
    citizenId: byEmail.id,
  };
}
