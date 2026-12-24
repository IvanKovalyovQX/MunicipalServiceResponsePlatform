import type { AccountType } from '@msrp/contracts/internal';
import { expect, test } from 'vitest';
import { isRecentSignIn, isSessionActive, SESSION_MS, staffSessionLeft } from './session-policy.ts';

const start = Date.parse('2026-12-24T10:00:00Z');
const at = (ms: number) => new Date(start + ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const session = (accountType: AccountType, lastSeen = 0) => ({
  accountType,
  lastSeenAt: at(lastSeen),
  expiresAt: at(SESSION_MS[accountType]),
  revokedAt: null,
});

test.each([
  [30 * DAY - MIN, true],
  [30 * DAY - 1, true],
  [30 * DAY, false],
])('AC-10 AUTH-01: a resident session after %i ms is active: %s', (ms, active) => {
  expect(isSessionActive(session('RESIDENT'), at(ms))).toBe(active);
});

test.each([
  [29 * MIN, true],
  [30 * MIN - 1, true],
  [30 * MIN, false],
])('AC-51 STF-04: a staff session idle for %i ms is active: %s', (ms, active) => {
  expect(isSessionActive(session('STAFF'), at(ms))).toBe(active);
});

test.each([
  [12 * HOUR - MIN, true],
  [12 * HOUR, false],
])('AC-52 STF-04: a busy staff session after %i ms is active: %s', (ms, active) => {
  expect(isSessionActive(session('STAFF', ms - MIN), at(ms))).toBe(active);
});

test.each([
  [0, 43_200],
  [11 * HOUR + 55 * MIN, 300],
  [12 * HOUR - 1, 0],
])('AC-88 AC-89 DF-33: %i ms after sign-in, %i s are left', (ms, endsInSeconds) => {
  expect(staffSessionLeft(at(0), at(ms))).toEqual({ idleSeconds: 1800, endsInSeconds });
});

test('ROLE-02: a revoked session is never active', () => {
  expect(isSessionActive({ ...session('RESIDENT'), revokedAt: at(0) }, at(1))).toBe(false);
});

test.each([
  [9 * MIN, true],
  [10 * MIN - 1, true],
  [10 * MIN, false],
  [11 * MIN, false],
])('AC-29 PRV-07: a sign-in %i ms ago is recent: %s', (ms, recent) => {
  expect(isRecentSignIn(at(0), at(ms))).toBe(recent);
});
