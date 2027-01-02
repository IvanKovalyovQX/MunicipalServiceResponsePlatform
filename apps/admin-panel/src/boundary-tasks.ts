import type {
  BoundaryDraft,
  CityBoundaryPublication,
  ConfirmBoundaryDraft,
  LocalizedText,
} from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import type { AdminApi } from './api.ts';
import {
  isChanged,
  isConflict,
  mayBeStored,
  refusalOf,
  resultOf,
  type DiscardResult,
  type Refusal,
} from './boundary.ts';
import type { WantedFollow } from './boundary-follow.ts';
import { publishResultOf, type PublishResult } from './boundary-publication.ts';
import { TASK_LIMIT_MS } from './in-time.ts';
import {
  afterSave,
  begin,
  changeOf,
  isTooLarge,
  settle,
  unsavedIn,
  withoutSent,
  withSent,
  type BoundaryWorks,
  type Work,
} from './boundary-work.ts';

export { TASK_LIMIT_MS } from './in-time.ts';

export interface Reading {
  readonly data: BoundaryDraft | undefined;
  readonly error: unknown;
}
/** What came of a save or a discard, for the page that is open when it ends. */
export type Outcome =
  | { readonly kind: 'saved'; readonly state: BoundaryDraft['state'] }
  | { readonly kind: 'refused'; readonly refusal: Refusal }
  | { readonly kind: 'discarded'; readonly result: DiscardResult | 'noAnswer' | Failed }
  | { readonly kind: 'notPublished'; readonly result: PublishResult }
  | {
      readonly kind: 'followed';
      readonly result: FollowResult;
      readonly name: LocalizedText;
    }
  /** Nobody has looked yet what is saved now. The page that reads it shows that. */
  | { readonly kind: 'notDiscarded' | 'notSaved' };
/** What came of asking that a district follows OpenStreetMap, or of taking that back. */
export type FollowResult = 'done' | 'withdrawn' | PublishResult;
export interface Failed {
  readonly failure: unknown;
}

/** The page that began it. */
export interface TaskPage {
  readonly isOpen: () => boolean;
  readonly reread: () => Promise<Reading>;
  /** The time is over. When that leaves nothing to show, the page says that the reading failed. */
  readonly stopReading: (isFailure: boolean) => void;
  /** The page shows this answer from now on. */
  readonly onAnswer: (answer: BoundaryDraft) => void;
  readonly tell: (outcome: Outcome) => void;
}
export interface TaskInput {
  readonly api: Pick<AdminApi, 'saveBoundaryDraft' | 'discardBoundaryDraft'>;
  readonly works: BoundaryWorks;
  readonly city: { readonly id: string; readonly name: LocalizedText };
  readonly page: TaskPage;
}
/** Ask after every wait: whether the time is not over and the same person is still signed in. */
type IsLive = () => boolean;

/**
 * One task of a city, which is locked meanwhile. Its outcome is told once: by the page that began
 * it or, when that was left, by the one that is open next.
 */
async function run(
  { works, city, page }: Omit<TaskInput, 'api'>,
  work: (isLive: IsLive) => Promise<Outcome | undefined>,
  late: Outcome | undefined,
): Promise<void> {
  const isOwn = works.ownership();
  const end = works.beginSaving(city.id);
  let isOver = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<Outcome | undefined>((resolve) => {
    timer = setTimeout(() => {
      isOver = true;
      if (isOwn() && page.isOpen()) page.stopReading(late === undefined);
      resolve(late);
    }, TASK_LIMIT_MS);
  });
  try {
    const outcome = await Promise.race([work(() => !isOver && isOwn()), tooLate]);
    if (!outcome || !isOwn()) return;
    if (page.isOpen()) page.tell(outcome);
    else works.leave(city.id, outcome);
  } finally {
    clearTimeout(timer);
    end();
  }
}

/** Saves the work that stands on the page. `version` is that of the draft that it replaces. */
export function saveWork(input: TaskInput, asked: Work, version = asked.version): Promise<void> {
  const { api, works, city, page } = input;
  const keep = (next: Work) => works.keep(next, city.name);
  const refused = (refusal: Refusal): Outcome => ({ kind: 'refused', refusal });

  /** What was refused may be what is stored already: an earlier answer may have been lost. */
  const compare = async (isLive: IsLive, isLast: boolean): Promise<Outcome | undefined> => {
    if (!page.isOpen()) return { kind: 'notSaved' };
    const again = await page.reread();
    if (!isLive()) return undefined;
    if (!page.isOpen()) return { kind: 'notSaved' };
    const now = works.read(city.id);
    // After a failed reading the page says so, and everything is compared when it is read again.
    if (!now || again.error || !again.data) return undefined;
    const settled = settle(again.data, now);
    if (settled.conflict) return undefined;
    keep(settled.work);
    if (unsavedIn(settled.work).length === 0) return { kind: 'saved', state: again.data.state };
    if (isLast) return refused({ kind: 'failed' });
    return send(isLive, settled.work, settled.work.version, true);
  };
  const send = async (
    isLive: IsLive,
    from: Work,
    version: number,
    isLast = false,
  ): Promise<Outcome | undefined> => {
    const change = { ...changeOf(from), version };
    if (isTooLarge(change)) return refused({ kind: 'tooLarge' });
    const marked = withSent(from);
    const sent = marked.unanswered.at(-1)!;
    keep(marked);
    /** Nothing, when a reading has found it stored. */
    const present = () => {
      const now = works.read(city.id);
      return now?.unanswered.includes(sent) ? now : undefined;
    };
    let answer: BoundaryDraft;
    try {
      answer = await api.saveBoundaryDraft(city.id, change);
    } catch (failure) {
      if (!isLive()) return undefined;
      const now = present();
      if (now && !mayBeStored(failure)) keep(withoutSent(now, sent));
      return isConflict(failure) ? compare(isLive, isLast) : refused(refusalOf(failure));
    }
    if (!isLive() || !present()) return undefined;
    // The answer about no districts says nothing about overlaps and gaps.
    if (change.districts.length === 0 && page.isOpen()) {
      const again = await page.reread();
      if (!isLive()) return undefined;
      const now = present();
      if (!now) return undefined;
      if (again.data && !again.error) {
        const settled = settle(again.data, now);
        if (!settled.conflict) keep(settled.work);
        return { kind: 'saved', state: answer.state };
      }
    }
    page.onAnswer(answer);
    keep(afterSave(present()!, sent, answer));
    return { kind: 'saved', state: answer.state };
  };
  return run(input, (isLive) => send(isLive, asked, version), refused({ kind: 'noAnswer' }));
}

/** For the page that is open after another one was left: it says what came of it, and looks. */
export async function takeOver(
  { works, city, page }: Pick<TaskInput, 'works' | 'city' | 'page'>,
  outcome: Outcome,
): Promise<void> {
  const isOwn = works.ownership();
  page.tell(outcome);
  const { data, error } = await page.reread();
  if (outcome.kind === 'notDiscarded') {
    const result = resultOf(true, error ? undefined : data);
    if (!result || !isOwn()) return;
    const found: Outcome = { kind: 'discarded', result };
    if (page.isOpen()) page.tell(found);
    else works.leave(city.id, found);
    return;
  }
  const now = works.read(city.id);
  if (outcome.kind !== 'notSaved' || !isOwn() || !now || !data || error) return;
  const { work, conflict } = settle(data, now);
  // Otherwise the page shows that it was stored before, or what stands in its way.
  if (conflict || unsavedIn(work).length === 0) return;
  const refused: Outcome = { kind: 'refused', refusal: { kind: 'failed' } };
  if (page.isOpen()) page.tell(refused);
  else works.leave(city.id, refused);
}

/** Instead of the unsaved work. Without an answer that stays, and the page says what is wrong. */
export function openSaved(input: TaskInput, choice: Work['choice']): Promise<void> {
  const { works, city, page } = input;
  return run(
    input,
    async (isLive) => {
      const { data, error } = await page.reread();
      if (data && !error && isLive()) works.keep(begin(data, choice), city.name);
      return undefined;
    },
    undefined,
  );
}

/** Rejects when the window that asked can show what is wrong. */
export function discardSaved(
  input: TaskInput,
  seen: Pick<BoundaryDraft, 'version' | 'base'>,
): Promise<void> {
  const { api, works, city, page } = input;
  return run(
    input,
    async (isLive) => {
      let wasRefused = false;
      try {
        await api.discardBoundaryDraft(city.id, seen);
      } catch (failure) {
        if (!isLive()) return undefined;
        if (!page.isOpen() && !isChanged(failure)) {
          const result = failure instanceof ApiError ? { failure } : 'noAnswer';
          return { kind: 'discarded', result };
        }
        if (!page.isOpen()) return { kind: 'notDiscarded' };
        if (!isChanged(failure)) throw failure;
        wasRefused = true;
      }
      if (!isLive()) return undefined;
      if (!wasRefused) works.drop(city.id);
      if (!page.isOpen()) {
        return wasRefused ? { kind: 'notDiscarded' } : { kind: 'discarded', result: 'done' };
      }
      // The answer of a discard says nothing about overlaps and gaps.
      const again = await page.reread();
      const result = resultOf(wasRefused, again.error ? undefined : again.data);
      return isLive() && result ? { kind: 'discarded', result } : undefined;
    },
    { kind: 'discarded', result: 'noAnswer' },
  );
}

export interface PublishInput extends Omit<TaskInput, 'api'> {
  readonly api: Pick<AdminApi, 'publishBoundaryDraft'>;
  /** Of the person who saw what is confirmed. */
  readonly isOwn: () => boolean;
  /** The state of the publication that has begun. The city stays locked until it is shown. */
  readonly onConfirmed: (state: CityBoundaryPublication) => Promise<void>;
}

/** One request. Without an answer nobody knows whether the draft is published, so it is not sent again. */
export function publishDraft(input: PublishInput, wanted: ConfirmBoundaryDraft): Promise<void> {
  const { api, city, page, isOwn, onConfirmed } = input;
  return run(
    input,
    async (isLive) => {
      if (!isLive() || !isOwn()) return undefined;
      try {
        const state = await api.publishBoundaryDraft(city.id, wanted);
        if (isLive() && page.isOpen()) await onConfirmed(state);
        return undefined;
      } catch (failure) {
        return { kind: 'notPublished', result: publishResultOf(failure) };
      }
    },
    { kind: 'notPublished', result: 'noAnswer' },
  );
}

export interface FollowInput extends Omit<TaskInput, 'api'> {
  readonly api: Pick<AdminApi, 'followOpenStreetMap'>;
  /** Of the person who saw what is asked for. */
  readonly isOwn: () => boolean;
}

/** ADM-04: one request. Without an answer nobody knows what is stored, so it is not sent again. */
export function followOsm(input: FollowInput, wanted: WantedFollow): Promise<void> {
  const { api, city, isOwn } = input;
  const { districtId, name, follow, version } = wanted;
  const followed = (result: FollowResult): Outcome => ({ kind: 'followed', result, name });
  return run(
    input,
    async (isLive) => {
      if (!isLive() || !isOwn()) return undefined;
      try {
        await api.followOpenStreetMap(city.id, districtId, { follow, version });
        return followed(follow ? 'done' : 'withdrawn');
      } catch (failure) {
        return followed(publishResultOf(failure));
      }
    },
    followed('noAnswer'),
  );
}
