import { expect, test } from 'vitest';
import { CHALLENGE_MS, isChallengeOpen, type ChallengeKind } from './challenge.ts';

const start = Date.parse('2026-12-24T10:00:00Z');
const at = (ms: number) => new Date(start + ms);
const open = (kind: ChallengeKind) => ({ kind, expiresAt: at(CHALLENGE_MS), consumedAt: null });

test('AC-50 STF-04: the second step must finish within 10 minutes', () => {
  expect(CHALLENGE_MS).toBe(600_000);
  expect(isChallengeOpen(open('VERIFY'), ['VERIFY'], at(CHALLENGE_MS - 1))).toBe(true);
  expect(isChallengeOpen(open('VERIFY'), ['VERIFY'], at(CHALLENGE_MS))).toBe(false);
});

test('STF-04: a step works once and only for its own purpose', () => {
  expect(isChallengeOpen({ ...open('VERIFY'), consumedAt: at(1) }, ['VERIFY'], at(2))).toBe(false);
  expect(isChallengeOpen(open('VERIFY'), ['SETUP', 'SETUP_CONFIRMED'], at(1))).toBe(false);
  expect(isChallengeOpen(open('SETUP'), ['SETUP_CONFIRMED'], at(1))).toBe(false);
});
