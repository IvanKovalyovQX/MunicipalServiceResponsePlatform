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
import type { Outcome } from './boundary-tasks.ts';

/** All points, those of one neighbour (by its ID), or those of no neighbour. */
export type Part = string;
export interface Choice {
  readonly districtId: string;
  readonly part: Part;
  readonly at: Position;
}
export type Districts = readonly OutlinedDistrict[];
/**
 * By district, the places of points that it has only for editing: a save does not need them. A point
 * that comes to such a place later changes the border where it was before.
 */
export type Added = ReadonlyMap<string, ReadonlySet<string>>;
/** The borders at one moment. */
export interface Shown {
  readonly districts: Districts;
  readonly added: Added;
}
interface Step extends Shown {
  readonly choice: Choice;
}
/** A save whose answer never came. It may have been stored. */
export interface Sent extends Shown {
  readonly steps: readonly Step[];
  /** What the server has after it: the published outline for a district that was not sent. */
  readonly stored: Districts;
}
/** What a person changed on the map of one city, and the saved state on which that began. */
export interface Work extends Shown {
  readonly cityId: string;
  readonly version: number;
  readonly base: string;
  readonly hasDraft: boolean;
  readonly published: ReadonlyMap<string, Outline>;
  /** With the points that neighbours share with it, as it is edited. */
  readonly joined: ReadonlyMap<string, Outline>;
  /** As at the opening or after the last save. */
  readonly saved: Shown;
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
export const ownersIn = (districts: Districts, at: Position) =>
  indexOf(districts).get(keyOf(at)) ?? [];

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

/** One step further: these borders, and the point that is chosen in them. */
export const stepTo = (work: Work, now: Shown, choice: Choice): Work => {
  const { districts, added, choice: before } = work;
  if (!before) return work;
  return { ...work, ...now, choice, steps: [...work.steps, { districts, added, choice: before }] };
};
/** The chosen point goes there in every district that has it. */
export function carried(districts: Districts, from: Position, to: Position): Districts {
  const owners = ownersIn(districts, from);
  return districts.map((it) =>
    owners.includes(it.districtId) ? { ...it, outline: withMoved(it.outline, from, to) } : it,
  );
}

/** Moves the chosen point in every district that has it. */
export function move(work: Work, wanted: Position, isConfirmed = false): Moved {
  const { choice, districts } = work;
  const to = rounded(wanted);
  if (!choice || isSamePlace(choice.at, to)) return { kind: 'same' };
  if (ownersIn(districts, to).length > 0) return { kind: 'taken' };
  const metres = metresBetween(choice.at, to);
  if (metres > FAR && !isConfirmed) return { kind: 'far', metres, to };
  const now = { districts: carried(districts, choice.at, to), added: work.added };
  return { kind: 'moved', work: stepTo(work, now, { ...choice, at: to }) };
}

export function undo(work: Work): Work {
  const last = work.steps.at(-1);
  if (!last) return work;
  return { ...work, ...last, steps: work.steps.slice(0, -1) };
}

const bare = ({ added }: Shown, { districtId, outline }: OutlinedDistrict) =>
  withoutAdded(outline, added.get(districtId));

/** For each border that was ever shown: it is made once for one reading and one set of points. */
const publishedOnes = new WeakMap<OutlinedDistrict, boolean>();
/** Whether the server would keep the published border: it drops one with the same area. */
function isPublished(work: Work, shown: Shown, it: OutlinedDistrict): boolean {
  const before = publishedOnes.get(it);
  if (before !== undefined) return before;
  const [published, joined] = [work.published, work.joined].map((of) => of.get(it.districtId));
  const own = bare(shown, it);
  const result =
    !published ||
    !joined ||
    isSameOutline(own, published) ||
    isSameArea(own, published) ||
    // A saved draft has the points of its neighbours as its own.
    isSameArea(it.outline, joined);
  publishedOnes.set(it, result);
  return result;
}

/** The districts of which a save would store something else than what is stored now. */
export function unsavedIn(work: Work): Districts {
  return work.districts.filter((it, index) => {
    const before = work.saved.districts[index]!;
    if (it === before) return false;
    const [isNow, was] = [isPublished(work, work, it), isPublished(work, work.saved, before)];
    if (isNow || was) return isNow !== was;
    return (
      !isSameOutline(it.outline, before.outline) &&
      !isSameOutline(bare(work, it), bare(work.saved, before))
    );
  });
}
/** The points are not those that were saved, but no border has changed. */
export const changesNoBorder = (work: Work): boolean =>
  unsavedIn(work).length === 0 &&
  work.districts.some((it, index) => {
    const before = work.saved.districts[index]!;
    return it !== before && !isSameOutline(it.outline, before.outline);
  });

const drafts = new WeakMap<Districts, Districts>();
/** Every district that differs from the published map, whoever changed it: a save replaces all. */
export function draftOf(work: Work): Districts {
  const before = drafts.get(work.districts);
  if (before) return before;
  const draft = work.districts.filter((it) => !isPublished(work, work, it));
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
    ...{ districts, added, saved: { districts, added } },
    ...{ steps: [], choice: null, unanswered: [] },
  };
  if (!before) return work;
  const isThere = pointsIn(work, before.districtId, before.part).some((it) =>
    isSamePlace(it, before.at),
  );
  return isThere ? { ...work, choice: before } : work;
}

/** Before the work is sent: its answer may be lost, or come when the page is open no more. */
export function withSent(work: Work): Work {
  const { districts, added, steps, published, unanswered } = work;
  const sent = new Set(draftOf(work));
  const stored = districts.map((it) =>
    sent.has(it) ? it : { ...it, outline: published.get(it.districtId) ?? it.outline },
  );
  return { ...work, unanswered: [...unanswered, { districts, added, steps, stored }] };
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
  const saved = { districts: sent.districts, added: sent.added };
  return {
    ...work,
    ...{ version: data.version, hasDraft: !!data.draft, saved, unanswered: [] },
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

/**
 * Whether the districts are still those that a work began from. What was asked about them before
 * they changed is not done any more.
 */
export const isSameMap = (data: BoundaryDraft, base: string): boolean =>
  data.state !== 'OUT_OF_DATE' && data.base === base;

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
  /** One for all the time that the works belong to one person. */
  #session = Symbol('owner');
  #isOwnerKnown = true;
  /** The questions who is signed in, counted. Answers up to `#answered` do not count any more. */
  #asked = 0;
  #answered = 0;
  #works = new Map<string, { readonly work: Work; readonly name: LocalizedText }>();
  #unsaved: readonly UnsavedCity[] = [];
  #saving = new Map<string, symbol>();
  #left = new Map<string, Outcome>();
  #listeners = new Set<() => void>();

  /** Called with everybody who signs in on this tab. The work of another person goes. */
  claim(ownerId: string): void {
    this.#own(ownerId);
    this.#answered = this.#asked;
  }
  /**
   * Call it before the server is asked who is signed in, and what it returns with the answer. That
   * is false, and changes nothing, when the answer may be about the person before: somebody signed
   * in or out, or a later question was answered, since it was asked.
   */
  askOwner(): (ownerId: string) => boolean {
    this.#asked += 1;
    const question = this.#asked;
    return (ownerId) => {
      if (question <= this.#answered) return false;
      this.#own(ownerId);
      this.#answered = question;
      return true;
    };
  }
  /** Somebody signed in from another tab. Until a new answer nobody knows whose the works are. */
  doubtOwner(): void {
    this.#isOwnerKnown = false;
    this.#answered = this.#asked;
  }
  #own(ownerId: string): void {
    if (this.#owner !== undefined && this.#owner !== ownerId) this.clear();
    this.#owner = ownerId;
    this.#isOwnerKnown = true;
  }
  /**
   * For work that waits for an answer: returns whether the person who began it is still the one
   * who is signed in. Ask after every wait, before anything is sent, kept or said.
   */
  ownership(): () => boolean {
    const own = this.#session;
    return () => this.#isOwnerKnown && this.#session === own;
  }
  clear(): void {
    this.#owner = undefined;
    this.#answered = this.#asked;
    this.#session = Symbol('owner');
    this.#works.clear();
    this.#saving.clear();
    this.#left.clear();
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
  /** Also when the page that began it was left: the one that is opened next must wait too. */
  isSaving = (cityId: string): boolean => this.#saving.has(cityId);
  /** Returns what ends it, and only this one. */
  beginSaving(cityId: string): () => void {
    const own = Symbol(cityId);
    this.#saving.set(cityId, own);
    this.#changed();
    return () => {
      if (this.#saving.get(cityId) !== own) return;
      this.#saving.delete(cityId);
      this.#changed();
    };
  }
  /** What came of a task whose page was left. Nothing while nobody knows who is signed in. */
  left = (cityId: string): Outcome | undefined =>
    this.#isOwnerKnown ? this.#left.get(cityId) : undefined;
  leave(cityId: string, outcome: Outcome): void {
    this.#left.set(cityId, outcome);
    this.#changed();
  }
  /** For the page that says it. Nobody says it again. */
  takeLeft(cityId: string): Outcome | undefined {
    const outcome = this.left(cityId);
    if (!outcome) return undefined;
    this.#left.delete(cityId);
    this.#changed();
    return outcome;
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
