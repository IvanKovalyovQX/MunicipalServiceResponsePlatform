import { expect, test } from 'vitest';
import {
  formatAverage,
  formatAverageDifference,
  formatCountDifference,
  formatShare,
  formatShareDifference,
  hoursDifference,
  hoursOf,
  inOrder,
  percentDifference,
  percentOf,
  PERIOD_FORMAT,
} from './statistics.ts';

const share = (part: number, whole: number) => ({ part, whole });
const average = (seconds: number, count: number) => ({ seconds, count });

test('stage2-city-statistics AC-08: shares have one decimal and their numbers, half up', () => {
  expect(formatShare(share(1, 3), 'en')).toBe('33.3% (1 of 3)');
  expect(formatShare(share(1, 4), 'uk')).toBe('25,0% (1 з 4)');
  expect(formatShare(share(2, 3), 'en')).toBe('66.7% (2 of 3)');
  // 0.25% and 0.15%: the second is less than itself in binary fractions.
  expect(formatShare(share(1, 400), 'en')).toBe('0.3% (1 of 400)');
  expect(formatShare(share(3, 2_000), 'en')).toBe('0.2% (3 of 2000)');
  expect(formatShare(share(3, 3), 'en')).toBe('100.0% (3 of 3)');
  expect(formatShare(share(0, 3), 'uk')).toBe('0,0% (0 з 3)');
});

test('stage2-city-statistics AC-08: averages are in days and hours, to the nearest hour', () => {
  expect(formatAverage(average(6_652_829, 3), 'en')).toBe('25 d 16 h');
  expect(formatAverage(average(6_652_829, 3), 'uk')).toBe('25 дн 16 год');
  expect(formatAverage(average(1_425_599, 3), 'en')).toBe('5 d 12 h');
  expect(formatAverage(average(4_881_599, 1), 'en')).toBe('56 d 12 h');
  expect(formatAverage(average(4 * 86_400, 1), 'en')).toBe('4 d');
  expect(formatAverage(average(5 * 3_600, 1), 'uk')).toBe('5 год');
  // Half an hour goes up, one second less does not. 23.5 hours are a day.
  expect(formatAverage(average(5_400, 1), 'en')).toBe('2 h');
  expect(formatAverage(average(5_399, 1), 'en')).toBe('1 h');
  expect(formatAverage(average(84_600, 1), 'en')).toBe('1 d');
});

test('stage2-city-statistics AC-08: 3,599 s are less than an hour, 3,600 s are one', () => {
  expect(formatAverage(average(3_599, 1), 'en')).toBe('less than an hour');
  expect(formatAverage(average(3_599, 1), 'uk')).toBe('менше години');
  expect(formatAverage(average(3_600, 1), 'en')).toBe('1 h');
  expect(formatAverage(average(7_199, 2), 'en')).toBe('less than an hour');
  expect(formatAverage(average(0, 1), 'en')).toBe('less than an hour');
});

test('stage2-city-statistics AC-08: differences have a sign and come from the shown values', () => {
  expect(formatCountDifference(3, 1)).toBe('+2');
  expect(formatCountDifference(1, 2)).toBe('\u22121');
  expect(formatCountDifference(3, 3)).toBe('0');
  expect(formatShareDifference(share(1, 3), share(3, 3), 'en')).toBe('\u221266.7 pp');
  expect(formatShareDifference(share(1, 3), share(3, 3), 'uk')).toBe('\u221266,7 в. п.');
  expect(formatShareDifference(share(1, 3), share(1, 4), 'en')).toBe('+8.3 pp');
  expect(formatShareDifference(share(1, 4), share(1, 4), 'en')).toBe('0.0 pp');
  // 33.3 - 16.7. The exact difference would be shown as 16.7.
  expect(formatShareDifference(share(1, 3), share(1, 6), 'en')).toBe('+16.6 pp');
  const [january, december] = [average(6_652_829, 3), average(1_425_599, 3)];
  expect(formatAverageDifference(january, december, 'en')).toBe('+20 d 4 h');
  expect(formatAverageDifference(january, december, 'uk')).toBe('+20 дн 4 год');
  expect(formatAverageDifference(december, january, 'en')).toBe('\u221220 d 4 h');
  // "Less than an hour" counts as 0.
  expect(formatAverageDifference(average(3_599, 1), average(1, 1), 'en')).toBe('0 h');
  expect(formatAverageDifference(average(3_599, 1), average(86_400, 1), 'en')).toBe('\u22121 d');
});

test('stage2-city-statistics AC-08 A-4: without a denominator there is a dash, not 0%', () => {
  const none = share(0, 0);
  expect(formatShare(none, 'en')).toBe('—');
  expect(formatAverage(average(0, 0), 'uk')).toBe('—');
  expect(formatShareDifference(share(0, 1), none, 'en')).toBe('—');
  expect(formatShareDifference(none, share(0, 1), 'en')).toBe('—');
  expect(formatAverageDifference(average(9, 1), average(0, 0), 'en')).toBe('—');
});

test('stage2-city-statistics AC-04 (format only): a period is a month, a quarter or a year', () => {
  for (const period of ['2026-03', '2026-12', '2026-Q1', '2026-Q4', '2000', '2099-01']) {
    expect(period).toMatch(PERIOD_FORMAT);
  }
  const wrong = ['2026-13', '2026-00', '2026-Q5', '2026-Q0', '26-03', '1999', '2100', '2026-3', ''];
  for (const period of [...wrong, '2026-03 ', '2026-03\n', 'x2026']) {
    expect(period).not.toMatch(PERIOD_FORMAT);
  }
});

test('stage2-statistics-breakdown AC-05 (order only): by name, active first, then unknown and none', () => {
  const figures = { submitted: 0, closed: 0, rejected: 0, onTime: 0, reopened: 0 };
  const part = (id: string, uk: string | null, en = '', isActive = true) => ({
    ...{ id, name: uk === null ? null : { uk, en }, isActive: uk === null ? null : isActive },
    ...{ current: { ...figures, resolutionSeconds: 0 }, overdueNow: { active: 0, overdue: 0 } },
  });
  const parts = [
    ...[part('none', null), part('unknown', null), part('3', 'Яри', 'Alley')],
    ...[part('1', 'Сніг', 'Snow', false), part('9', 'Сніг', 'Snow')],
    ...[part('5', 'Їжаки', 'Hedgehogs', false), part('4', 'Їжаки', 'Hedgehogs', false)],
  ];
  const ids = (locale: 'uk' | 'en') => inOrder(parts, locale).map(({ id }) => id);
  expect(ids('en')).toEqual(['3', '4', '5', '9', '1', 'unknown', 'none']);
  // In Ukrainian Ї comes before С, unlike in the order of code points.
  expect(ids('uk')).toEqual(['4', '5', '9', '1', '3', 'unknown', 'none']);
  expect(inOrder(parts.toReversed(), 'en').map(({ id }) => id)).toEqual(ids('en'));
});

test('stage2-report-export AC-03 ANL-06: numbers for a file are the shown values', () => {
  expect([percentOf(share(1, 3)), percentOf(share(1, 400)), percentOf(share(3, 2_000))]).toEqual([
    33.3, 0.3, 0.2,
  ]);
  expect([percentOf(share(0, 3)), percentOf(share(3, 3)), percentOf(share(0, 0))]).toEqual([
    0,
    100,
    null,
  ]);
  const hours = [3_599, 3_600, 5_399, 5_400].map((seconds) => hoursOf({ seconds, count: 1 }));
  expect(hours).toEqual([0, 1, 1, 2]);
  expect(hoursOf({ seconds: 0, count: 0 })).toBeNull();
});

test('stage2-report-export AC-03 ANL-06: differences for a file are those of the shown values', () => {
  expect(percentDifference(share(1, 3), share(1, 6))).toBe(16.6);
  expect(percentDifference(share(1, 3), share(3, 3))).toBe(-66.7);
  expect(percentDifference(share(1, 4), share(1, 4))).toBe(0);
  expect(percentDifference(share(0, 0), share(1, 4))).toBeNull();
  expect(percentDifference(share(1, 4), share(0, 0))).toBeNull();
  const average = (seconds: number, count: number) => ({ seconds, count });
  expect(hoursDifference(average(6_652_829, 3), average(1_425_599, 3))).toBe(484);
  expect(hoursDifference(average(3_600, 1), average(0, 0))).toBeNull();
});
