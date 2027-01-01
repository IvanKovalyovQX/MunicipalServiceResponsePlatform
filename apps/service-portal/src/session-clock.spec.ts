import { expect, test } from 'vitest';
import { usesSession } from './api.ts';
import { nextCheck, phaseAt, SessionClock } from './session-clock.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const session = { idleSeconds: 1800, endsInSeconds: 43_200, warningSeconds: 300 };

function started(at = 0, more: Partial<typeof session> = {}) {
  const clock = new SessionClock();
  clock.start({ ...session, ...more }, at);
  const phase = (now: number) => {
    const times = clock.read();
    if (!times) throw new Error('Not started');
    return phaseAt(times, now);
  };
  return { clock, phase };
}

test.each([
  [25 * MIN - 1, { kind: 'active', warnsAt: 25 * MIN }],
  [25 * MIN, { kind: 'idle', endsAt: 30 * MIN }],
  [30 * MIN, { kind: 'idle', endsAt: 30 * MIN }],
  // One second later the server has certainly ended it.
  [30 * MIN + 1000, { kind: 'ended' }],
])('AC-88 DF-33: after %i ms without a request', (now, expected) => {
  expect(started().phase(now)).toEqual(expected);
});

test('AC-88 DF-33: every extension gives another 30 minutes', () => {
  const { clock, phase } = started();
  for (const at of [26 * MIN, 52 * MIN]) {
    clock.active(at);
    expect(phase(at).kind).toBe('active');
    expect(phase(at + 25 * MIN)).toEqual({ kind: 'idle', endsAt: at + 30 * MIN });
  }
  // A late message about earlier work does not shorten the session.
  clock.active(30 * MIN);
  expect(phase(60 * MIN).kind).toBe('active');
});

test('AC-89 DF-33: the 12-hour limit warns once and cannot be moved', () => {
  const { clock, phase } = started();
  clock.active(11 * HOUR + 50 * MIN);
  expect(phase(11 * HOUR + 55 * MIN - 1).kind).toBe('active');
  expect(phase(11 * HOUR + 55 * MIN)).toEqual({ kind: 'final', endsAt: 12 * HOUR });
  clock.dismiss();
  // Working on, also with a new answer about the session, does not show the warning again.
  clock.active(11 * HOUR + 56 * MIN);
  clock.start({ ...session, endsInSeconds: 180 }, 11 * HOUR + 57 * MIN);
  expect(clock.read()?.dismissed).toBe(true);
  expect(phase(12 * HOUR + 1000).kind).toBe('ended');
  // The next session warns again.
  clock.start(session, 13 * HOUR);
  expect(clock.read()?.dismissed).toBe(false);
});

test.each([
  ['long before the warning', HOUR, { askServer: false, waitMs: 30_000 }],
  ['just before the warning', HOUR + 25 * MIN - 10, { askServer: false, waitMs: 11 }],
  ['during the warning', HOUR + 26 * MIN, { askServer: false, waitMs: 1000 }],
  ['after the end', HOUR + 31 * MIN, { askServer: true, waitMs: 30_000 }],
  ['clock corrected by seconds', HOUR - 5000, { askServer: false, waitMs: 30_000 }],
  // Asked again until the server answers.
  ['clock set back', 0, { askServer: true, waitMs: 30_000 }],
])('AC-88 DF-33: the open page looks again: %s', (_name, now, expected) => {
  const times = started(HOUR).clock.read();
  if (!times) throw new Error('Not started');
  expect(nextCheck(times, now)).toEqual(expected);
});

test('DF-33: the warning time comes from the server', () => {
  const { phase } = started(0, { warningSeconds: 120 });
  expect(phase(28 * MIN - 1).kind).toBe('active');
  expect(phase(28 * MIN).kind).toBe('idle');
});

test('DF-33: only requests that need the session count as activity', () => {
  expect(usesSession('GET', '/staff/me')).toBe(true);
  expect(usesSession('GET', '/staff/access-requests?status=PENDING')).toBe(true);
  expect(usesSession('POST', '/staff/access-requests/1/decision')).toBe(true);
  expect(usesSession('POST', '/staff/access-requests')).toBe(false);
  expect(usesSession('POST', '/staff/auth/login')).toBe(false);
  expect(usesSession('GET', '/cities')).toBe(false);
  // stage3-disabled-city AC-02 (the rule only): the cities of a platform admin.
  expect(usesSession('GET', '/admin/cities')).toBe(true);
});
