import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { testCityElements } from 'geo-service/map-import/domain/test-city';
import { emptyTables, openTestDatabase, runImport } from './kit.ts';

interface Row {
  district: string;
  type: string;
  title: { uk: string; en: string };
  detail: { uk: string; en: string } | null;
  lon: number;
  lat: number;
}
let db: pg.Client;
let rows: Row[];

beforeAll(async () => {
  db = await openTestDatabase();
  await emptyTables(db);
  await runImport(db, testCityElements());
  ({ rows } = await db.query<Row>(`
    SELECT d.name ->> 'uk' AS district, o.type, o.title, o.detail,
      ST_X(ST_Centroid(o.geometry)) AS lon, ST_Y(ST_Centroid(o.geometry)) AS lat
    FROM geo_object o JOIN district d ON d.id = o.district_id
    WHERE o.status = 'ACTIVE' ORDER BY lon, lat`));
});
afterAll(() => db.end());

const WEST = 'Західний район';
const EAST = 'Східний район';
const details = (district: string, title: string) =>
  rows
    .filter((row) => row.district === district && row.title.uk === title)
    .map((row) => row.detail?.uk);

test('the test city keeps 20 buildings, 10 street sections and 3 areas', () => {
  const count = (type: string) => rows.filter((row) => row.type === type).length;
  expect([count('BUILDING'), count('STREET_SEGMENT'), count('AREA')]).toEqual([20, 10, 3]);
});

test('AC-17: objects without an address are named by the nearest one', () => {
  const generated = rows.filter(({ title }) => title.uk.includes(' без '));
  expect(generated.map(({ district, title }) => [district, title.uk, title.en])).toEqual(
    expect.arrayContaining([
      [
        WEST,
        'Будівля без адреси (поруч: вулиця Центральна, 6)',
        'Building without an address (near Tsentralna Street, 6)',
      ],
      [
        EAST,
        'Будівля без адреси (поруч: вулиця Центральна, 46)',
        'Building without an address (near Tsentralna Street, 46)',
      ],
      [
        WEST,
        'Територія без назви (поруч: вулиця Центральна, 7)',
        'Unnamed area (near Tsentralna Street, 7)',
      ],
      [
        WEST,
        'Вулиця без назви (поруч: вулиця Центральна, 8)',
        'Unnamed street (near Tsentralna Street, 8)',
      ],
    ]),
  );
  expect(generated).toHaveLength(4);
});

test('AC-18: sections of a street are told apart by crossings and addresses', () => {
  expect(details(WEST, 'вулиця Центральна')).toEqual([
    'між: вулиця Західна і провулок Тихий',
    'перехрестя: вулиця Західна',
  ]);
  expect(details(EAST, 'вулиця Центральна')).toEqual([
    'перехрестя: вулиця Мар’яна Ґудзя, поруч: вулиця Центральна, 44',
    'перехрестя: вулиця Мар’яна Ґудзя, поруч: вулиця Центральна, 46',
  ]);
  expect(details(EAST, 'вулиця Мар’яна Ґудзя').sort()).toEqual([
    'перехрестя: вулиця Центральна, поруч: вулиця Центральна, 45',
    'перехрестя: вулиця Центральна, поруч: вулиця Центральна, 48',
  ]);
  expect(details(EAST, 'провулок Ясний')).toEqual(['поруч: вулиця Центральна, 47']);
});

test('AC-19: equal addresses are numbered from north to south', () => {
  const twins = rows
    .filter(({ title }) => title.uk.startsWith('вулиця Центральна, 2 '))
    .sort((a, b) => b.lat - a.lat);
  expect(twins.map(({ title }) => title)).toEqual([
    { uk: 'вулиця Центральна, 2 (1 з 2)', en: 'Tsentralna Street, 2 (1 of 2)' },
    { uk: 'вулиця Центральна, 2 (2 з 2)', en: 'Tsentralna Street, 2 (2 of 2)' },
  ]);
});

test.each([
  ['вулиця Центральна, 4', 'Tsentralna Street, 4'],
  ['вулиця Центральна, 7-В', 'Tsentralna Street, 7-V'],
  ['вулиця Західна', 'vulytsia Zakhidna'],
  ['провулок Тихий', 'provulok Tykhyi'],
  ['вулиця Мар’яна Ґудзя', 'vulytsia Mariana Gudzia'],
  ['Тестовий парк', 'Testovyi park'],
  ['Зупинка Центральна', 'Zupynka Tsentralna'],
])('AC-20, NFR-01: %s is %s in English', (uk, en) => {
  expect(rows.find(({ title }) => title.uk === uk)?.title.en).toBe(en);
});
