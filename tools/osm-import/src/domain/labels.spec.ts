import { expect, test } from 'vitest';
import { generatedLabel, numberRepeated, sectionDetails, withNumber } from './labels.ts';

const text = (uk: string, en = uk) => ({ uk, en });
const house = text('вулиця А, 1', 'vulytsia A, 1');
const section = (crossings: string[], near: string | null = 'дім 1', lon = 0, lat = 0) => ({
  crossings: crossings.map((name) => text(name)),
  near: near === null ? null : text(near),
  lon,
  lat,
});
const uk = (...sections: ReturnType<typeof section>[]) =>
  sectionDetails(sections).map((detail) => detail?.uk);

test('AC-17: an object without a name is named by the nearest address', () => {
  expect(generatedLabel('BUILDING', house)).toEqual({
    uk: 'Будівля без адреси (поруч: вулиця А, 1)',
    en: 'Building without an address (near vulytsia A, 1)',
  });
  expect(generatedLabel('STREET_SEGMENT', house).en).toBe('Unnamed street (near vulytsia A, 1)');
  expect(generatedLabel('AREA', null)).toEqual({ uk: 'Територія без назви', en: 'Unnamed area' });
});

test('AC-18: a section is described by the streets at its ends', () => {
  expect(uk(section(['Я', 'Б']), section(['Б']), section([]), section(['В', 'В']))).toEqual([
    'між: Б і Я',
    'перехрестя: Б',
    'поруч: дім 1',
    'перехрестя: В',
  ]);
  expect(sectionDetails([section(['B', 'A'])])[0]?.en).toBe('between A and B');
});

test('AC-18: equal descriptions get an address, and then a number from west to east', () => {
  expect(uk(section(['Б'], 'дім 1'), section(['Б'], 'дім 2'))).toEqual([
    'перехрестя: Б, поруч: дім 1',
    'перехрестя: Б, поруч: дім 2',
  ]);
  expect(uk(section(['Б'], 'дім 1', 2), section(['Б'], 'дім 1', 1))).toEqual([
    'перехрестя: Б, поруч: дім 1, частина 2 з 2',
    'перехрестя: Б, поруч: дім 1, частина 1 з 2',
  ]);
  // Without crossings the address is there already and is not repeated.
  expect(uk(section([], 'дім 1', 1), section([], 'дім 1', 1, 1))).toEqual([
    'поруч: дім 1, частина 1 з 2',
    'поруч: дім 1, частина 2 з 2',
  ]);
  expect(uk(section([], null), section([], null, 1))).toEqual(['частина 1 з 2', 'частина 2 з 2']);
});

test('AC-19: equal titles are numbered from north to south, then from west to east', () => {
  const south = { title: 'А', lon: 0, lat: 1 };
  const north = { title: 'А', lon: 5, lat: 2 };
  const southEast = { title: 'А', lon: 1, lat: 1 };
  const other = { title: 'Б', lon: 0, lat: 0 };
  const numbers = numberRepeated([south, north, southEast, other], ({ title }) => title);
  expect(numbers.get(north)).toEqual({ index: 1, total: 3 });
  expect(numbers.get(south)).toEqual({ index: 2, total: 3 });
  expect(numbers.get(southEast)).toEqual({ index: 3, total: 3 });
  expect(numbers.has(other)).toBe(false);
  expect(withNumber(house, { index: 1, total: 2 })).toEqual({
    uk: 'вулиця А, 1 (1 з 2)',
    en: 'vulytsia A, 1 (1 of 2)',
  });
});
