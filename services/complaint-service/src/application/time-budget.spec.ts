import { expect, test } from 'vitest';
import { TimeBudget } from './time-budget.ts';

test('AC-22 CMP-09: calls get at most 1.5 s, and saving starts within 4 s', () => {
  let now = 1_000;
  const budget = new TimeBudget(() => now);
  expect(budget.callMs()).toBe(1_500);
  now += 4_000;
  expect(budget.callMs()).toBe(800);
  expect(() => budget.assertCanSave()).not.toThrow();
  now += 1;
  expect(() => budget.assertCanSave()).toThrow('temporarily unavailable');
  now += 5_000;
  expect(budget.callMs()).toBe(200);
});
