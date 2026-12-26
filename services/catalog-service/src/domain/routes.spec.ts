import { expect, test } from 'vitest';
import { canLeadTo, initialRoutes, moveRoutes, routeChange } from './routes.ts';

const unit = (departmentId: string, districtId: string) => ({
  ...{ id: `${departmentId}-${districtId}`, departmentId, districtId },
});
const units = ['roads', 'repair', 'water'].flatMap((department) =>
  ['west', 'east', 'closed'].map((district) => unit(department, district)),
);
const route = (districtId: string, unitId: string) => ({ districtId, unitId });
const departments = { from: 'roads', to: 'repair' };

test('AC-04 D-14: a new category goes to every unit of its department', () => {
  expect(initialRoutes(units, 'water')).toEqual([
    route('west', 'water-west'),
    route('east', 'water-east'),
    route('closed', 'water-closed'),
  ]);
});

test('AC-06 D-03: every route to the old department moves within the district of its unit', () => {
  const routes = [
    route('west', 'roads-west'),
    // Complaints of the east were sent to the west by hand.
    route('east', 'roads-west'),
    route('closed', 'roads-closed'),
  ];
  expect(moveRoutes(routes, units, departments)).toEqual([
    route('west', 'repair-west'),
    route('east', 'repair-west'),
    route('closed', 'repair-closed'),
  ]);
});

test('AC-06 D-03: other routes stay, and none appears or goes', () => {
  const few = units.filter(({ id }) => id !== 'repair-east');
  const routes = [route('west', 'water-west'), route('east', 'roads-east')];
  expect(moveRoutes(routes, few, departments)).toEqual(routes);
  expect(moveRoutes([], units, departments)).toEqual([]);
});

test('stage1-admin-routes AC-08 D-01 D-07: a route leads only to an open unit of its district', () => {
  const west = { districtId: 'west', isClosed: false };
  expect(canLeadTo(west, 'west')).toBe(true);
  expect(canLeadTo(west, 'east')).toBe(false);
  expect(canLeadTo({ ...west, isClosed: true }, 'west')).toBe(false);
  expect(canLeadTo(null, 'west')).toBe(false);
});

test.each([
  ['a', 'a', 'b', 'SET'],
  [null, null, 'b', 'SET'],
  ['a', 'a', null, 'REMOVE'],
  ['a', 'a', 'a', 'SAME'],
  [null, null, null, 'SAME'],
  ['a', 'b', 'c', 'STALE'],
  ['a', 'b', 'a', 'STALE'],
  ['a', null, 'b', 'STALE'],
  [null, 'a', null, 'STALE'],
])('stage1-admin-routes AC-10 D-10: from %j, seen %j, wanted %j: %s', (now, seen, unitId, step) => {
  expect(routeChange(now, { seenUnitId: seen, unitId })).toBe(step);
});
