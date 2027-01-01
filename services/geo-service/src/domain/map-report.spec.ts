import { expect, test } from 'vitest';
import { districtMarks, isUpToDate, type DistrictRow, type ObjectFigures } from './map-report.ts';

const name = { uk: 'Східний', en: 'East' };
const live = { name, isActive: true, isEdited: false };
const staged = { name, isSameOutline: true };
const marks = (row: Partial<DistrictRow>) => districtMarks({ live, staged, ...row });

test('stage3-map-prepare AC-04 (marks only) ADM-04: what happens to a district', () => {
  expect(marks({})).toEqual([]);
  expect(marks({ live: null })).toEqual(['NEW']);
  expect(marks({ staged: { ...staged, name: { ...name, en: 'Eastern' } } })).toEqual(['RENAMED']);
  expect(marks({ staged: { ...staged, name: { ...name, uk: 'Новий' } } })).toEqual(['RENAMED']);
  expect(marks({ staged: { ...staged, isSameOutline: false } })).toEqual(['BOUNDARY']);
  expect(marks({ live: { ...live, isActive: false } })).toEqual(['RETURNED']);
  expect(marks({ staged: null })).toEqual(['DISAPPEARING']);
  // It is hidden already, so nothing happens to it.
  expect(marks({ staged: null, live: { ...live, isActive: false } })).toEqual([]);

  const edited = { ...live, isEdited: true };
  expect(marks({ live: edited, staged: null })).toEqual([]);
  expect(marks({ live: edited, staged: { name, isSameOutline: false } })).toEqual([]);
});

test('stage3-map-prepare AC-04 (up to date only) ADM-01: any change of an object or a district counts', () => {
  const none: ObjectFigures = {
    ...{ type: 'BUILDING', now: 5, added: 0, changed: 0, hidden: 0, returned: 0, after: 5 },
    keptAsEdited: 1,
  };
  expect(isUpToDate([none], [{ marks: [] }])).toBe(true);
  for (const figure of ['added', 'changed', 'hidden', 'returned']) {
    expect(isUpToDate([none, { ...none, [figure]: 1 }], [])).toBe(false);
  }
  expect(isUpToDate([none], [{ marks: [] }, { marks: ['BOUNDARY'] }])).toBe(false);
});
