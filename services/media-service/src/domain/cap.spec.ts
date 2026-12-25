import { expect, test } from 'vitest';
import { after, PLACES, secondsUntilPlace } from './media.ts';
import { NOW } from './media.fixture.ts';

const HOUR = 3600;
const inSeconds = (seconds: number) => after(NOW, seconds * 1000);
const used = (count: number, seconds = HOUR) =>
  Array.from({ length: count }, () => inSeconds(seconds));

test('AC-11 DF-04: 29 places are free for one more, 30 are not', () => {
  expect(PLACES).toBe(30);
  expect(secondsUntilPlace([], NOW)).toBeNull();
  expect(secondsUntilPlace(used(29), NOW)).toBeNull();
  expect(secondsUntilPlace(used(30), NOW)).toBe(HOUR);
});

test('AC-11: the wait is until the first place becomes free, rounded up', () => {
  expect(secondsUntilPlace([...used(29), inSeconds(899.2)], NOW)).toBe(900);
});

test('AC-11 OI-07: with more than 30, enough of them must go first', () => {
  const times = [...used(29), inSeconds(10), inSeconds(20), inSeconds(30)];
  expect(secondsUntilPlace(times, NOW)).toBe(30);
});

test('AC-11: at least one second, also when the cleanup is overdue', () => {
  expect(secondsUntilPlace([...used(29), inSeconds(-500)], NOW)).toBe(1);
});
