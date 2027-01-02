import { expect, test } from 'vitest';
import type { BoundaryFacts } from './boundary-draft.ts';
import {
  isPublishing,
  publicationRefusalOf,
  publicationStateOf,
  type PublicationTimes,
} from './boundary-publication.ts';
import { fingerprintOf, type OutlinedDistrict } from './outline.ts';

const START = Date.parse('2027-01-10T10:00:00Z');
const after = (ms: number) => new Date(START + ms);
const MINUTE = 60_000;
const times = (over: Partial<PublicationTimes>): PublicationTimes => ({
  ...{ state: 'PUBLISHING', confirmedAt: after(0), leaseUntil: after(90 * MINUTE) },
  ...{ failureCode: null, ...over },
});

test.each([
  ['nobody took it', { state: 'CONFIRMED', leaseUntil: null }, 5 * MINUTE, 'INTERRUPTED'],
  ['its lease was lost', { leaseUntil: after(MINUTE) }, MINUTE, 'INTERRUPTED'],
  ['an hour passed', {}, 60 * MINUTE, 'TIMED_OUT'],
] as const)(
  'stage3-boundary-publish AC-05 AC-06 (the limits only) ADM-11 G-6: it has failed from the moment when %s',
  (_case, over, limit, failureCode) => {
    const publication = times(over);
    expect(publicationStateOf(publication, after(limit - 1))).toEqual({
      ...{ state: publication.state, failureCode: null },
    });
    const found = publicationStateOf(publication, after(limit));
    expect(found).toEqual({ state: 'FAILED', failureCode });
    expect([isPublishing(publication.state), isPublishing(found.state)]).toEqual([true, false]);
  },
);

test('stage3-boundary-publish AC-05 (the limits only) ADM-11: what ended stays as it ended', () => {
  const late = after(1_000 * MINUTE);
  expect(publicationStateOf(times({ state: 'PUBLISHED' }), late).state).toBe('PUBLISHED');
  const failed = { state: 'FAILED', failureCode: 'PREVENTED' } as const;
  expect(publicationStateOf(times(failed), late)).toEqual(failed);
});

const west: OutlinedDistrict = {
  ...{ districtId: 'west', name: { uk: 'Захід', en: 'West' } },
  outline: { type: 'MultiPolygon', coordinates: [] },
};
const base = fingerprintOf([west]);
const facts: BoundaryFacts = {
  ...{ cityId: 'city', releaseId: 'release', districts: [west], version: 4, base },
  ...{ savedBy: 'a', savedAt: new Date(0), draft: [west] },
};
const wanted = { version: 4, base, releaseId: 'release', newProblems: 0 };

test('stage3-boundary-publish AC-03 AC-04 (the order of the checks only) ADM-11 G-2: only exactly what was seen is published', () => {
  expect(publicationRefusalOf(facts, wanted)).toBeNull();
  const wrong = { version: 3, base: 'x', releaseId: 'old', newProblems: 0 };
  const kinds = [
    publicationRefusalOf({ ...facts, releaseId: null, draft: [] }, wrong),
    publicationRefusalOf({ ...facts, draft: [] }, wrong),
    publicationRefusalOf({ ...facts, base: 'other' }, wrong),
    publicationRefusalOf({ ...facts, base: 'other' }, { ...wrong, version: 4 }),
    publicationRefusalOf(facts, { ...wrong, version: 4 }),
    publicationRefusalOf(facts, { ...wanted, releaseId: 'old' }),
  ].map((it) => it?.kind);
  expect(kinds).toEqual([
    ...['no-map', 'no-draft', 'stale', 'out-of-date', 'other-base', 'other-release'],
  ]);
});
