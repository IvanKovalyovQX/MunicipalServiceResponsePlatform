import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import { describe, expect, test, vi } from 'vitest';
import { at, cityOf, EAST, savedCity, shape, WEST, westWithMiddle } from './boundary-example.ts';
import { metresBetween } from './boundary-shape.ts';
import {
  begin,
  BoundaryWorks,
  changeOf,
  choose,
  choosePoint,
  draftOf,
  FAR,
  isTooLarge,
  move,
  nearestTo,
  partsOf,
  pointsIn,
  settle,
  sharedWith,
  undo,
  unsavedIn,
  withSent,
  type Work,
} from './boundary-work.ts';

const pick = (work: Work, id: string, position: Position) =>
  choosePoint(choose(work, id), position);
const moved = (work: Work, to: Position, isConfirmed = false) => {
  const result = move(work, to, isConfirmed);
  if (result.kind !== 'moved') throw new Error(`The point was not moved: ${result.kind}`);
  return result.work;
};
const ids = (list: readonly { districtId: string }[]) => list.map(({ districtId }) => districtId);
const outlineOf = (work: Work, id: string) =>
  work.districts.find(({ districtId }) => districtId === id)!.outline;
/** The shared corner in the north, 10 m to the west. */
const cornerMoved = (data = cityOf()) => moved(pick(begin(data), WEST, at(400, 400)), at(390, 400));
const westAfter = shape([0, 0], [400, 0], [390, 400], [0, 400]);
const eastAfter = shape([400, 0], [800, 0], [800, 400], [390, 400]);

describe('choosing', () => {
  test('stage3-boundary-move AC-01 (the parts) ADM-02 D-05: every part of a border with its number of points', () => {
    const work = begin(cityOf());
    expect(partsOf(work, WEST)).toEqual([
      { part: 'all', number: 4 },
      { part: EAST, number: 2 },
      { part: 'own', number: 2 },
    ]);
    expect(pointsIn(work, WEST, EAST)).toEqual([at(400, 0), at(400, 400)]);
    expect(pointsIn(work, WEST, 'own')).toEqual([at(0, 0), at(0, 400)]);
    // A city of one district has nobody to share with.
    const alone = { ...cityOf(), districts: cityOf().districts.slice(0, 1) };
    expect(partsOf(begin(alone), WEST).map(({ part }) => part)).toEqual(['all', 'own']);
  });
  test('stage3-boundary-move AC-01 (the chosen point) ADM-02: a part starts at its first point, and a point of another part widens it', () => {
    const work = choose(begin(cityOf()), WEST, EAST);
    expect(work.choice).toEqual({ districtId: WEST, part: EAST, at: at(400, 0) });
    expect(ids(sharedWith(work, work.choice!))).toEqual([EAST]);
    expect(choosePoint(work, at(400, 400)).choice?.part).toBe(EAST);
    const other = choosePoint(work, at(0, 0));
    expect(other.choice).toEqual({ districtId: WEST, part: 'all', at: at(0, 0) });
    expect(sharedWith(other, other.choice!)).toEqual([]);
    expect(nearestTo(pointsIn(work, WEST, 'all'), at(350, 300))).toEqual(at(400, 400));
    expect(nearestTo([], at(0, 0))).toBeUndefined();
  });
});

describe('moving', () => {
  test('stage3-boundary-move AC-02(a) (the model) ADM-02 D-04 G-1: a shared corner moves in both districts and nothing else changes', () => {
    const work = cornerMoved();
    expect(outlineOf(work, WEST)).toEqual(westAfter);
    expect(outlineOf(work, EAST)).toEqual(eastAfter);
    expect(changeOf(work)).toEqual({
      ...{ version: 1, base: 'b'.repeat(64) },
      districts: [
        { districtId: WEST, outline: westAfter },
        { districtId: EAST, outline: eastAfter },
      ],
    });
    expect(work.choice?.at).toEqual(at(390, 400));
  });
  test('stage3-boundary-move AC-02(b) (the model) ADM-02 G-1: a neighbour gets the point that it had no place for, and only when it moves', () => {
    const opened = begin(cityOf(westWithMiddle));
    expect(unsavedIn(opened)).toEqual([]);
    expect(draftOf(opened)).toEqual([]);
    const chosen = pick(opened, WEST, at(400, 200));
    expect(ids(sharedWith(chosen, chosen.choice!))).toEqual([EAST]);
    // Another point of West alone: East has its new point, and it is not sent for that.
    const alone = moved(pick(opened, WEST, at(0, 0)), at(0, -10));
    expect(ids(changeOf(alone).districts)).toEqual([WEST]);
    const both = changeOf(moved(chosen, at(410, 200))).districts;
    expect(ids(both)).toEqual([WEST, EAST]);
    for (const { outline } of both) {
      expect(outline.coordinates[0]![0]).toContainEqual(at(410, 200));
      expect(outline.coordinates[0]![0]).not.toContainEqual(at(400, 200));
    }
  });
  test('stage3-boundary-move AC-04 (the model) D-14 O-4 O-6 G-9: another point, the same place and a long way move nothing', () => {
    const work = pick(begin(cityOf()), WEST, at(0, 400));
    expect(move(work, at(0, 400))).toEqual({ kind: 'same' });
    // Its own, a shared one, and one of a district that was not chosen.
    for (const taken of [at(0, 0), at(400, 400), at(800, 0)]) {
      expect(move(work, taken)).toEqual({ kind: 'taken' });
      expect(move(work, taken, true)).toEqual({ kind: 'taken' });
    }
    const [x, y] = at(800, 0);
    expect(move(work, [x + 0.000_000_04, y]).kind).toBe('taken');
    expect(move(work, [x + 0.000_000_1, y]).kind).toBe('moved');
    expect(move(work, at(0, 1_399)).kind).toBe('moved');
    // The last place within 1,000 m, and the next one that can be written.
    const [x0, y0] = at(0, 400);
    const limit = y0 + Math.floor((FAR / metresBetween([x0, 0], [x0, 1])) * 1e7) / 1e7;
    expect(move(work, [x0, limit]).kind).toBe('moved');
    expect(move(work, [x0, limit + 1e-7]).kind).toBe('far');
    const far = move(work, at(0, 1_401));
    expect(far).toMatchObject({ kind: 'far', to: at(0, 1_401) });
    expect('metres' in far && far.metres).toBeCloseTo(1_001, 0);
    expect(move(work, at(0, 1_401), true).kind).toBe('moved');
    // Across the border on the other side: the save refuses it, not the page.
    expect(move(work, at(600, -50)).kind).toBe('moved');
  });
});

test('stage3-boundary-move AC-05 (the model) ADM-02 D-09: each step goes back in all its districts, with its point', () => {
  const start = pick(begin(cityOf()), WEST, at(400, 400));
  const first = moved(start, at(390, 400));
  const second = moved(first, at(380, 400));
  const third = moved(pick(second, EAST, at(800, 0)), at(810, 0));
  expect(ids(unsavedIn(third))).toEqual([WEST, EAST]);
  const back = undo(third);
  expect(back.districts).toBe(second.districts);
  expect(back.choice).toMatchObject({ districtId: EAST, at: at(800, 0) });
  expect(undo(back).districts).toBe(first.districts);
  expect(undo(back).choice).toMatchObject({ districtId: WEST, at: at(390, 400) });
  const begun = undo(undo(back));
  expect(unsavedIn(begun)).toEqual([]);
  expect(begun.steps).toEqual([]);
  expect(undo(begun)).toBe(begun);
  // By hand to the same place: nothing is unsaved either, and the steps are still there.
  const byHand = moved(first, at(400, 400));
  expect(unsavedIn(byHand)).toEqual([]);
  expect(byHand.steps).toHaveLength(2);
});

describe('what is saved', () => {
  test('stage3-boundary-move AC-06(a) (what is sent) ADM-11 G-3: a district that a colleague changed is sent too', () => {
    const theirs = shape([400, 0], [800, 0], [820, 400], [400, 400]);
    const work = moved(pick(begin(savedCity(4, { [EAST]: theirs })), WEST, at(0, 0)), at(0, -10));
    expect(ids(unsavedIn(work))).toEqual([WEST]);
    const sent = changeOf(work);
    expect(sent.version).toBe(4);
    expect(sent.districts.find(({ districtId }) => districtId === EAST)?.outline).toEqual(theirs);
    expect(ids(sent.districts)).toEqual([WEST, EAST]);
  });
  test('stage3-boundary-move AC-06(b) (what is sent) ADM-11 G-3: a draft moved back to the published map sends nothing', () => {
    const drafted = shape([0, 0], [400, 0], [400, 400], [0, 410]);
    const work = moved(
      pick(begin(savedCity(4, { [WEST]: drafted })), WEST, at(0, 410)),
      at(0, 400),
    );
    expect(ids(unsavedIn(work))).toEqual([WEST]);
    expect(changeOf(work).districts).toEqual([]);
    expect(work.hasDraft).toBe(true);
  });
  test('stage3-boundary-move AC-06(b) (a shared side) ADM-11 G-3: a saved point of a neighbour that is moved back leaves nothing to send', () => {
    const start = begin(cityOf(westWithMiddle));
    const sent = moved(pick(start, WEST, at(400, 200)), at(390, 200));
    const drafted = Object.fromEntries(
      changeOf(sent).districts.map(({ districtId, outline }) => [districtId, outline]),
    );
    expect(Object.keys(drafted)).toEqual([WEST, EAST]);
    const data = { ...savedCity(2, drafted), districts: cityOf(westWithMiddle).districts };
    const back = moved(pick(begin(data), WEST, at(390, 200)), at(400, 200));
    expect(ids(unsavedIn(back))).toEqual([WEST, EAST]);
    expect(changeOf(back).districts).toEqual([]);
  });
  test('stage3-boundary-move AC-06 (the limits) ADM-03 G-11: 10,000 positions and 262,144 bytes are sent, and one more is not', () => {
    const of = (
      positions: Position[],
    ): {
      version: number;
      base: string;
      districts: { districtId: string; outline: Outline }[];
    } => ({
      ...{ version: 1, base: 'b'.repeat(64) },
      districts: [
        { districtId: WEST, outline: { type: 'MultiPolygon', coordinates: [[positions]] } },
      ],
    });
    const short = (count: number) => Array.from({ length: count }, (): Position => [1, 2]);
    expect(isTooLarge(of(short(10_000)))).toBe(false);
    expect(isTooLarge(of(short(10_001)))).toBe(true);
    const long = (count: number) =>
      Array.from({ length: count }, (): Position => [-130.1234567, -50.1234567]);
    const bytes = (count: number) => JSON.stringify(of(long(count))).length;
    const most = Math.floor((262_144 - bytes(1)) / (bytes(2) - bytes(1))) + 1;
    expect(bytes(most)).toBeLessThanOrEqual(262_144);
    expect(bytes(most + 1)).toBeGreaterThan(262_144);
    expect([isTooLarge(of(long(most))), isTooLarge(of(long(most + 1)))]).toEqual([false, true]);
    const exact = { ...of(long(most)), base: 'b'.repeat(64 + 262_144 - bytes(most)) };
    expect(JSON.stringify(exact)).toHaveLength(262_144);
    expect(isTooLarge(exact)).toBe(false);
    expect(isTooLarge({ ...exact, base: `${exact.base}b` })).toBe(true);
  });
});

describe('beside a new reading', () => {
  const work = cornerMoved();
  const stored = { [WEST]: westAfter, [EAST]: eastAfter };
  const theirs = { [EAST]: shape([400, 0], [800, 0], [820, 400], [400, 400]) };

  test('stage3-boundary-move AC-08 (the model) ADM-11 G-2: changes keep their version and base, whatever is read', () => {
    expect(settle(cityOf(), work)).toEqual({ work });
    for (const data of [
      savedCity(2, theirs, false),
      savedCity(2, theirs),
      { ...cityOf(), version: 3 },
      { ...cityOf(), base: 'c'.repeat(64) },
      { ...savedCity(1, theirs), state: 'OUT_OF_DATE' } satisfies BoundaryDraft,
    ]) {
      const { work: now, conflict } = settle(data, work);
      expect(now).toBe(work);
      expect(conflict).toBeDefined();
    }
  });
  test('stage3-boundary-move AC-08 (who and what) ADM-11 D-07 O-3: each conflict is told apart', () => {
    const savedAt = '2027-01-02T08:00:00.000Z';
    expect(settle(savedCity(2, theirs, false), work).conflict).toEqual({ kind: 'theirs', savedAt });
    expect(settle(savedCity(2, theirs), work).conflict).toEqual({ kind: 'mine', savedAt });
    expect(settle({ ...cityOf(), version: 3 }, work).conflict).toEqual({ kind: 'discarded' });
    const changed = { ...savedCity(2, theirs), base: 'c'.repeat(64) };
    expect(settle(changed, work).conflict).toEqual({ kind: 'map-changed' });
  });
  test('stage3-boundary-move AC-08(b) (the model) ADM-11 D-07 G-6: a lost answer is known by what was sent, not by who saved', () => {
    const sent = withSent(work);
    const found = settle(savedCity(2, stored), sent);
    expect(found).toMatchObject({ wasStored: true, work: { version: 2, steps: [] } });
    expect(unsavedIn(found.work)).toEqual([]);
    // Never sent: the same outlines are somebody's own work.
    expect(settle(savedCity(2, stored), work).conflict?.kind).toBe('mine');
    expect(settle(savedCity(2, theirs), sent).conflict?.kind).toBe('mine');
    // Later steps stay, on the new version, and go back only as far as what was stored.
    const later = moved(pick(sent, EAST, at(800, 0)), at(810, 0));
    const after = settle(savedCity(2, stored), later).work;
    expect([after.version, after.steps.length, ids(unsavedIn(after))]).toEqual([2, 1, [EAST]]);
    expect(unsavedIn(undo(after))).toEqual([]);
    // Taken back after it was sent: that is a change of what is stored.
    const back = settle(savedCity(2, stored), undo(sent)).work;
    expect([back.version, ids(unsavedIn(back)), back.steps]).toEqual([2, [WEST, EAST], []]);
  });
  test('stage3-boundary-move AC-08(b) (a point beside a side) ADM-11 G-1 G-6: a lost answer is known although a neighbour was not sent', () => {
    // A side that is not level, and the point of West 2 cm from it.
    const east = shape([400, 0], [800, 0], [800, 400], [437, 400]);
    const west = shape([0, 0], [400, 0], [418.48, 200], [437, 400], [0, 400]);
    const opened = begin(cityOf(west, east));
    expect(opened.added.get(EAST)?.size).toBe(1);
    const sent = withSent(moved(pick(opened, WEST, at(0, 400)), at(0, 410)));
    const drafted = changeOf(sent).districts;
    expect(ids(drafted)).toEqual([WEST]);
    const data = {
      ...savedCity(2, { [WEST]: drafted[0]!.outline }),
      districts: cityOf(west, east).districts,
    };
    const { wasStored, conflict } = settle(data, sent);
    expect([wasStored, conflict]).toEqual([true, undefined]);
  });
  test('stage3-boundary-move AC-08(c) (the model) O-3: after the changes are dropped there is nothing left to settle', () => {
    for (const state of ['CURRENT', 'OUT_OF_DATE'] as const) {
      const data: BoundaryDraft = { ...savedCity(2, theirs), base: 'c'.repeat(64), state };
      const dropped = begin(data, work.choice);
      expect(settle(data, dropped)).toEqual({ work: dropped });
      expect(settle(data, dropped).work).toBe(dropped);
    }
  });
  test('stage3-boundary-move AC-08(b) (two lost answers) ADM-11 G-6: the earlier of two saves may be the stored one', () => {
    const twice = withSent(moved(pick(withSent(work), EAST, at(800, 0)), at(810, 0)));
    const found = settle(savedCity(2, stored), twice);
    expect(found.wasStored).toBe(true);
    expect(ids(unsavedIn(found.work))).toEqual([EAST]);
  });
  test('stage3-boundary-move AC-08 (without changes) ADM-11: the new reading is taken, and the chosen point stays if it is there', () => {
    const chosen = pick(begin(cityOf()), EAST, at(800, 0));
    const now = settle(savedCity(2, theirs), chosen);
    expect(now.conflict).toBeUndefined();
    expect([now.work.version, now.work.choice?.at]).toEqual([2, at(800, 0)]);
    const gone = settle(savedCity(2, theirs), pick(begin(cityOf()), EAST, at(800, 400)));
    expect(gone.work.choice).toBeNull();
  });
});

describe('the kept work', () => {
  const name = { uk: 'Місто', en: 'City' };
  const { cityId } = cityOf();
  const filled = () => {
    const works = new BoundaryWorks();
    works.claim('first');
    works.keep(cornerMoved(), name);
    return works;
  };
  test('stage3-boundary-move AC-09(b)(d) (the store) ADM-11 G-5: the same person finds the work again, and another one nothing', () => {
    const works = filled();
    works.claim('first');
    expect(works.read(cityId)?.steps).toHaveLength(1);
    works.claim('second');
    expect([works.read(cityId), works.unsaved()]).toEqual([undefined, []]);
    works.claim('first');
    expect(works.read(cityId)).toBeUndefined();
  });
  test('stage3-boundary-move AC-09 AC-10 (the store) ADM-11 G-7: only cities with changes are named, and everybody who listens is told', () => {
    const works = filled();
    const told = vi.fn();
    const stop = works.subscribe(told);
    const before = works.unsaved();
    expect(before).toEqual([{ cityId, name }]);
    works.keep(moved(works.read(cityId)!, at(380, 400)), name);
    expect(works.unsaved()).toBe(before);
    works.keep(undo(undo(works.read(cityId)!)), name);
    expect(works.unsaved()).toEqual([]);
    expect(works.read(cityId)).toBeDefined();
    works.drop(cityId);
    expect(works.read(cityId)).toBeUndefined();
    expect(told).toHaveBeenCalledTimes(3);
    stop();
    works.clear();
    expect(told).toHaveBeenCalledTimes(3);
  });
});

test('stage3-boundary-move AC-NFR-02 (the model) G-13: in a city as large as Kyiv only the districts with the point are new', () => {
  // Strips beside each other, with the same points on both of their long sides.
  const rows = 340;
  const strip = (index: number): Outline => {
    const side = (east: number) =>
      Array.from({ length: rows }, (_it, row) => [east, row * 20] as const);
    return shape(...side(index * 500 + 500), ...side(index * 500).toReversed());
  };
  const city: BoundaryDraft = {
    ...cityOf(),
    districts: Array.from({ length: 10 }, (_it, index) => ({
      ...{ districtId: `d${index}`, name: { uk: `Р${index}`, en: `D${index}` } },
      outline: strip(index),
    })),
  };
  const work = begin(city);
  expect(work.districts.flatMap((it) => it.outline.coordinates.flat(2))).toHaveLength(6_810);
  const after = moved(pick(work, 'd4', at(2_500, 2_000)), at(2_510, 2_000));
  expect(after.districts.filter((it, index) => it !== work.districts[index])).toHaveLength(2);
  expect(ids(changeOf(after).districts)).toEqual(['d4', 'd5']);
  expect(undo(after).districts).toBe(work.districts);
});
