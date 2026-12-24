import { expect, test } from 'vitest';
import { describeUnits } from './staff-units.ts';

const unit = (id: string, active = true) => ({
  id,
  districtId: 'd',
  name: { uk: `Служба ${id}`, en: `Service ${id}` },
  active,
});
const units = [unit('z'), unit('b', false), unit('a')];
const view = (id: string, state: string) => ({
  id,
  state,
  districtId: 'd',
  name: { uk: `Служба ${id}`, en: `Service ${id}` },
});

test('AC-18 D-02: every stored unit is shown with its state, in the order of the catalog', () => {
  expect(describeUnits(['a', 'b', 'z'], { units, isCurrent: true })).toEqual([
    view('z', 'ACTIVE'),
    view('b', 'INACTIVE'),
    view('a', 'ACTIVE'),
  ]);
});

test('AC-25 OI-02: a unit that the catalog does not know is inactive and has no name', () => {
  expect(describeUnits(['y', 'a', 'x'], { units, isCurrent: true })).toEqual([
    view('a', 'ACTIVE'),
    { id: 'x', state: 'INACTIVE' },
    { id: 'y', state: 'INACTIVE' },
  ]);
});

test('AC-26 DF-09: without a current answer an unknown unit is unchecked, not inactive', () => {
  expect(describeUnits(['y', 'a'], { units, isCurrent: false })).toEqual([
    view('a', 'ACTIVE'),
    { id: 'y', state: 'UNCHECKED' },
  ]);
  expect(describeUnits(['a'], { units: [], isCurrent: false })).toEqual([
    { id: 'a', state: 'UNCHECKED' },
  ]);
});
