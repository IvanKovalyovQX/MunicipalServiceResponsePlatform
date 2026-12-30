import { parseEvent } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import {
  CLOSINGS,
  COMPLAINTS,
  complaintId,
  EVENTS,
  REJECTIONS,
} from '../../test/fixtures/reference-dataset.ts';
import { applyEvent, type ComplaintEvent, type Facts } from './complaint-facts.ts';

function build(events: readonly ComplaintEvent[]): Map<string, Facts> {
  const facts = new Map<string, Facts>();
  for (const event of events) {
    const { complaintId: id } = event.data;
    facts.set(id, applyEvent(facts.get(id), event));
  }
  return facts;
}
const iso = (value: Date | null) => value?.toISOString() ?? null;

/** In the form of the document. */
const complaintsOf = (facts: Map<string, Facts>) =>
  [...facts.values()]
    .map(({ complaint: it }) => ({
      ...{ complaint_id: it.complaintId, city_id: it.cityId, submitted_at: iso(it.submittedAt) },
      ...{ first_unit_id: it.firstUnitId, first_district_id: it.firstDistrictId, state: it.state },
      ...{ unit_id: it.unitId, district_id: it.districtId, state_version: it.stateVersion },
      ...{ is_overdue: it.isOverdue, rejected_at: iso(it.rejectedAt) },
      ...{ rejected_unit_id: it.rejectedUnitId, rejected_district_id: it.rejectedDistrictId },
    }))
    .sort((one, other) => (one.complaint_id < other.complaint_id ? -1 : 1));
const closingsOf = (facts: Map<string, Facts>) =>
  [...facts.values()]
    .flatMap((it) => it.closings)
    .map((it) => ({
      ...{ complaint_id: it.complaintId, resolution_no: it.resolutionNo, unit_id: it.unitId },
      ...{ sla_started_at: iso(it.slaStartedAt), due_at: iso(it.dueAt) },
      ...{
        closed_at: iso(it.closedAt),
        district_id: it.districtId,
        reopened_at: iso(it.reopenedAt),
      },
    }))
    .sort((one, other) =>
      `${one.complaint_id}${one.resolution_no}` < `${other.complaint_id}${other.resolution_no}`
        ? -1
        : 1,
    );
function expectDataset(facts: Map<string, Facts>) {
  expect(complaintsOf(facts)).toEqual(COMPLAINTS);
  expect(closingsOf(facts)).toEqual(CLOSINGS);
}

/** The same each time, so that a failure can be repeated. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, place: random() }))
    .sort((one, other) => one.place - other.place)
    .map(({ item }) => item);
}

test('AC-01 (dataset): it has what the approved document says', () => {
  expect(EVENTS).toHaveLength(88);
  expect(new Set(EVENTS.map(({ eventId }) => eventId)).size).toBe(88);
  expect(new Set(EVENTS.map(({ type }) => type)).size).toBe(8);
  expect([COMPLAINTS.length, CLOSINGS.length, REJECTIONS]).toEqual([27, 16, 5]);
  for (const event of EVENTS) expect(parseEvent(event)).toBe(event);
});

test('AC-01 (rules only) ANL-08: the facts do not depend on the order of the events', () => {
  const reversed = [...EVENTS].reverse();
  expectDataset(build(EVENTS));
  expectDataset(build([...reversed, ...EVENTS]));
  expectDataset(build(EVENTS.flatMap((event) => [event, event])));
  const random = randomFrom(20_261_230);
  for (let round = 0; round < 200; round++) expectDataset(build(shuffled(EVENTS, random)));
});

test('spec 4.1: every order of one complaint gives the same facts', () => {
  // Overdue, transferred, reopened: C04 has all three. Its seven changes have 40,320 orders.
  const events = EVENTS.filter(({ data }) => data.complaintId === complaintId('C04'));
  expect(events).toHaveLength(8);
  const expected = JSON.stringify([complaintsOf(build(events)), closingsOf(build(events))]);
  let orders = 0;
  const visit = (done: ComplaintEvent[], left: ComplaintEvent[]): void => {
    if (left.length === 0) {
      orders++;
      const facts = build(done);
      const found = JSON.stringify([complaintsOf(facts), closingsOf(facts)]);
      if (found !== expected) throw new Error(done.map(({ type }) => type).join(', '));
    }
    left.forEach((event, index) => visit([...done, event], left.toSpliced(index, 1)));
  };
  visit([], events);
  expect(orders).toBe(40_320);
});

test('spec 4.1: the overdue mark outlives a transfer and ends with a reopening or a result', () => {
  const upTo = (code: string, count: number) => {
    const events = EVENTS.filter(({ data }) => data.complaintId === complaintId(code));
    return build(events.slice(0, count)).get(complaintId(code))?.complaint.isOverdue;
  };
  expect([3, 4, 5].map((count) => upTo('C14', count))).toEqual([false, true, true]);
  // Overdue while waiting, taken, closed, reopened.
  expect([1, 2, 3, 4, 5].map((count) => upTo('C20', count))).toEqual([
    ...[false, true, true, false, false],
  ]);
  expect([2, 3].map((count) => upTo('C19', count))).toEqual([true, false]);
});

test('AC-03 (time only) ANL-02: the earlier of two times of a submission counts', () => {
  const [created] = EVENTS;
  if (created?.type !== 'complaint.created.v1') throw new Error('Not the first event');
  const early = { ...created, occurredAt: '2026-01-31T21:59:59.999Z' };
  const late = { ...created, occurredAt: '2026-01-31T22:00:00.004Z' };
  for (const events of [
    [early, late],
    [late, early],
  ]) {
    const [facts] = build(events).values();
    expect(iso(facts?.complaint.submittedAt ?? null)).toBe('2026-01-31T21:59:59.999Z');
  }
});

test('spec 4.1: what only the submission tells stays empty until it arrives', () => {
  const [created, taken] = EVENTS.filter(({ data }) => data.complaintId === complaintId('C01'));
  if (!created || !taken) throw new Error('Not in the dataset');
  const [before] = build([taken]).values();
  expect(before?.complaint).toMatchObject({ firstDistrictId: null, submittedAt: null });
  const [after] = build([taken, created]).values();
  expect(after?.complaint.firstDistrictId).toBe(created.data.districtId);
  expect(after?.complaint.submittedAt).toEqual(new Date(created.occurredAt));
});
