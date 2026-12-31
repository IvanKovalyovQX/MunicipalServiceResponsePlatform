import type { CityStructure } from '@msrp/contracts/internal';
import { beforeEach, expect, test, vi } from 'vitest';
import { CityStructures } from './city-structure.ts';

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000001';
const structure = (name: string): CityStructure => ({
  ...{ districts: [{ id: name, name: { uk: name, en: name }, active: true }] },
  ...{ departments: [], units: [] },
});
let now = 0;
const seconds = (count: number) => (now += count * 1_000);
const read = vi.fn<(cityId: string) => Promise<CityStructure>>();
const start = () => new CityStructures({ structureOf: read }, { now: () => new Date(now) });
beforeEach(() => {
  now = Date.parse('2026-03-30T12:00:00Z');
  read.mockReset().mockResolvedValue(structure('first'));
  vi.spyOn(console, 'error').mockReturnValue(undefined);
});

test('stage2-statistics-breakdown AC-06 (a) D-5 (names only): the last known names stay', async () => {
  const structures = start();
  expect(await structures.structureOf(A)).toEqual(structure('first'));
  seconds(299);
  await structures.structureOf(A);
  expect(read).toHaveBeenCalledOnce();
  seconds(1);
  read.mockRejectedValue(new Error('down'));
  expect(await structures.structureOf(A)).toEqual(structure('first'));
  expect(read).toHaveBeenCalledTimes(2);
  seconds(86_400);
  expect(await structures.structureOf(A)).toEqual(structure('first'));
  read.mockResolvedValue(structure('second'));
  seconds(30);
  expect(await structures.structureOf(A)).toEqual(structure('second'));
});

test('stage2-statistics-breakdown AC-06 (c) (catalog only): no new question for 30 s after a failure', async () => {
  const structures = start();
  read.mockRejectedValue(new Error('down'));
  expect(await structures.structureOf(A)).toBeNull();
  seconds(29);
  expect(await structures.structureOf(A)).toBeNull();
  expect(await structures.readAgain(A)).toBeNull();
  expect(read).toHaveBeenCalledOnce();
  // Another city may be fine.
  read.mockResolvedValue(structure('other'));
  expect(await structures.structureOf(B)).toEqual(structure('other'));
  seconds(1);
  expect(await structures.structureOf(A)).toEqual(structure('other'));
  expect(read).toHaveBeenCalledTimes(3);
});

test('stage2-statistics-breakdown AC-06 (d) (catalog only): what is not known is read again once a minute', async () => {
  const structures = start();
  await structures.structureOf(A);
  read.mockResolvedValue(structure('second'));
  expect(await structures.readAgain(A)).toEqual(structure('second'));
  // The next answer has it without a question.
  expect(await structures.structureOf(A)).toEqual(structure('second'));
  seconds(59);
  await structures.readAgain(A);
  expect(read).toHaveBeenCalledTimes(2);
  seconds(1);
  await structures.readAgain(A);
  expect(read).toHaveBeenCalledTimes(3);
  // A minute for each city.
  await structures.readAgain(B);
  expect(read).toHaveBeenLastCalledWith(B);
});

test('stage2-statistics-breakdown spec 5.4: requests share a question, but only about one city', async () => {
  const structures = start();
  read.mockImplementation((cityId) => Promise.resolve(structure(cityId)));
  const [one, two, other] = await Promise.all([
    ...[structures.structureOf(A), structures.structureOf(A), structures.structureOf(B)],
  ]);
  expect([one, two, other]).toEqual([structure(A), structure(A), structure(B)]);
  expect(read.mock.calls).toEqual([[A], [B]]);
});

test('stage2-threshold-state AC-03 (one question) D-07: the check asks for a fresh structure too, by the same rules', async () => {
  const structures = start();
  await structures.structureOf(A);
  read.mockResolvedValue(structure('second'));
  seconds(5);
  expect(await structures.newestOf(A)).toEqual(structure('second'));
  expect(read).toHaveBeenCalledTimes(2);
  // The page has it at once.
  expect(await structures.structureOf(A)).toEqual(structure('second'));
  await Promise.all([structures.newestOf(A), structures.newestOf(A), structures.structureOf(A)]);
  expect(read).toHaveBeenCalledTimes(3);

  read.mockRejectedValue(new Error('down'));
  expect(await structures.newestOf(A)).toEqual(structure('second'));
  seconds(29);
  expect(await structures.newestOf(A)).toEqual(structure('second'));
  expect(read).toHaveBeenCalledTimes(4);
  read.mockResolvedValue(structure('third'));
  seconds(1);
  expect(await structures.newestOf(A)).toEqual(structure('third'));
});
