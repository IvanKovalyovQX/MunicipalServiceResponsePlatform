import { expect, test } from 'vitest';
import { dayAt, periodsAt } from './periods.ts';

const KYIV = 'Europe/Kyiv';
const NOW = new Date('2026-03-30T12:00:00Z');

/** `start end`, `start end` of the period and of the one before, as the criterion writes them. */
function borders(id: string | undefined, now = NOW, timeZone = KYIV) {
  const periods = periodsAt(id, now, timeZone);
  if (!periods) return null;
  const text = ({ start, end }: { start: Date; end: Date }) =>
    [start, end].map((it) => it.toISOString().slice(0, 16)).join(' ');
  return [text(periods.current), text(periods.previous)];
}

test.each([
  ['2026-01', '2025-12-31T22:00 2026-01-31T22:00', '2025-11-30T22:00 2025-12-31T22:00'],
  ['2026-02', '2026-01-31T22:00 2026-02-28T22:00', '2025-12-31T22:00 2026-01-31T22:00'],
  ['2024-02', '2024-01-31T22:00 2024-02-29T22:00', '2023-12-31T22:00 2024-01-31T22:00'],
  ['2025-03', '2025-02-28T22:00 2025-03-31T21:00', '2025-01-31T22:00 2025-02-28T22:00'],
  ['2025-10', '2025-09-30T21:00 2025-10-31T22:00', '2025-08-31T21:00 2025-09-30T21:00'],
  ['2025-Q4', '2025-09-30T21:00 2025-12-31T22:00', '2025-06-30T21:00 2025-09-30T21:00'],
  ['2025-Q1', '2024-12-31T22:00 2025-03-31T21:00', '2024-09-30T21:00 2024-12-31T22:00'],
  ['2025', '2024-12-31T22:00 2025-12-31T22:00', '2023-12-31T22:00 2024-12-31T22:00'],
])(
  'stage2-city-statistics AC-02 ANL-02: borders of %s and of the one before',
  (id, now, before) => {
    expect(borders(id)).toEqual([now, before]);
  },
);

test('stage2-city-statistics AC-02 ANL-03: borders are those of the time zone of the city', () => {
  const [january] = borders('2026-01', NOW, 'Europe/London') ?? [];
  expect(january).toBe('2026-01-01T00:00 2026-02-01T00:00');
  // The two ends of the Earth, and a zone where a day begins at 01:00.
  expect(borders('2026-01', NOW, 'Pacific/Kiritimati')?.[0]).toBe(
    '2025-12-31T10:00 2026-01-31T10:00',
  );
  expect(borders('2026-01', NOW, 'Pacific/Pago_Pago')?.[0]).toBe(
    '2026-01-01T11:00 2026-02-01T11:00',
  );
  expect(borders('2018-11', NOW, 'America/Sao_Paulo')?.[0]).toBe(
    '2018-11-01T03:00 2018-12-01T02:00',
  );
});

test.each([
  ['2026-03', NOW, '2026-02-28T22:00 2026-03-30T12:00', '2026-01-31T22:00 2026-02-28T22:00'],
  ['2026-Q1', NOW, '2025-12-31T22:00 2026-03-30T12:00', '2025-09-30T21:00 2025-12-28T22:00'],
  ['2026', NOW, '2025-12-31T22:00 2026-03-30T12:00', '2024-12-31T22:00 2025-03-30T21:00'],
  [
    ...['2026-02', new Date('2026-02-10T12:00:00Z')],
    ...['2026-01-31T22:00 2026-02-10T12:00', '2025-12-31T22:00 2026-01-10T22:00'],
  ] as [string, Date, string, string],
])(
  'stage2-city-statistics AC-02 S2-3: an unfinished %s is compared with as many days',
  (id, now, current, previous) => {
    expect(borders(id, now)).toEqual([current, previous]);
    expect(periodsAt(id, now, KYIV)?.current.isUnfinished).toBe(true);
  },
);

test('stage2-city-statistics AC-02 S2-3: midnight begins a month with one day to compare', () => {
  const midnight = new Date('2026-02-28T22:00:00Z');
  expect(periodsAt(undefined, midnight, KYIV)).toMatchObject({
    today: '2026-03-01',
    current: { id: '2026-03', from: '2026-03-01', to: '2026-03-01', isUnfinished: true },
    previous: { id: '2026-02', from: '2026-02-01', to: '2026-02-01' },
  });
  expect(borders(undefined, midnight)?.[1]).toBe('2026-01-31T22:00 2026-02-01T22:00');
  const before = periodsAt(undefined, new Date(midnight.getTime() - 1), KYIV);
  expect(before?.current).toMatchObject({ id: '2026-02', to: '2026-02-28', isUnfinished: true });
});

test('stage2-city-statistics AC-02 (days only): the present month is the default', () => {
  expect(periodsAt(undefined, NOW, KYIV)).toMatchObject({
    today: '2026-03-30',
    current: { id: '2026-03', from: '2026-03-01', to: '2026-03-30', isUnfinished: true },
    previous: { id: '2026-02', from: '2026-02-01', to: '2026-02-28' },
  });
  expect(periodsAt('2026-01', NOW, KYIV)?.current).toMatchObject({
    ...{ from: '2026-01-01', to: '2026-01-31', isUnfinished: false },
  });
  expect(periodsAt('2000', NOW, KYIV)?.previous).toMatchObject({ id: '1999', to: '1999-12-31' });
});

test('stage2-city-statistics AC-04 D-2 (rule only): a period that has not begun is refused', () => {
  for (const id of ['2026-04', '2026-Q2', '2027']) expect(borders(id), id).toBeNull();
  // It has begun in Kyiv, but not in New York.
  const now = new Date('2026-03-31T21:30:00Z');
  expect(borders('2026-04', now)).not.toBeNull();
  expect(borders('2026-04', now, 'America/New_York')).toBeNull();
  expect(() => periodsAt('2026-13', NOW, KYIV)).toThrow('Not a period');
});

test('stage2-city-statistics AC-02 (firstDay only): the day of a moment is that of the city', () => {
  const moment = new Date('2025-12-31T23:00:00Z');
  expect(dayAt(moment, KYIV)).toBe('2026-01-01');
  expect(dayAt(moment, 'Europe/London')).toBe('2025-12-31');
});
