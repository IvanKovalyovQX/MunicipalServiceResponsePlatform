import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import { describe, expect, test } from 'vitest';
import {
  at,
  cityOf,
  EAST,
  eastShape,
  savedCity,
  shape,
  WEST,
  westWithMiddle,
} from './boundary-example.ts';
import { addAfter, joinTo, remove, targetOf } from './boundary-points.ts';
import { isSameArea, keyOf, metresBetween, sidesAt } from './boundary-shape.ts';
import {
  begin,
  BoundaryWorks,
  changeOf,
  changesNoBorder,
  choose,
  choosePoint,
  draftOf,
  isTooLarge,
  move,
  pointsIn,
  settle,
  sharedWith,
  undo,
  unsavedIn,
  withSent,
  type Work,
} from './boundary-work.ts';

type Place = readonly [number, number];
const pick = (work: Work, id: string, position: Position, part = 'all') =>
  choosePoint(choose(work, id, part), position);
function done<T extends { readonly kind: string }>(result: T): Work {
  if (!('work' in result)) throw new Error(`Nothing was done: ${result.kind}`);
  return result.work as Work;
}
const moved = (work: Work, to: Position) => done(move(work, to));
const added = (work: Work) => done(addAfter(work));
const removed = (work: Work) => done(remove(work));
const joined = (work: Work) => {
  const now = joinTo(work, targetOf(work)!.at);
  if (!now) throw new Error('Nothing was joined');
  return now;
};
const ids = (list: readonly { districtId: string }[]) => list.map(({ districtId }) => districtId);
const outlineOf = (work: Work, id: string) =>
  work.districts.find(({ districtId }) => districtId === id)!.outline;
const ringOf = (work: Work, id: string, area = 0, ring = 0) =>
  outlineOf(work, id).coordinates[area]![ring]!;
const numberOf = (work: Work) => {
  const { districtId, part, at: place } = work.choice!;
  return pointsIn(work, districtId, part).findIndex((it) => keyOf(it) === keyOf(place)) + 1;
};
const sharers = (work: Work) => ids(sharedWith(work, work.choice!));
/** A rounded middle may differ by one in the last decimal from the place in metres. */
const expectAt = ({ choice }: Work, place: Position) => {
  for (const axis of [0, 1]) {
    expect(Math.abs(choice!.at[axis]! - place[axis]!)).toBeLessThan(1.5e-7);
  }
};
/** Closed, and no place twice. */
const expectProper = (work: Work) => {
  for (const ring of work.districts.flatMap((it) => it.outline.coordinates.flat())) {
    expect(ring.at(-1)).toEqual(ring[0]);
    const open = ring.slice(0, -1).map(keyOf);
    expect(new Set(open).size).toBe(open.length);
  }
};
const areas = (...polygons: readonly (readonly (readonly Place[])[])[]): Outline => ({
  type: 'MultiPolygon',
  coordinates: polygons.map((rings) => rings.map((ring) => shape(...ring).coordinates[0]![0]!)),
});
/** A city of any districts, named a, b, c and so on. */
const cityWith = (...outlines: Outline[]): BoundaryDraft => ({
  ...cityOf(),
  districts: outlines.map((outline, index) => {
    const id = 'abcdef'[index]!;
    return { districtId: id, name: { uk: id, en: id }, outline };
  }),
});
const block = (x: number, y: number, width: number, height = width): Place[] => [
  ...[[x, y] as const, [x + width, y] as const],
  ...[[x + width, y + height] as const, [x, y + height] as const],
];
/** Three districts that meet at (400,400). */
const threeDistricts = () =>
  cityWith(
    shape([0, 0], [400, 0], [400, 400], [0, 400]),
    shape([400, 0], [800, 0], [800, 400], [400, 400]),
    shape([0, 400], [400, 400], [800, 400], [800, 800], [0, 800]),
  );
/** A side that is not level, so that its rounded middle lies beside it. */
const slantedWest = shape([0, 0], [400, 0], [437, 401], [0, 400]);
const slantedEast = shape([400, 0], [800, 0], [800, 400], [437, 401]);

describe('adding', () => {
  test('stage3-boundary-points AC-01(a) (the model) ADM-02 D-04 O-1 G-3: the middle of a shared side goes into both districts, in one step', () => {
    const start = pick(begin(cityOf()), WEST, at(400, 0), EAST);
    const work = added(start);
    expect(ringOf(work, WEST)).toEqual([
      at(0, 0),
      at(400, 0),
      at(400, 200),
      at(400, 400),
      at(0, 400),
      at(0, 0),
    ]);
    // The same side runs the other way in East, and closes its ring.
    expect(ringOf(work, EAST)).toEqual([
      ...[at(400, 0), at(800, 0), at(800, 400), at(400, 400), at(400, 200), at(400, 0)],
    ]);
    expect(work.choice).toEqual({ districtId: WEST, part: EAST, at: at(400, 200) });
    expect([numberOf(start), numberOf(work)]).toEqual([1, 2]);
    expect(sharers(work)).toEqual([EAST]);
    expect(work.steps).toHaveLength(1);
    expectProper(work);
  });
  test('stage3-boundary-points AC-01(b) (the model) ADM-02 O-1 G-6: a side of one district alone, and the one that closes the ring', () => {
    const start = pick(begin(cityOf()), WEST, at(0, 0));
    const work = added(start);
    expect(ringOf(work, WEST)[1]).toEqual(at(200, 0));
    expect(work.districts[1]).toBe(start.districts[1]);
    expect(sharers(work)).toEqual([]);
    const last = added(pick(begin(cityOf()), WEST, at(0, 400), 'own'));
    expect(ringOf(last, WEST).slice(-3)).toEqual([at(0, 400), at(0, 200), at(0, 0)]);
    expect(numberOf(last)).toBe(3);
    // Out of the part that was chosen: the part is widened.
    const outside = added(pick(begin(cityOf()), WEST, at(0, 0), 'own'));
    expect(outside.choice?.part).toBe('own');
    const other = added(pick(begin(cityOf()), WEST, at(400, 400), EAST));
    expect([other.choice?.part, numberOf(other)]).toEqual(['all', 4]);
  });
  test('stage3-boundary-points AC-01(c) (the model) ADM-02 D-04 G-3: a district inside another, its hole, and a second part', () => {
    const hole = block(100, 100, 100).toReversed();
    const city = cityWith(
      areas([block(0, 0, 400), hole], [block(1_000, 0, 100)]),
      areas([block(100, 100, 100)]),
    );
    const work = added(pick(begin(city), 'b', at(100, 100)));
    expectAt(work, at(150, 100));
    expect(ringOf(work, 'a', 0, 1)).toContainEqual(work.choice!.at);
    expect(ringOf(work, 'b')).toContainEqual(work.choice!.at);
    expect(ringOf(work, 'a')).toEqual(ringOf(begin(city), 'a'));
    expectProper(work);
    const part = added(pick(begin(city), 'a', at(1_000, 0)));
    expectAt(part, at(1_050, 0));
    expect(ringOf(part, 'a', 1)[1]).toEqual(part.choice!.at);
    // A point of two rings of one district: the side is the one of the first ring.
    const touching = cityWith(areas([block(0, 0, 100)], [block(100, 100, 100)]));
    const first = added(pick(begin(touching), 'a', at(100, 100)));
    expectAt(first, at(50, 100));
  });
  test('stage3-boundary-points AC-01(d) (the model) ADM-02 D-04 G-3: a side of which the neighbour has only a part', () => {
    const city = cityWith(shape(...block(0, 0, 400)), shape(...block(400, 0, 400, 300)));
    const opened = begin(city);
    expect(opened.added.get('a')).toEqual(new Set([keyOf(at(400, 300))]));
    const common = added(pick(opened, 'a', at(400, 0)));
    expectAt(common, at(400, 150));
    expect(sharers(common)).toEqual(['b']);
    const rest = added(pick(opened, 'a', at(400, 300)));
    expectAt(rest, at(400, 350));
    expect(sharers(rest)).toEqual([]);
  });
  test('stage3-boundary-points AC-01(e) (the model) ADM-02 O-1: a side without room for another place gets no point', () => {
    const [x, y] = at(0, 0);
    const near: Position = [x + 1e-7, y];
    const ring = [at(0, 0), near, at(400, 400), at(0, 400), at(0, 0)];
    const city = cityWith({ type: 'MultiPolygon', coordinates: [[ring]] });
    const start = pick(begin(city), 'a', at(0, 0));
    expect(addAfter(start)).toEqual({ kind: 'noRoom' });
    expect(addAfter(pick(start, 'a', near)).kind).toBe('added');
  });
});

describe('a new point that is saved', () => {
  test('stage3-boundary-points AC-02 (what is sent, and one that the server kept for one only) ADM-02 D-04', () => {
    const work = moved(added(pick(begin(cityOf()), WEST, at(400, 0))), at(420, 200));
    const sent = changeOf(work).districts;
    expect(ids(sent)).toEqual([WEST, EAST]);
    for (const { outline } of sent) {
      expect(outline.coordinates[0]![0]).toContainEqual(at(420, 200));
      expect(outline.coordinates[0]![0]).toHaveLength(6);
    }
    // East went back to its published outline, so the point is on a side of it again.
    const west = shape([0, -10], [400, 0], [400, 200], [400, 400], [0, 400]);
    const data = savedCity(2, { [WEST]: west });
    expect(data.draft?.districts).toHaveLength(1);
    const read = pick(settle(data, begin(cityOf())).work, WEST, at(400, 200));
    expect([read.version, sharers(read)]).toEqual([2, [EAST]]);
    expect(ids(changeOf(moved(read, at(410, 200))).districts)).toEqual([WEST, EAST]);
  });
});

describe('a change that changes no border', () => {
  const name = { uk: 'Місто', en: 'City' };
  const expectNoChange = (work: Work) => {
    expect([ids(unsavedIn(work)), changesNoBorder(work)]).toEqual([[], true]);
    expect(work.steps.length).toBeGreaterThan(0);
    const works = new BoundaryWorks();
    works.keep(work, name);
    expect(works.unsaved()).toEqual([]);
  };
  test('stage3-boundary-points AC-03(a) (the model) ADM-02 O-5 G-1: a new point that was not moved, on a straight and on a slanted side', () => {
    const straight = added(pick(begin(cityOf()), WEST, at(400, 0)));
    expectNoChange(straight);
    expect(draftOf(straight)).toEqual([]);
    const slanted = added(pick(begin(cityOf(slantedWest, slantedEast)), WEST, at(400, 0)));
    // Otherwise this would say no more than the straight one.
    expect(isSameArea(outlineOf(slanted, WEST), slantedWest)).toBe(false);
    expectNoChange(slanted);
    expect(draftOf(slanted)).toEqual([]);
    expect(changesNoBorder(undo(slanted))).toBe(false);
    // In a district of the draft too, and the draft is still sent as it is.
    const drafted = savedCity(4, { [WEST]: shape([0, 0], [400, 0], [400, 400], [0, 410]) });
    const inDraft = added(pick(begin(drafted), WEST, at(0, 0)));
    expectNoChange(inDraft);
    expect(ids(draftOf(inDraft))).toEqual([WEST]);
  });
  test('stage3-boundary-points AC-03(b) (the model) ADM-02 D-08 G-1: a point on a straight side is removed, or moved along it', () => {
    const start = pick(begin(cityOf(westWithMiddle)), WEST, at(400, 200));
    expectNoChange(removed(start));
    // 12c-2b lost this one: it was offered to be saved, and was not sent.
    expectNoChange(moved(start, at(400, 250)));
    expect(ids(unsavedIn(moved(start, at(410, 250))))).toEqual([WEST, EAST]);
    // Together with a new point on a slanted side, whose middle is not quite on it.
    const both = cityOf(shape([0, 0], [200, 0], [400, 0], [437, 401], [0, 400]), slantedEast);
    const withNew = added(pick(begin(both), WEST, at(400, 0)));
    expectNoChange(removed(pick(withNew, WEST, at(200, 0))));
    // Beside a draft of the other district there is nothing to remove either.
    const beside = {
      ...savedCity(4, { [EAST]: shape([400, 0], [800, 0], [820, 400], [400, 400]) }),
      districts: cityOf(westWithMiddle).districts,
    };
    const work = removed(pick(begin(beside), WEST, at(400, 200)));
    expectNoChange(work);
    expect(ids(draftOf(work))).toEqual([EAST]);
  });
  test('stage3-boundary-points AC-03 (a district of the draft) ADM-02 D-08: there the server keeps the points, so it is a change', () => {
    const drafted = shape([0, 0], [200, 0], [400, 0], [400, 400], [0, 410]);
    const work = removed(pick(begin(savedCity(4, { [WEST]: drafted })), WEST, at(200, 0)));
    expect(ids(unsavedIn(work))).toEqual([WEST]);
    expect(changeOf(work).districts[0]?.outline).toEqual(
      shape([0, 0], [400, 0], [400, 400], [0, 410]),
    );
  });
  test('stage3-boundary-points AC-03(c) (the model) ADM-02 O-5: a new point goes with a district that changes for another reason', () => {
    const start = added(pick(begin(cityOf(slantedWest, slantedEast)), WEST, at(400, 0)));
    const middle = start.choice!.at;
    const work = moved(pick(start, WEST, at(0, 0)), at(0, -10));
    expect(ids(unsavedIn(work))).toEqual([WEST]);
    const [west, ...others] = changeOf(work).districts;
    expect(others).toEqual([]);
    expect(west?.outline.coordinates[0]![0]).toContainEqual(middle);
  });
  test('stage3-boundary-points AC-03 (a bend that is left) ADM-02 G-1: a new point beside a moved one belongs to the border', () => {
    const bent = moved(pick(begin(cityOf()), WEST, at(400, 400)), at(300, 400));
    const between = added(pick(bent, WEST, at(400, 0)));
    expectAt(between, at(350, 200));
    // The corner goes back by hand. The new point is 50 m from the side now.
    const back = moved(pick(between, WEST, at(300, 400)), at(400, 400));
    expect(ids(unsavedIn(back))).toEqual([WEST, EAST]);
    for (const { outline } of changeOf(back).districts) {
      expect(outline.coordinates[0]![0]).toContainEqual(between.choice!.at);
    }
  });
  test('stage3-boundary-points AC-03 (a later reading) ADM-11 O-5: it lasts for the same reading, and not for a new one', () => {
    const work = added(pick(begin(cityOf()), WEST, at(400, 0)));
    expect(settle(cityOf(), work).work).toBe(work);
    const now = settle(
      savedCity(2, { [EAST]: shape([400, 0], [800, 0], [820, 400], [400, 400]) }),
      work,
    );
    expect(now.conflict).toBeUndefined();
    expect([now.work.version, now.work.steps.length, ringOf(now.work, WEST).length]).toEqual([
      2, 0, 5,
    ]);
  });
});

describe('removing', () => {
  const bentWest = shape([0, 0], [400, 0], [390, 200], [400, 400], [0, 400], [-10, 200]);
  const bentEast = shape([400, 0], [800, 0], [800, 400], [400, 400], [390, 200]);
  test('stage3-boundary-points AC-04 (the model) ADM-02 D-04 O-2: a point leaves every ring that has it, and the one before is chosen', () => {
    const start = pick(begin(cityOf(bentWest, bentEast)), WEST, at(390, 200));
    const work = removed(start);
    expect(outlineOf(work, WEST)).toEqual(
      shape([0, 0], [400, 0], [400, 400], [0, 400], [-10, 200]),
    );
    expect(outlineOf(work, EAST)).toEqual(eastShape);
    expect([work.choice?.at, work.steps.length]).toEqual([at(400, 0), 1]);
    expect(ids(changeOf(work).districts)).toEqual([WEST, EAST]);
    const own = removed(pick(start, WEST, at(-10, 200), 'own'));
    expect(own.districts[1]).toBe(start.districts[1]);
    expect([own.choice?.at, own.choice?.part]).toEqual([at(0, 400), 'own']);
    expectProper(work);
  });
  test('stage3-boundary-points AC-04 (the first point) ADM-02 G-2: the ring is closed again at its new first point', () => {
    const work = removed(pick(begin(cityOf()), WEST, at(0, 0)));
    expect(ringOf(work, WEST)).toEqual([at(400, 0), at(400, 400), at(0, 400), at(400, 0)]);
    expect(work.choice?.at).toEqual(at(0, 400));
    // The point before is shared, so the part of the unshared ones is widened.
    const other = pick(begin(cityOf(bentWest, bentEast)), WEST, at(0, 400), 'own');
    expect(removed(other).choice).toMatchObject({ part: 'all', at: at(400, 400) });
  });
  test('stage3-boundary-points AC-05(a)(b) (the model) ADM-02 D-15 G-2: where borders meet a point stays, and can be moved', () => {
    const expectMeeting = (work: Work, owners: number, sides: number) => {
      expect(sharers(work)).toHaveLength(owners - 1);
      expect(sidesAt(work.districts, work.choice!.at)).toHaveLength(sides);
      expect(remove(work)).toEqual({ kind: 'meet' });
      const [x, y] = work.choice!.at;
      expect(move(work, [x + 1e-4, y]).kind).toBe('moved');
    };
    const three = begin(threeDistricts());
    for (const id of ['a', 'b', 'c']) expectMeeting(pick(three, id, at(400, 400)), 3, 3);
    // Two districts, at the edge of the city.
    expectMeeting(pick(begin(cityOf()), WEST, at(400, 0)), 2, 3);
    expectMeeting(pick(begin(cityOf()), EAST, at(400, 400)), 2, 3);
    const corners = cityWith(shape(...block(0, 0, 100)), shape(...block(100, 100, 100)));
    expectMeeting(pick(begin(corners), 'a', at(100, 100)), 2, 4);
    const pinched = cityWith(
      areas([
        block(0, 0, 400),
        [
          [0, 0],
          [100, 200],
          [200, 100],
        ],
      ]),
    );
    expectMeeting(pick(begin(pinched), 'a', at(0, 0)), 1, 4);
  });
  test('stage3-boundary-points AC-05(c) (the model) ADM-02 O-2 G-5: a border keeps three points, in every district that has the point', () => {
    const triangle: Place[] = [
      [100, 100],
      [200, 100],
      [150, 200],
    ];
    const alone = pick(begin(cityWith(shape(...triangle))), 'a', at(150, 200));
    expect(remove(alone)).toEqual({ kind: 'tooFew' });
    expect(move(alone, at(150, 210)).kind).toBe('moved');
    const hole = cityWith(areas([block(0, 0, 400), triangle.toReversed()]));
    expect(remove(pick(begin(hole), 'a', at(200, 100)))).toEqual({ kind: 'tooFew' });
    // The hole has four points and the districts inside have three each, so each of them refuses.
    const square = areas([block(0, 0, 400), block(100, 100, 100).toReversed()]);
    const halves = cityWith(
      square,
      shape([100, 100], [200, 100], [200, 200]),
      shape([100, 100], [200, 200], [100, 200]),
    );
    const corner = pick(begin(halves), 'a', at(200, 100));
    expect(sidesAt(corner.districts, at(200, 100))).toHaveLength(2);
    expect(remove(corner)).toEqual({ kind: 'tooFew' });
  });
});

describe('joining', () => {
  /** A wedge of 29.5 m in the north, and a point of East on the side that West has after it. */
  const west = shape([0, 0], [400, 0], [370.5, 400], [0, 400]);
  const east = shape([400, 0], [800, 0], [800, 400], [400, 400], [400, 200]);
  const start = () => pick(begin(cityOf(west, east)), WEST, at(370.5, 400));

  test('stage3-boundary-points AC-06 (the model) ADM-02 D-04 D-14 O-3: the point goes exactly onto the other one, and the points beside it are shared', () => {
    const target = targetOf(start())!;
    expect([target.at, Math.ceil(target.metres), ids(target.districts)]).toEqual([
      at(400, 400),
      30,
      [EAST],
    ]);
    expect(sharers(pick(start(), EAST, at(400, 200)))).toEqual([]);
    const work = joined(start());
    expect(ringOf(work, WEST)).toEqual([
      at(0, 0),
      at(400, 0),
      at(400, 200),
      at(400, 400),
      at(0, 400),
      at(0, 0),
    ]);
    expect([work.choice?.at, sharers(work), work.steps.length]).toEqual([at(400, 400), [EAST], 1]);
    expect(sharers(pick(work, EAST, at(400, 200)))).toEqual([WEST]);
    expect(work.districts[1]).toBe(work.steps[0]?.districts[1]);
    expect(ids(changeOf(work).districts)).toEqual([WEST]);
    expectProper(work);
    const both = moved(pick(work, EAST, at(400, 200)), at(410, 200));
    expect(ids(changeOf(both).districts)).toEqual([WEST, EAST]);
    // What was agreed to has gone meanwhile.
    expect(joinTo(start(), at(400, 200))).toBeUndefined();
  });
  test('stage3-boundary-points AC-07(a)(b) (the model) ADM-02 O-3 G-4: at most 100 m, and never a point of its own districts', () => {
    const away = (metres: number) =>
      pick(
        begin(cityWith(shape(...block(0, 0, 400)), shape(...block(400 + metres, 0, 400)))),
        'a',
        at(400, 0),
      );
    expect(targetOf(away(100))?.at).toEqual(at(500, 0));
    expect(Math.ceil(targetOf(away(100))!.metres)).toBe(100);
    expect(targetOf(away(101))).toBeUndefined();
    // Its own point is 10 m away, and that of a district with which it is shared 20 m.
    const city = cityWith(
      shape([0, 0], [390, 0], [400, 0], [400, 400], [0, 400]),
      shape([400, 0], [420, 0], [420, 400], [400, 400]),
      shape(...block(400, -400, 400, 340)),
    );
    const work = pick(begin(city), 'a', at(400, 0));
    expect(sharers(work)).toEqual(['b']);
    expect(targetOf(work)).toMatchObject({ at: at(400, -60), metres: 60 });
    // 50 m away is a point of the other district that is its own too.
    const beside = cityWith(
      shape([0, 0], [50, 0], [400, 300], [0, 400]),
      shape([50, 0], [90, -10], [400, 300]),
    );
    const own = pick(begin(beside), 'a', at(0, 0));
    expect(metresBetween(at(0, 0), at(50, 0))).toBeLessThan(51);
    expect(targetOf(own)?.at).toEqual(at(90, -10));
  });
  test('stage3-boundary-points AC-07(c) (the model) ADM-02 D-04 D-14 G-4: a shared point joins with all its districts, and all of the target are named', () => {
    const city = cityWith(
      shape(...block(0, 0, 400)),
      shape(...block(400, 0, 400)),
      shape([0, 450], [400, 450], [400, 850], [0, 850]),
      shape([400, 450], [800, 450], [800, 850], [400, 850]),
    );
    const work = pick(begin(city), 'a', at(400, 400));
    expect(ids(targetOf(work)!.districts)).toEqual(['c', 'd']);
    const now = joined(work);
    for (const id of ['a', 'b', 'c', 'd']) expect(ringOf(now, id)).toContainEqual(at(400, 450));
    for (const id of ['a', 'b']) expect(ringOf(now, id)).not.toContainEqual(at(400, 400));
    expectProper(now);
    expect(move(work, at(400, 450))).toEqual({ kind: 'taken' });
  });
  test('stage3-boundary-points AC-07 (two as near) ADM-02 O-3: the district that is first in the list', () => {
    const [x] = at(200, 0);
    const y = at(0, 0)[1];
    const beside = (side: -1 | 1, from = x + side * 5e-4): Outline => ({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [from, y],
            [from + side * 1e-3, y],
            [from, y - 1e-3],
            [from, y],
          ],
        ],
      ],
    });
    const own = shape([200, 0], [300, 300], [100, 300]);
    const [left, right] = [beside(-1), beside(1)];
    const places = [left, right].map((it) => it.coordinates[0]![0]![0]!);
    const [a, b] = places.map((it) => metresBetween([x, y], it));
    expect(a).toBeCloseTo(b!, 3);
    const nearest = (...order: Outline[]) =>
      ids(targetOf(pick(begin(cityWith(own, ...order)), 'a', [x, y]))!.districts);
    expect([nearest(left, right), nearest(right, left)]).toEqual([['b'], ['b']]);
  });
});

describe('steps and saves', () => {
  test('stage3-boundary-points AC-08 (the model) ADM-02 D-09 G-8: four steps go back one by one, each to the point that was chosen', () => {
    const west = shape([0, 0], [400, 0], [380, 400], [0, 400], [-10, 200]);
    const start = pick(begin(cityOf(west, eastShape)), WEST, at(0, 0));
    const first = added(start);
    const second = moved(first, at(200, -10));
    const third = removed(pick(second, WEST, at(-10, 200)));
    const fourth = joined(pick(third, WEST, at(380, 400)));
    expect(fourth.steps).toHaveLength(4);
    let work = fourth;
    for (const [before, place] of [
      [third, at(380, 400)],
      [second, at(-10, 200)],
      [first, first.choice!.at],
      [start, at(0, 0)],
    ] as const) {
      work = undo(work);
      expect(work.districts).toBe(before.districts);
      expect([work.added, work.choice?.at]).toEqual([before.added, place]);
    }
    expect([work.steps, unsavedIn(work), changesNoBorder(work)]).toEqual([[], [], false]);
  });
  test('stage3-boundary-points AC-08 (a place that is free again) ADM-02 D-04 G-8: a point that comes there is sent for all its districts', () => {
    // East has the point of West only for editing.
    const opened = begin(cityOf(westWithMiddle));
    expect(opened.added.get(EAST)).toEqual(new Set([keyOf(at(400, 200))]));
    const free = moved(pick(opened, WEST, at(400, 200)), at(350, 300));
    const there = moved(pick(free, WEST, at(400, 400)), at(400, 200));
    const gone = removed(pick(opened, WEST, at(400, 200)));
    const afterwards = moved(pick(gone, WEST, at(400, 400)), at(400, 200));
    for (const work of [there, afterwards]) {
      const sent = changeOf(work).districts;
      expect(ids(sent)).toEqual([WEST, EAST]);
      for (const { outline } of sent) {
        expect(outline.coordinates[0]![0]).toContainEqual(at(400, 200));
        expect(outline.coordinates[0]![0]).not.toContainEqual(at(400, 400));
      }
    }
    // Nothing else of East is different: without this point its border would be the published one.
    const withTop = shape([400, 0], [800, 0], [800, 400], [600, 400], [400, 400]);
    const empty = removed(pick(begin(cityOf(westWithMiddle, withTop)), WEST, at(400, 200)));
    expect(empty.added.get(EAST)).toEqual(new Set([keyOf(at(400, 200))]));
    expect(unsavedIn(empty)).toEqual([]);
    const only = moved(pick(empty, EAST, at(600, 400)), at(400, 200));
    expect([ids(unsavedIn(only)), ids(changeOf(only).districts)]).toEqual([[EAST], [EAST]]);
  });
  test('stage3-boundary-points AC-09(a) (the model) ADM-11 D-07 G-8: a lost answer is known after points were added and removed', () => {
    const bent = shape([0, 0], [400, 0], [400, 400], [0, 400], [-10, 200]);
    const start = begin(cityOf(bent));
    const work = moved(
      added(pick(removed(pick(start, WEST, at(-10, 200))), WEST, at(400, 0))),
      at(420, 200),
    );
    const unmoved = added(pick(work, WEST, at(0, 0)));
    const sent = withSent(unmoved);
    const stored = Object.fromEntries(
      changeOf(sent).districts.map(({ districtId, outline }) => [districtId, outline]),
    );
    expect(Object.keys(stored)).toEqual([WEST, EAST]);
    const data = { ...savedCity(2, stored), districts: cityOf(bent).districts };
    const found = settle(data, sent);
    expect(found).toMatchObject({ wasStored: true, work: { version: 2, steps: [] } });
    expect(unsavedIn(found.work)).toEqual([]);
    expect(settle(data, unmoved).conflict?.kind).toBe('mine');
    const later = removed(pick(sent, WEST, at(420, 200)));
    const after = settle(data, later).work;
    expect([after.version, after.steps.length, ids(unsavedIn(after))]).toEqual([
      2,
      1,
      [WEST, EAST],
    ]);
    expect(unsavedIn(undo(after))).toEqual([]);
  });
  test('stage3-boundary-points AC-09(c) (the limit) ADM-03 G-9: each ring with a new point counts one position more', () => {
    // 9,994 on the north side, two corners in the south, and the one that closes it.
    const north = Array.from({ length: 9_994 }, (_it, index) => [400 - index * 0.04, 400] as const);
    const start = pick(begin(cityOf(shape([0, 0], [400, 0], ...north, [-1, 400]))), WEST, at(0, 0));
    const before = moved(start, at(0, -10));
    const count = (work: Work) =>
      changeOf(work).districts.flatMap((it) => it.outline.coordinates.flat(2)).length;
    expect(count(before)).toBe(9_998);
    const one = added(before);
    const two = added(one);
    expect([count(one), count(two)]).toEqual([9_999, 10_000]);
    // `isTooLarge` counts bytes too, which is not the limit that is asked about here.
    const short = (work: Work) => ({
      ...changeOf(work),
      districts: changeOf(work).districts.map((it) => ({
        ...it,
        outline: {
          ...it.outline,
          coordinates: [
            it.outline.coordinates.flat().map((ring) => ring.map((): Position => [1, 2])),
          ],
        },
      })),
    });
    expect([isTooLarge(short(two)), isTooLarge(short(added(two)))]).toEqual([false, true]);
  });
});

test('stage3-boundary-points AC-NFR-02 (the model) NFR-01: in a city as large as Kyiv only the districts concerned are new', () => {
  // Strips beside each other with the same points on both of their long sides, and a narrow gap.
  const strip = (index: number, rows = 340): Outline => {
    const shift = index > 4 ? 20 : 0;
    const side = (east: number) =>
      Array.from({ length: rows }, (_it, row) => [east, row * 20] as const);
    return shape(...side(index * 500 + 500 + shift), ...side(index * 500 + shift).toReversed());
  };
  const city: BoundaryDraft = {
    ...cityOf(),
    districts: Array.from({ length: 10 }, (_it, index) => ({
      ...{ districtId: `d${index}`, name: { uk: `Р${index}`, en: `D${index}` } },
      // One of 940 points, whose sides are longer.
      outline: index === 9 ? strip(9, 470) : strip(index, 325),
    })),
  };
  const opened = begin(city);
  const points = opened.districts.map((it) => it.outline.coordinates.flat(2).length - 1);
  expect(Math.max(...points)).toBe(940);
  expect(points.reduce((sum, it) => sum + it, 0)).toBeGreaterThan(6_700);
  const changed = (before: Work, after: Work) =>
    ids(after.districts.filter((it, index) => it !== before.districts[index]));
  const shared = pick(opened, 'd2', at(1_500, 2_000));
  expect(changed(shared, added(shared))).toEqual(['d2', 'd3']);
  expect(changed(shared, removed(shared))).toEqual(['d2', 'd3']);
  const edge = pick(opened, 'd4', at(2_500, 2_000));
  expect(targetOf(edge)?.districts.map((it) => it.districtId)).toEqual(['d5']);
  expect(changed(edge, joined(edge))).toEqual(['d4']);
  for (const now of [added(shared), removed(shared), joined(edge)]) {
    expect(undo(now).districts).toBe(opened.districts);
  }
});
