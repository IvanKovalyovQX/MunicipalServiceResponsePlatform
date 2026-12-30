import { expect, test } from 'vitest';
import { createI18n } from './index.ts';

const uk = createI18n('uk');
const en = createI18n('en');

test.each([
  ...[[1, '1 день'] as const, [2, '2 дні'] as const, [3, '3 дні'] as const, [4, '4 дні'] as const],
  ...[[5, '5 днів'] as const, [11, '11 днів'] as const, [12, '12 днів'] as const],
  ...[[14, '14 днів'] as const, [20, '20 днів'] as const, [21, '21 день'] as const],
  ...[[22, '22 дні'] as const, [25, '25 днів'] as const, [101, '101 день'] as const],
  [111, '111 днів'] as const,
])('stage1-look-lists AC-06 NFR-01: %d days late in Ukrainian', (count, days) => {
  expect(uk.t('list.overdue', { count })).toBe(`Прострочено на ${days}`);
});

test('stage1-look-lists AC-06 NFR-01: days late in English, and less than a day in both', () => {
  expect(en.t('list.overdue', { count: 1 })).toBe('Overdue by 1 day');
  expect(en.t('list.overdue', { count: 2 })).toBe('Overdue by 2 days');
  expect(en.t('list.overdue', { count: 21 })).toBe('Overdue by 21 days');
  expect(en.t('list.overdueToday')).toBe('Overdue by less than a day');
  expect(uk.t('list.overdueToday')).toBe('Прострочено менше ніж на день');
});
