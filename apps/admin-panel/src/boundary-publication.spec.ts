import type { BoundaryChanges, BoundaryDraft, CityBoundaryPublication } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { savedCity } from './boundary-example.ts';
import { askedOf, mayPublish, type PublishFacts } from './boundary-publication.ts';

const nothing = { total: 0, groups: [], items: [] };
const data: BoundaryDraft = {
  ...savedCity(4, {}),
  ...{ state: 'CURRENT', problems: { total: 3, newTotal: 2, items: [] } },
};
const answer: BoundaryChanges = {
  ...{ version: 4, base: data.base, releaseId: 'r', moved: { ...nothing, total: 7 } },
  ...{ outside: nothing, emptiedDistrictIds: [], openComplaints: 3 },
};
const state: CityBoundaryPublication = {
  ...{ cityId: data.cityId, processAnswers: true, reportWaits: false },
};
type Publication = NonNullable<CityBoundaryPublication['publication']>;
const publicationIn = (is: Publication['state']): Publication => ({
  ...{ id: 'p', state: is, confirmedAt: '2027-01-02T10:00:00.000Z', confirmedByMe: false },
  waitingForImport: false,
});
const all: PublishFacts = {
  ...{ data, now: { kind: 'known', answer }, isUnsaved: false, isBusy: false, state },
};
const known = (over: Partial<BoundaryChanges>): PublishFacts['now'] => ({
  ...{ kind: 'known', answer: { ...answer, ...over } },
});
const without = <T extends object>(from: T, key: keyof T): T => {
  const rest = { ...from };
  Reflect.deleteProperty(rest, key);
  return rest;
};

test('stage3-boundary-publish AC-09 (the rule only) ADM-11 D-03 D-06: every condition is needed', () => {
  expect(mayPublish(all)).toEqual({ kind: 'yes' });
  const cases: Record<string, Partial<PublishFacts>> = {
    'the map has changed': { data: { ...data, state: 'OUT_OF_DATE' } },
    'not checked': { data: without(data, 'problems') },
    'another version': { now: known({ version: 3 }) },
    'another base': { now: known({ base: 'c'.repeat(64) }) },
    'complaints are not counted': {
      now: { kind: 'known', answer: without(answer, 'openComplaints') },
    },
    'in no district': { now: known({ outside: { ...nothing, total: 1 } }) },
    'no buildings left': { now: known({ emptiedDistrictIds: ['east'] }) },
    waiting: { now: { kind: 'waiting' } },
    reading: { now: { kind: 'reading' } },
    failed: { now: { kind: 'failed' } },
    unsaved: { isUnsaved: true },
    busy: { isBusy: true },
    'the state is not known': { state: undefined },
    confirmed: { state: { ...state, publication: publicationIn('CONFIRMED') } },
    publishing: { state: { ...state, publication: publicationIn('PUBLISHING') } },
  };
  for (const [name, over] of Object.entries(cases)) {
    expect([name, mayPublish({ ...all, ...over })]).toEqual([name, { kind: 'no' }]);
    // Nor is another reason named, when it is not the only one.
    const silent = { ...(over.state ?? state), processAnswers: false };
    const both = { ...all, ...over, state: 'state' in over && !over.state ? undefined : silent };
    expect([name, mayPublish(both)]).toEqual([name, { kind: 'no' }]);
  }
  for (const ended of ['PUBLISHED', 'FAILED'] as const) {
    const after = { ...state, publication: publicationIn(ended) };
    expect(mayPublish({ ...all, state: after })).toEqual({ kind: 'yes' });
  }
});

test('stage3-boundary-publish AC-09 (the rule only) ADM-11 D-11 G-3: the page says what it waits for', () => {
  const name = { uk: 'Місто', en: 'City' };
  const otherJob = { cityId: 'other', name };
  const silent = { ...state, processAnswers: false };
  expect(mayPublish({ ...all, state: silent })).toEqual({ kind: 'silent' });
  for (const of of [state, silent]) {
    expect(mayPublish({ ...all, state: { ...of, otherJob } })).toEqual({
      ...{ kind: 'otherJob', city: name },
    });
  }
});

test('stage3-boundary-publish AC-09 (the numbers only) ADM-11 G-2: what is confirmed is what was seen', () => {
  const city = {
    ...{ id: data.cityId, name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv' },
    ...{ enabled: true, version: 1 },
  };
  expect(askedOf(city, data, answer, { ...state, reportWaits: true })).toEqual({
    ...{ city, draft: data.draft, moved: 7, openComplaints: 3, reportWaits: true },
    noLongerFollow: [],
    wanted: { version: 4, base: data.base, releaseId: 'r', newProblems: 2 },
  });
  expect(askedOf(city, without(data, 'problems'), answer, state)).toBeUndefined();
  expect(askedOf(city, data, without(answer, 'openComplaints'), state)).toBeUndefined();
});
