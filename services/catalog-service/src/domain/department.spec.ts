import { expect, test } from 'vitest';
import { normaliseText, reusedNames, textProblem } from './category-texts.ts';
import { closingRefusal, renameDepartment, unitsOf, type Department } from './department.ts';
import { unitId } from './ids.ts';

const road: Department = {
  ...{ id: 'road', cityId: 'city', code: 'road', enabled: true, version: 3 },
  name: { uk: 'Дорожня служба', en: 'Road service' },
};

test.each([
  ['', 'REQUIRED'],
  ['\u200b\u200b', 'REQUIRED'],
  ['Ї', 'TOO_SHORT'],
  ['Їж', null],
  ['Ї'.repeat(80), null],
  ['Ї'.repeat(81), 'TOO_LONG'],
])('stage1-admin-departments AC-05 D-07: the name %j has the problem %s', (name, problem) => {
  expect(textProblem(normaliseText(name), 'name')).toBe(problem);
});

test('stage1-admin-departments AC-05 D-08: a name that another department has', () => {
  const repair = { name: { uk: 'Ремонтна служба', en: 'Repair service' } };
  const all = [road, repair];
  expect(reusedNames({ uk: '  дорожня   СЛУЖБА ', en: 'Curbs' }, all)).toEqual(['uk']);
  expect(reusedNames({ uk: 'Ремонтна служба', en: 'road SERVICE' }, [road], repair)).toEqual([
    'en',
  ]);
  // The own name stays, though another department has it too.
  expect(reusedNames(repair.name, [road, repair], repair)).toEqual([]);
  expect(reusedNames({ uk: 'Озеленення', en: 'Green spaces' }, all)).toEqual([]);
});

test('stage1-admin-departments AC-06 D-15: a rename raises the version, the same name does not', () => {
  const name = { uk: 'Служба доріг', en: 'Highways service' };
  expect(renameDepartment(road, name)).toEqual({ ...road, name, version: 4 });
  expect(renameDepartment(road, { ...road.name })).toBeNull();
});

test('stage1-admin-departments AC-03 D-10 D-21: one unit in every district, as the synchronisation computes it', () => {
  expect(unitsOf({ code: 'added-1' }, ['west', 'east'])).toEqual([
    { districtId: 'west', unitId: unitId('west', 'added-1') },
    { districtId: 'east', unitId: unitId('east', 'added-1') },
  ]);
});

const NOTHING = { categories: false, routes: false };
test.each([
  [2, { categories: true, routes: true }, 'VERSION_CONFLICT'],
  [3, { categories: true, routes: true }, 'categories'],
  [3, { ...NOTHING, routes: true }, 'routes'],
  [3, NOTHING, null],
  [4, NOTHING, 'VERSION_CONFLICT'],
])('stage1-admin-departments AC-07 D-11: version %i, used by %j: %s', (version, use, refusal) => {
  expect(closingRefusal(road, version, use)).toBe(refusal);
});
