import { expect, test } from 'vitest';
import {
  districtMarks,
  isUpToDate,
  warningsOf,
  type DistrictFigures,
  type DistrictRow,
  type MapReport,
  type ObjectFigures,
  type ReportType,
} from './map-report.ts';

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

test('stage3-map-publish AC-06 (the rule only) ADM-01 D-05: more than 10 percent, and a district that disappears', () => {
  const figures = (type: ReportType, now: number, hidden: number): ObjectFigures => ({
    ...{ type, now, hidden, added: 0, changed: 0, returned: 0, after: now - hidden },
    keptAsEdited: 0,
  });
  const warnings = (objects: ObjectFigures[], districts: DistrictFigures[] = []) =>
    warningsOf({
      ...{ objects, districts, movedObjects: 50, mapPublishedAt: '2027-01-01T00:00:00Z' },
    } as unknown as MapReport);
  const district = (
    objects: ObjectFigures[],
    marks: DistrictFigures['marks'] = [],
  ): DistrictFigures => ({ name, marks, objects });

  for (const type of ['BUILDING', 'STREET_SEGMENT', 'AREA'] as const) {
    const warning = { kind: 'MANY_HIDDEN', type };
    expect(warnings([figures(type, 100, 10)])).toEqual([]);
    expect(warnings([figures(type, 100, 11)])).toEqual([warning]);
    expect(warnings([], [district([figures(type, 100, 10)])])).toEqual([]);
    expect(warnings([], [district([figures(type, 100, 11)])])).toEqual([
      { ...warning, district: name },
    ]);
  }
  expect(warnings([figures('AREA', 0, 0)], [district([figures('AREA', 0, 0)])])).toEqual([]);
  // The city and each district are judged separately.
  expect(warnings([figures('AREA', 50, 1)], [district([figures('AREA', 5, 1)])])).toEqual([
    { kind: 'MANY_HIDDEN', type: 'AREA', district: name },
  ]);
  // All of its objects go, which its own warning says. They still count for the city.
  const gone = district([figures('BUILDING', 20, 20)], ['DISAPPEARING']);
  expect(warnings([figures('BUILDING', 100, 20)], [gone])).toEqual([
    { kind: 'MANY_HIDDEN', type: 'BUILDING' },
    { kind: 'DISTRICT_DISAPPEARS', district: name },
  ]);
  expect(warnings([], [district([], ['NEW', 'RENAMED'])])).toEqual([]);
});

test('stage3-new-city AC-06 (the rule only) ADM-01 D-06: a first map always needs a look', () => {
  const figures: ObjectFigures = {
    ...{ type: 'BUILDING', now: 0, added: 9, changed: 0, hidden: 0, returned: 0, after: 9 },
    keptAsEdited: 0,
  };
  const report = {
    ...{ objects: [figures], districts: [{ name, marks: ['NEW'], objects: [figures] }] },
  } as unknown as MapReport;
  expect(warningsOf(report)).toEqual([{ kind: 'FIRST_MAP' }]);
  expect(warningsOf({ ...report, mapPublishedAt: '2027-01-01T00:00:00Z' })).toEqual([]);
});

test('stage3-district-follow AC-05 (the rules only) ADM-04 G-1: a district that follows again has a warning by its present name, and is never up to date', () => {
  const quiet: ObjectFigures = {
    ...{ type: 'BUILDING', now: 5, added: 0, changed: 0, hidden: 0, returned: 0, after: 5 },
    keptAsEdited: 0,
  };
  const follows = { name, marks: [], follows: true as const, objects: [quiet] };
  expect(isUpToDate([quiet], [{ marks: [] }])).toBe(true);
  expect(isUpToDate([quiet], [follows])).toBe(false);
  const warnings = (district: DistrictFigures) =>
    warningsOf({
      ...{ objects: [quiet], districts: [district], mapPublishedAt: '2027-01-01T00:00:00Z' },
    } as unknown as MapReport);
  expect(warnings(follows)).toEqual([{ kind: 'FOLLOWS_OSM', district: name }]);
  const oldName = { uk: 'Захід', en: 'West' };
  expect(warnings({ ...follows, oldName, marks: ['RENAMED'] })).toEqual([
    { kind: 'FOLLOWS_OSM', district: oldName },
  ]);
  expect(warnings({ ...follows, marks: ['DISAPPEARING'] })).toEqual([
    ...[
      { kind: 'FOLLOWS_OSM', district: name },
      { kind: 'DISTRICT_DISAPPEARS', district: name },
    ],
  ]);
});
