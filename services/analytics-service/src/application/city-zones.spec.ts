import { beforeEach, expect, test, vi } from 'vitest';
import { CityZones } from './city-zones.ts';

const KYIV = 'aaaaaaaa-0000-4000-8000-000000000001';
const LONDON = 'bbbbbbbb-0000-4000-8000-000000000001';
const both = () =>
  Promise.resolve(
    new Map([
      [KYIV, 'Europe/Kyiv'],
      [LONDON, 'Europe/London'],
    ]),
  );
let now = 0;
const clock = { now: () => new Date(now) };
const minutes = (count: number) => (now += count * 60_000);
const timeZones = vi.fn(both);
const start = () => new CityZones({ timeZones }, clock);
beforeEach(() => {
  now = Date.parse('2026-03-30T12:00:00Z');
  timeZones.mockReset().mockImplementation(both);
  vi.spyOn(console, 'error').mockReturnValue(undefined);
});

test('stage2-city-statistics AC-05 ANL-03 (zones only): the last known zone, never UTC', async () => {
  const zones = start();
  expect(await zones.zoneOf(KYIV)).toMatchObject({ timeZone: 'Europe/Kyiv' });
  expect(await zones.zoneOf(LONDON)).toMatchObject({ timeZone: 'Europe/London' });

  // (a) The city leaves the list, then geo-service stops answering.
  minutes(6);
  timeZones.mockResolvedValue(new Map([[LONDON, 'Europe/London']]));
  expect(await zones.zoneOf(KYIV)).toMatchObject({ timeZone: 'Europe/Kyiv' });
  minutes(6);
  timeZones.mockRejectedValue(new Error('down'));
  const before = timeZones.mock.calls.length;
  expect(await zones.zoneOf(KYIV)).toMatchObject({ timeZone: 'Europe/Kyiv' });
  expect(await zones.zoneOf(LONDON)).toMatchObject({ timeZone: 'Europe/London' });
  expect(timeZones.mock.calls.length).toBeGreaterThan(before);

  // (b) After a start nothing is known.
  const restarted = start();
  expect(await restarted.zoneOf(KYIV)).toEqual({ timeZone: null, reason: 'NO_ANSWER' });
  timeZones.mockResolvedValue(new Map());
  // stage2-statistics-breakdown spec 5.4: nobody asks for 30 s after a failure.
  now += 30_000;
  expect(await restarted.zoneOf(KYIV)).toEqual({ timeZone: null, reason: 'NOT_LISTED' });
});

test('stage2-city-statistics spec 4.7: geo-service is asked once in five minutes', async () => {
  const zones = start();
  await Promise.all([zones.zoneOf(KYIV), zones.zoneOf(KYIV), zones.zoneOf(LONDON)]);
  minutes(4);
  await zones.zoneOf(KYIV);
  expect(timeZones).toHaveBeenCalledOnce();
  // A new time zone is used after that.
  minutes(1);
  timeZones.mockResolvedValue(new Map([[KYIV, 'Europe/Warsaw']]));
  expect(await zones.zoneOf(KYIV)).toMatchObject({ timeZone: 'Europe/Warsaw' });
  expect(timeZones).toHaveBeenCalledTimes(2);
});

test('stage2-statistics-breakdown AC-06 (c) M-3 (zones only): no new question for 30 s after a failure', async () => {
  const zones = start();
  timeZones.mockRejectedValue(new Error('down'));
  const unknown = { timeZone: null, reason: 'NO_ANSWER' };
  expect(await zones.zoneOf(KYIV)).toEqual(unknown);
  now += 29_999;
  expect(await zones.zoneOf(LONDON)).toEqual(unknown);
  expect(timeZones).toHaveBeenCalledOnce();
  now += 1;
  timeZones.mockImplementation(both);
  expect(await zones.zoneOf(KYIV)).toMatchObject({ timeZone: 'Europe/Kyiv' });
  expect(timeZones).toHaveBeenCalledTimes(2);
});
