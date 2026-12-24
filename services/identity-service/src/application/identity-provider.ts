/** What must be remembered in the browser between the two halves of an external sign-in. */
export interface PendingSignIn {
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
}

export interface ExternalProfile {
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

/** An external way to sign in. Google now; Diia will be another implementation (AUTH-04). */
export interface IdentityProvider {
  readonly name: string;
  start(): Promise<{ url: string; pending: PendingSignIn }>;
  /** Rejects when the user cancelled or the response does not belong to `pending`. */
  finish(query: string, pending: PendingSignIn): Promise<ExternalProfile>;
}
