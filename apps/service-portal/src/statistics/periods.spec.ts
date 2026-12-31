import { createI18n } from '@msrp/i18n';
import { expect, test } from 'vitest';
import { inCity, periodAt, periodName, periodsOf, readChoice, toQuery } from './periods.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-00000000000a';
const calendar = { today: '2026-03-30', firstDay: '2024-02-29' };

test('stage2-city-statistics AC-09 D-2 (list only): back to the first complaint, newest first', () => {
  const months = periodsOf('month', calendar, '2026-03');
  expect(months).toHaveLength(26);
  expect(months.slice(0, 4)).toEqual(['2026-03', '2026-02', '2026-01', '2025-12']);
  expect(months.at(-1)).toBe('2024-02');
  const quarters = periodsOf('quarter', calendar, '2026-Q1');
  expect(quarters).toEqual([
    ...['2026-Q1', '2025-Q4', '2025-Q3', '2025-Q2', '2025-Q1'],
    ...['2024-Q4', '2024-Q3', '2024-Q2', '2024-Q1'],
  ]);
  expect(periodsOf('year', calendar, '2026')).toEqual(['2026', '2025', '2024']);
});

test('stage2-city-statistics spec 4.8: without complaints the present period, and a chosen one', () => {
  const empty = { today: '2026-01-05', firstDay: null };
  expect(periodsOf('month', empty, '2026-01')).toEqual(['2026-01']);
  expect(periodsOf('month', empty, '2025-06')).toEqual(['2026-01', '2025-06']);
  expect(periodsOf('month', empty, '2025')).toEqual(['2026-01']);
  expect(periodAt('quarter', '2026-12-31')).toBe('2026-Q4');
});

test('stage2-city-statistics AC-09 (names only): periods in both languages', () => {
  const [en, uk] = [createI18n('en').t, createI18n('uk').t];
  expect(periodName(en, '2026-03', 'en')).toBe('March 2026');
  expect(periodName(uk, '2026-03', 'uk').replaceAll('\u00a0', ' ')).toBe('березень 2026 р.');
  expect(periodName(en, '2026-Q1', 'en')).toBe('Q1 2026');
  expect(periodName(uk, '2026-Q1', 'uk')).toBe('1 квартал 2026');
  expect(periodName(uk, '2026', 'uk')).toBe('2026');
});

test('stage2-city-statistics AC-09 (address only): only what can be meant is read', () => {
  const read = (query: string, role: 'CONTROLLER' | 'PLATFORM_ADMIN' = 'PLATFORM_ADMIN') =>
    toQuery(readChoice(new URLSearchParams(query), role));
  expect(read(`cityId=${CITY.toUpperCase()}&period=2026-Q1`)).toBe(`period=2026-Q1&cityId=${CITY}`);
  expect(read('period=2026-13&cityId=abc')).toBe('');
  expect(read(`period=2026&cityId=${CITY}&x=1`, 'CONTROLLER')).toBe('period=2026');
});

const DISTRICT = 'd0000000-0000-4000-8000-000000000001';
const UNIT = 'e0000000-0000-4000-8000-000000000001';
test.each([
  [`departmentId=none&districtId=${DISTRICT}`, `districtId=${DISTRICT}&departmentId=none`],
  [
    `districtId=${DISTRICT.toUpperCase()}&departmentId=${UNIT}`,
    `districtId=${DISTRICT}&departmentId=${UNIT}`,
  ],
  // Each is left out alone.
  [`districtId=none&departmentId=${UNIT}&period=2026`, `period=2026&departmentId=${UNIT}`],
  [`districtId=${DISTRICT}&departmentId=unknown`, `districtId=${DISTRICT}`],
  ['districtId=&departmentId=abc', ''],
])('stage2-statistics-breakdown AC-09 (address only): %s is read as "%s"', (query, kept) => {
  expect(toQuery(readChoice(new URLSearchParams(query), 'CONTROLLER'))).toBe(kept);
});

test('stage2-statistics-breakdown AC-09 A-3 (address only): another city drops both filters', () => {
  const choice = { period: '2026', cityId: 'b', districtId: DISTRICT, departmentId: 'none' };
  expect(inCity(choice, CITY)).toEqual({ period: '2026', cityId: CITY });
});
