import type {
  BoundaryDraft,
  BoundaryDraftChange,
  LocalizedText,
  OutlinedDistrict,
  Outline,
  Position,
} from '@msrp/contracts';
import {
  isSameArea,
  isSameOutline,
  isSamePlace,
  joinSides,
  keyOf,
  metresBetween,
  pointsOf,
  rounded,
  withMoved,
  withoutAdded,
} from './boundary-shape.ts';

/** All points, those of one neighbour (by its ID), or those of no neighbour. */
export type Part = string;
export interface Choice {
  readonly districtId: string;
  readonly part: Part;
  readonly at: Position;
}
type Districts = readonly OutlinedDistrict[];
interface Step {
  readonly districts: Districts;
  readonly choice: Choice;
}
/** A save whose answer never came. It may have been stored. */
export interface Sent {
  readonly districts: Districts;
  readonly steps: readonly Step[];
  /** What the server has after it: the published outline for a district that was not sent. */
  readonly stored: Districts;
}
/** What a person changed on the map of one city, and the saved state on which that began. */
export interface Work {
  readonly cityId: string;
  readonly version: number;
  readonly base: string;
  readonly hasDraft: boolean;
  readonly published: ReadonlyMap<string, Outline>;
  /** With the points that neighbours share with it, as it is edited. */
  readonly joined: ReadonlyMap<string, Outline>;
  readonly added: ReadonlyMap<string, ReadonlySet<string>>;
  /** As at the opening or after the last save. */
  readonly saved: Districts;
  readonly districts: Districts;
  readonly steps: readonly Step[];
  readonly choice: Choice | null;
  readonly unanswered: readonly Sent[];
}

/** Only the last one: every step back has a list of its own, and an index is large. */
let lastIndex: { of: Districts; index: ReadonlyMap<string, readonly string[]> } | undefined;
/** The districts of every point. */
function indexOf(districts: Districts): ReadonlyMap<string, readonly string[]> {
  if (lastIndex?.of === districts) return lastIndex.index;
  const index = new Map<string, string[]>();
  for (const { districtId, outline } of districts) {
    for (const key of pointsOf(outline).keys()) {
      const owners = index.get(key);
      if (owners) owners.push(districtId);
      else index.set(key, [districtId]);
    }
  }
  lastIndex = { of: districts, index };
  return index;
}

const outlineIn = (districts: Districts, id: string) =>
  districts.find(({ districtId }) => districtId === id)?.outline;
const ownersIn = (districts: Districts, at: Position) => indexOf(districts).get(keyOf(at)) ?? [];

/** The neighbours that have this point too. */
export const sharedWith = ({ districts }: Work, { districtId, at }: Choice): Districts => {
  const owners = ownersIn(districts, at);
  return districts.filter((it) => it.districtId !== districtId && owners.includes(it.districtId));
};

/** The points of a part of a border, in the order of its rings. */
export function pointsIn(
  { districts }: Pick<Work, 'districts'>,
  districtId: string,
  part: Part,
): Position[] {
  const outline = outlineIn(districts, districtId);
  const all = outline ? [...pointsOf(outline).values()] : [];
  if (part === 'all') return all;
  return all.filter((at) => {
    const owners = ownersIn(districts, at);
    return part === 'own' ? owners.length === 1 : owners.includes(part);
  });
}

/** Every part that has a point, with their number. */
export function partsOf(work: Work, districtId: string): { part: Part; number: number }[] {
  const counts = new Map<Part, number>();
  const points = pointsIn(work, districtId, 'all');
  for (const at of points) {
    const others = ownersIn(work.districts, at).filter((id) => id !== districtId);
    for (const part of others.length > 0 ? others : ['own']) {
      counts.set(part, (counts.get(part) ?? 0) + 1);
    }
  }
  return [
    { part: 'all', number: points.length },
    ...work.districts.flatMap(({ districtId: part }) => {
      const number = counts.get(part);
      return number ? [{ part, number }] : [];
    }),
    ...(counts.has('own') ? [{ part: 'own', number: counts.get('own')! }] : []),
  ];
}

/** The first point of a part, or nothing when there is no such part. */
export function choose(work: Work, districtId: string, part: Part = 'all', index = 0): Work {
  const at = pointsIn(work, districtId, part)[index];
  return { ...work, choice: at ? { districtId, part, at } : null };
}

/** A point of the chosen district. One outside of the chosen part widens the part. */
export function choosePoint(work: Work, at: Position): Work {
  if (!work.choice) return work;
  const { districtId, part } = work.choice;
  const isInPart = pointsIn(work, districtId, part).some((it) => isSamePlace(it, at));
  return { ...work, choice: { districtId, part: isInPart ? part : 'all', at } };
}

export function nearestTo(points: readonly Position[], middle: Position): Position | undefined {
  let best: { readonly metres: number; readonly at: Position } | undefined;
  for (const at of points) {
    const metres = metresBetween(at, middle);
    if (!best || metres < best.metres) best = { metres, at };
  }
  return best?.at;
}

/** In metres. A longer move is asked about first: no check reports one that goes outwards. */
export const FAR = 1_000;
export type Moved =
  | { readonly kind: 'same' | 'taken' }
  | { readonly kind: 'far'; readonly metres: number; readonly to: Position }
  | { readonly kind: 'moved'; readonly work: Work };

/** Moves the chosen point in every district that has it. */
export function move(work: Work, wanted: Position, isConfirmed = false): Moved {
  const { choice, districts } = work;
  const to = rounded(wanted);
  if (!choice || isSamePlace(choice.at, to)) return { kind: 'same' };
  if (ownersIn(districts, to).length > 0) return { kind: 'taken' };
  const metres = metresBetween(choice.at, to);
  if (metres > FAR && !isConfirmed) return { kind: 'far', metres, to };
  const owners = ownersIn(districts, choice.at);
  return {
    kind: 'moved',
    work: {
      ...work,
      districts: districts.map((it) =>
        owners.includes(it.districtId)
          ? { ...it, outline: withMoved(it.outline, choice.at, to) }
          : it,
      ),
      steps: [...work.steps, { districts, choice }],
      choice: { ...choice, at: to },
    },
  };
}

export function undo(work: Work): Work {
  const last = work.steps.at(-1);
  if (!last) return work;
  return { ...work, ...last, steps: work.steps.slice(0, -1) };
}

const bare = ({ added }: Work, { districtId, outline }: OutlinedDistrict) =>
  withoutAdded(outline, added.get(districtId));

/** The districts that are not as they were saved. */
export function unsavedIn(work: Work): Districts {
  return work.districts.filter((it, index) => {
    const before = work.saved[index]!;
    return it !== before && !isSameOutline(bare(work, it), bare(work, before));
  });
}

const drafts = new WeakMap<Districts, Districts>();
/** Every district that differs from the published map, whoever changed it: a save replaces all. */
export function draftOf(work: Work): Districts {
  const before = drafts.get(work.districts);
  if (before) return before;
  const isPublished = (it: OutlinedDistrict) => {
    const [published, joined] = [work.published, work.joined].map((of) => of.get(it.districtId));
    if (!published || !joined) return true;
    // A saved draft has the points of its neighbours as its own.
    return isSameOutline(bare(work, it), published) || isSameArea(it.outline, joined);
  };
  const draft = work.districts.filter((it) => !isPublished(it));
  drafts.set(work.districts, draft);
  return draft;
}

export const changeOf = (work: Work): BoundaryDraftChange => ({
  ...{ version: work.version, base: work.base },
  districts: draftOf(work).map(({ districtId, outline }) => ({ districtId, outline })),
});

const MAX_POSITIONS = 10_000;
const MAX_BYTES = 262_144;
/** The server would refuse it. */
export function isTooLarge(change: BoundaryDraftChange): boolean {
  const positions = change.districts.reduce(
    (sum, { outline }) => sum + outline.coordinates.flat(2).length,
    0,
  );
  const bytes = () => new TextEncoder().encode(JSON.stringify(change)).length;
  return positions > MAX_POSITIONS || bytes() > MAX_BYTES;
}

/** Begins from what was read. The point that was chosen stays so if it is still there. */
export function begin(data: BoundaryDraft, before?: Choice | null): Work {
  const drafted = new Map(data.draft?.districts.map((it) => [it.districtId, it.outline]));
  const { districts, added } = joinSides(
    data.districts.map(({ districtId, name, outline }) => ({
      ...{ districtId, name, outline: drafted.get(districtId) ?? outline },
    })),
  );
  const work: Work = {
    ...{ cityId: data.cityId, version: data.version, base: data.base, hasDraft: !!data.draft },
    published: new Map(data.districts.map((it) => [it.districtId, it.outline])),
    joined: new Map(
      (data.draft ? joinSides(data.districts).districts : districts).map((it) => [
        it.districtId,
        it.outline,
      ]),
    ),
    ...{ added, saved: districts, districts, steps: [], choice: null, unanswered: [] },
  };
  if (!before) return work;
  const isThere = pointsIn(work, before.districtId, before.part).some((it) =>
    isSamePlace(it, before.at),
  );
  return isThere ? { ...work, choice: before } : work;
}

/** Before the work is sent: its answer may be lost, or come when the page is open no more. */
export function withSent(work: Work): Work {
  const { districts, steps, published, unanswered } = work;
  const sent = new Set(draftOf(work));
  const stored = districts.map((it) =>
    sent.has(it) ? it : { ...it, outline: published.get(it.districtId) ?? it.outline },
  );
  return { ...work, unanswered: [...unanswered, { districts, steps, stored }] };
}
/** It was refused, so it is not what was stored. */
export const withoutSent = (work: Work, sent: Sent): Work => ({
  ...work,
  unanswered: work.unanswered.filter((it) => it !== sent),
});

/** Whether the draft that was read is what these districts would have become. */
function isStored(data: BoundaryDraft, { stored: wanted }: Sent): boolean {
  const drafted = new Map(data.draft?.districts.map((it) => [it.districtId, it.outline]));
  const now = new Map(data.districts.map((it) => [it.districtId, it.outline]));
  return wanted.every(({ districtId, outline }) => {
    const stored = drafted.get(districtId) ?? now.get(districtId);
    return stored !== undefined && isSameArea(stored, outline);
  });
}

/** After a save that was stored although its answer was lost. Later steps stay unsaved. */
function continued(work: Work, sent: Sent, data: BoundaryDraft): Work {
  const count = sent.steps.length;
  const isAfter = count === 0 || work.steps[count - 1] === sent.steps[count - 1];
  return {
    ...work,
    ...{ version: data.version, hasDraft: !!data.draft, saved: sent.districts, unanswered: [] },
    steps: isAfter ? work.steps.slice(count) : [],
  };
}

/** With the answer to what was sent. */
export const afterSave = (work: Work, sent: Sent, answer: BoundaryDraft): Work =>
  work.districts === sent.districts ? begin(answer, work.choice) : continued(work, sent, answer);

export type Conflict =
  | { readonly kind: 'map-changed' }
  | { readonly kind: 'mine' | 'theirs'; readonly savedAt: string }
  | { readonly kind: 'discarded' };
export interface Settled {
  readonly work: Work;
  readonly conflict?: Conflict;
  /** What was saved before without an answer has turned out to be stored. */
  readonly wasStored?: boolean;
}

/**
 * The work of a person beside what was just read. Work with changes never gets a new version or
 * base from a reading, or it would replace what a colleague saved without asking.
 */
export function settle(data: BoundaryDraft, work: Work | undefined): Settled {
  if (!work) return { work: begin(data) };
  const isOutdated = data.state === 'OUT_OF_DATE';
  const isSameBase = data.base === work.base && !isOutdated;
  const isSameReading = data.base === work.base && data.version === work.version;
  if (isSameReading && (!isOutdated || unsavedIn(work).length === 0)) return { work };
  // Before the question whether there are changes: steps may have been taken back since it was sent.
  const sent = isSameBase && work.unanswered.find((it) => isStored(data, it));
  if (sent) return { work: continued(work, sent, data), wasStored: true };
  if (unsavedIn(work).length === 0) return { work: begin(data, work.choice) };
  if (!isSameBase) return { work, conflict: { kind: 'map-changed' } };
  if (!data.draft) return { work, conflict: { kind: 'discarded' } };
  const { savedAt, savedByMe } = data.draft;
  return { work, conflict: { kind: savedByMe ? 'mine' : 'theirs', savedAt } };
}

export interface UnsavedCity {
  readonly cityId: string;
  readonly name: LocalizedText;
}

/**
 * ADM-11: unsaved work of the person who is signed in, for each city. It lives as long as the tab:
 * outside the pages and the query cache, because both are emptied when a session ends.
 */
export class BoundaryWorks {
  #owner: string | undefined;
  #works = new Map<string, { readonly work: Work; readonly name: LocalizedText }>();
  #unsaved: readonly UnsavedCity[] = [];
  #listeners = new Set<() => void>();

  /** Called with everybody who signs in. The work of another person goes. */
  claim(ownerId: string): void {
    if (this.#owner !== undefined && this.#owner !== ownerId) this.clear();
    this.#owner = ownerId;
  }
  clear(): void {
    this.#owner = undefined;
    this.#works.clear();
    this.#changed();
  }
  read = (cityId: string): Work | undefined => this.#works.get(cityId)?.work;
  keep(work: Work, name: LocalizedText): void {
    this.#works.set(work.cityId, { work, name });
    this.#changed();
  }
  drop(cityId: string): void {
    this.#works.delete(cityId);
    this.#changed();
  }
  /** The same list until something in it changes. */
  unsaved = (): readonly UnsavedCity[] => this.#unsaved;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
  #changed(): void {
    const now = [...this.#works.values()]
      .filter(({ work }) => unsavedIn(work).length > 0)
      .map(({ work, name }) => ({ cityId: work.cityId, name }));
    const ids = (list: readonly UnsavedCity[]) => list.map(({ cityId }) => cityId).join();
    if (ids(now) !== ids(this.#unsaved)) this.#unsaved = now;
    for (const listener of this.#listeners) listener();
  }
}
