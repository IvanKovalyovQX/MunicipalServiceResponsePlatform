import { expect, test } from 'vitest';
import { compareStatistics, type Statistics } from './statistics.ts';

const READ = new Date('2026-12-30T12:00:00Z');
const T = new Date('2026-12-29T10:00:00.123Z');
const states = [
  { id: 'c1', state: 'OPEN' },
  { id: 'c2', state: 'CLOSED' },
];
const closings = [
  { id: 'c2', resolutionNo: 1, closedAt: T },
  { id: 'c2', resolutionNo: 2, closedAt: READ },
];
const agreeing: Statistics = {
  history: { completedAt: READ, lastReadAt: READ },
  complaints: { saved: states, facts: states.toReversed() },
  closings: { saved: closings, facts: closings.toReversed() },
};
const facts = (complaints: typeof states, more = closings): Statistics => ({
  ...agreeing,
  complaints: { saved: states, facts: complaints },
  closings: { saved: closings, facts: more },
});

test('AC-09 (rules): facts in another order agree, and an empty system does too', () => {
  expect(compareStatistics(agreeing)).toEqual({ kind: 'AGREE', complaints: 2 });
  const none = { saved: [], facts: [] };
  expect(compareStatistics({ ...agreeing, complaints: none, closings: none })).toEqual({
    ...{ kind: 'AGREE', complaints: 0 },
  });
});

test.each([
  ['another state', facts([{ id: 'c1', state: 'REJECTED' }, ...states.slice(1)]), 'c1'],
  ['no fact', facts(states.slice(1)), 'c1'],
  [
    'a fact without its submission',
    {
      ...agreeing,
      complaints: { saved: states, facts: [{ id: 'c1', state: null }, ...states.slice(1)] },
    },
    'c1',
  ],
  ['a fact of no complaint', facts([...states, { id: 'c9', state: 'OPEN' }]), 'c9'],
  ['a missing closing', facts(states, closings.slice(1)), 'c2'],
  [
    'another number of a closing',
    facts(states, [{ id: 'c2', resolutionNo: 3, closedAt: T }, ...closings.slice(1)]),
    'c2',
  ],
  [
    'a closing one millisecond later',
    facts(states, [
      { id: 'c2', resolutionNo: 1, closedAt: new Date(T.getTime() + 1) },
      ...closings.slice(1),
    ]),
    'c2',
  ],
  ['a closing of no complaint', facts(states, [...closings, { ...closings[0]!, id: 'c9' }]), 'c9'],
])('AC-09 (rules): %s differs', (_, statistics, id) => {
  expect(compareStatistics(statistics)).toEqual({ kind: 'DIFFER', ids: [id] });
});

test('AC-09 (rules): a closing without its complaint differs, also when both sides have it', () => {
  const lone = [...closings, { id: 'c9', resolutionNo: 1, closedAt: T }];
  expect(compareStatistics({ ...agreeing, closings: { saved: lone, facts: lone } })).toEqual({
    ...{ kind: 'DIFFER', ids: ['c9'] },
  });
});

test('AC-09 (rules): the history decides what a difference means', () => {
  const differing = facts(states.slice(1));
  const read = { completedAt: null, lastReadAt: READ };
  expect(compareStatistics({ ...agreeing, history: null })).toEqual({ kind: 'BUILDING' });
  expect(
    compareStatistics({ ...agreeing, history: { completedAt: null, lastReadAt: null } }),
  ).toEqual({ kind: 'BUILDING' });
  expect(compareStatistics({ ...differing, history: read })).toEqual({
    ...{ kind: 'INCOMPLETE', ids: ['c1'] },
  });
  expect(compareStatistics({ ...agreeing, history: read })).toEqual({
    ...{ kind: 'INCOMPLETE', ids: [] },
  });
});
