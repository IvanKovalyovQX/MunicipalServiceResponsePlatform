import type { BoundaryDraft, CityBoundaryPublication } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { cityOf, EAST, savedCity, WEST, westShape } from './boundary-example.ts';
import { askedFollowOf, endedBy, followOf, type FollowFacts } from './boundary-follow.ts';

const TIME = '2027-01-01T08:00:00.000Z';
const city = cityOf();
const edited = { version: 5, canFollow: true, neighbourIds: [] as string[] };
const [west, east] = [
  { ...city.districts[0]!, edited },
  { ...city.districts[1]!, edited: { ...edited, followRequestedAt: TIME } },
];
const state: CityBoundaryPublication = {
  ...{ cityId: city.cityId, processAnswers: true, reportWaits: false },
};
const publicationOf = (name: 'PUBLISHING' | 'CONFIRMED' | 'PUBLISHED' | 'FAILED') => ({
  ...state,
  publication: {
    ...{ id: 'p', state: name, confirmedAt: TIME, confirmedByMe: true, waitingForImport: false },
  },
});
const facts: FollowFacts = {
  ...{ data: city, hasSource: true, unsaved: [], isBusy: false, state },
};
const otherJob = { cityId: 'b', name: { uk: 'Б', en: 'B' } };
const drafted = savedCity(2, { [WEST]: westShape, [EAST]: westShape });

test('stage3-district-follow AC-11 (the rule only) ADM-04 D-02: what each edited district can do', () => {
  expect(followOf(city.districts[0]!, facts)).toBeUndefined();
  expect(followOf(west, facts)).toEqual({ isWaiting: false, action: 'follow' });
  expect(followOf(east, facts)).toEqual({ isWaiting: true, action: 'withdraw' });
  const unlinked = { ...west, edited: { ...edited, canFollow: false } };
  expect(followOf(unlinked, facts)).toEqual({ isWaiting: false, why: 'noOsm' });
  expect(followOf(unlinked, { ...facts, hasSource: false })).toEqual({
    ...{ isWaiting: false, why: 'noSource' },
  });
  // Its link may have gone since it was asked for.
  const stuck = { ...east, edited: { ...east.edited, canFollow: false } };
  expect(followOf(stuck, facts)).toEqual({ isWaiting: true, action: 'withdraw' });
});

test.each<[string, Partial<FollowFacts>, string | undefined, string | undefined]>([
  ['another job', { state: { ...state, otherJob } }, 'job', 'job'],
  ['confirmed borders', { state: publicationOf('CONFIRMED') }, 'job', 'job'],
  ['a publication', { state: publicationOf('PUBLISHING'), isBusy: true }, 'job', 'job'],
  ['a draft', { data: drafted }, 'inDraft', undefined],
  ['an old draft', { data: { ...drafted, state: 'OUT_OF_DATE' } }, 'inDraft', undefined],
  ['unsaved changes', { unsaved: [{ districtId: WEST }] }, 'unsaved', undefined],
])(
  'stage3-district-follow AC-11 (the rule only) ADM-04 D-03: no button during %s, and why',
  (_case, over, why, whyNotBack) => {
    expect(followOf(west, { ...facts, ...over })).toEqual({ isWaiting: false, why });
    expect(followOf(east, { ...facts, ...over })).toEqual(
      whyNotBack ? { isWaiting: true, why: whyNotBack } : { isWaiting: true, action: 'withdraw' },
    );
  },
);

test('stage3-district-follow AC-11 (the rule only) ADM-04: no button and no reason while it is not known or for a moment', () => {
  for (const over of [{ state: undefined }, { isBusy: true }]) {
    expect(followOf(west, { ...facts, ...over })).toEqual({ isWaiting: false });
    expect(followOf(east, { ...facts, ...over })).toEqual({ isWaiting: true });
  }
  for (const over of [
    { state: publicationOf('PUBLISHED') },
    { state: publicationOf('FAILED') },
    { state: { ...state, processAnswers: false } },
    { unsaved: [{ districtId: EAST }] },
  ]) {
    expect(followOf(west, { ...facts, ...over })?.action).toBe('follow');
  }
});

test('stage3-district-follow AC-11 (the facts only) ADM-04 G-1 G-4: what stands in the dialogs', () => {
  const beside = { ...west, edited: { ...edited, neighbourIds: [EAST, 'hidden'], osmGone: {} } };
  const data: BoundaryDraft = { ...city, districts: [beside, east] };
  const zone = { timezone: 'Europe/Kyiv' };
  expect(askedFollowOf(zone, data, beside, { ...state, reportWaits: true })).toEqual({
    ...{ districtId: WEST, name: west.name, follow: true, version: 5, osmGone: {} },
    ...{ neighbours: [east.name], reportWaits: true, timeZone: 'Europe/Kyiv' },
  });
  expect(askedFollowOf(zone, data, east, state)).toMatchObject({
    ...{ districtId: EAST, follow: false, neighbours: [], reportWaits: false },
  });
  expect(askedFollowOf(zone, data, east, undefined)).toBeUndefined();

  expect(endedBy(data)).toEqual([]);
  expect(endedBy({ ...data, draft: drafted.draft })).toEqual([east.name]);
  const onlyWest = savedCity(2, { [WEST]: westShape }).draft;
  expect(endedBy({ ...data, draft: onlyWest })).toEqual([]);
});
