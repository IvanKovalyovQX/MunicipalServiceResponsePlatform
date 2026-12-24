/** The step between the password and the second factor (DF-21). It is never a session. */
export type ChallengeKind = 'SETUP' | 'SETUP_CONFIRMED' | 'VERIFY';

export const CHALLENGE_MS = 10 * 60_000;
export const MAX_CODE_ATTEMPTS = 5;

export interface ChallengeState {
  readonly kind: ChallengeKind;
  readonly expiresAt: Date;
  readonly consumedAt: Date | null;
}

export function isChallengeOpen(
  challenge: ChallengeState,
  kinds: readonly ChallengeKind[],
  now: Date,
): boolean {
  return (
    kinds.includes(challenge.kind) && challenge.consumedAt === null && now < challenge.expiresAt
  );
}
