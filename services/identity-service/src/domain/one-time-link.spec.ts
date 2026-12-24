import { expect, test } from 'vitest';
import { FIRST_PASSWORD_HOURS, isLinkUsable, LINK_HOURS, type LinkKind } from './one-time-link.ts';

const issued = Date.parse('2026-12-24T10:00:00Z');
const at = (ms: number) => new Date(issued + ms);
const HOUR = 3_600_000;
const fresh = (hours: number) => ({
  expiresAt: at(hours * HOUR),
  usedAt: null,
  cancelledAt: null,
});

test.each<[string, LinkKind, number]>([
  ['AC-04 AUTH-02', 'email-confirmation', 24],
  ['AC-14 AUTH-03', 'password-reset', 1],
  ['AC-41 AC-42 NOT-05', 'staff-access-approved', 72],
  ['AC-53 STF-04', 'staff-password-reset', 1],
])('%s: a link %s works for less than %i h', (_id, kind, hours) => {
  expect(LINK_HOURS[kind]).toBe(hours);
  const link = fresh(LINK_HOURS[kind]);
  expect(isLinkUsable(link, at(hours * HOUR - 60_000))).toBe(true);
  expect(isLinkUsable(link, at(hours * HOUR - 1))).toBe(true);
  expect(isLinkUsable(link, at(hours * HOUR))).toBe(false);
});

test('AC-42 DF-06: staff without a password get 72 hours for a recovery link too', () => {
  expect(FIRST_PASSWORD_HOURS).toBe(72);
});

test('AC-04 AC-14 AC-42 DF-06: a used or replaced link does not work', () => {
  expect(isLinkUsable({ ...fresh(1), usedAt: at(1) }, at(2))).toBe(false);
  expect(isLinkUsable({ ...fresh(1), cancelledAt: at(1) }, at(2))).toBe(false);
  expect(isLinkUsable({ ...fresh(1), expiresAt: null }, at(2))).toBe(false);
});
