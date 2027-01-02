import type { AdminCity, BoundaryDraft, Position } from '@msrp/contracts';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { AdminApi } from './api.ts';
import { isConflict, mayBeStored, refusalOf, type Refusal } from './boundary.ts';
import { addAfter, joinTo, remove, targetOf, type Target } from './boundary-points.ts';
import {
  afterSave,
  begin,
  changeOf,
  draftOf,
  isTooLarge,
  move,
  settle,
  undo,
  unsavedIn,
  withoutSent,
  withSent,
  type BoundaryWorks,
  type Work,
} from './boundary-work.ts';

export interface Reading {
  readonly data: BoundaryDraft | undefined;
  readonly error: unknown;
}
export interface EditorInput {
  readonly city: AdminCity;
  readonly data: BoundaryDraft;
  readonly api: Pick<AdminApi, 'saveBoundaryDraft'>;
  readonly works: BoundaryWorks;
  readonly reread: () => Promise<Reading>;
  /** The page shows this answer from now on. */
  readonly onAnswer: (answer: BoundaryDraft) => void;
  readonly onSaved: (now: BoundaryDraft) => void;
  /** Something new begins, so what was said about the last save is over. */
  readonly onAct: () => void;
}
/** What happened to a point last, for screen readers. */
export type Event =
  | { readonly kind: 'moved' | 'added'; readonly at: Position }
  | { readonly kind: 'removed' | 'joined' | 'undone' };
/** Why a point stays as it is. */
export type Note = 'taken' | 'noRoom' | 'meet' | 'tooFew' | 'noNear';
export type Question =
  | { readonly kind: 'far'; readonly to: Position; readonly metres: number }
  | { readonly kind: 'join'; readonly target: Target }
  | { readonly kind: 'remove' | 'open' | 'replace' | 'drop' };

/** ADM-02, ADM-11: the unsaved work on the borders of one city, and the way to save it. */
export function useBoundaryEditor(input: EditorInput) {
  const { city, data, api, works, reread, onAnswer, onSaved, onAct } = input;
  const id = data.cityId;
  const kept = useSyncExternalStore(works.subscribe, () => works.read(id));
  const { work, conflict, wasStored } = useMemo(() => settle(data, kept), [data, kept]);
  const unsaved = unsavedIn(work);
  const saving = useSyncExternalStore(works.subscribe, () => works.isSaving(id));
  const [question, setQuestion] = useState<Question>();
  const [refusal, setRefusal] = useState<{ id: number; of: Refusal }>();
  /** Counted, so that each one is read out. */
  const [note, setNote] = useState<{ id: number; of: Note }>();
  const [event, setEvent] = useState<{ id: number; of: Event }>();
  const isLocked = saving || conflict !== undefined;

  const keep = (next: Work) => works.keep(next, city.name);
  useEffect(() => {
    if (!kept || work === kept || works.read(id) !== kept) return;
    works.keep(work, city.name);
    if (wasStored && unsavedIn(work).length === 0) onSaved(data);
  });

  const say = (of: Event) => setEvent((last) => ({ id: (last?.id ?? 0) + 1, of }));
  const refuse = (of: Refusal) => setRefusal((last) => ({ id: (last?.id ?? 0) + 1, of }));
  const object = (of: Note) => setNote((last) => ({ id: (last?.id ?? 0) + 1, of }));
  const forget = () => {
    onAct();
    setRefusal(undefined);
    setNote(undefined);
  };
  /** Another point: what was said about the one before is over. */
  const choose = (next: Work) => {
    setNote(undefined);
    keep(next);
  };
  const done = (next: Work, of: Event): Work => {
    forget();
    keep(next);
    say(of);
    return next;
  };

  const moveTo = (to: Position, isConfirmed = false) => {
    if (isLocked) return;
    const result = move(work, to, isConfirmed);
    if (result.kind === 'taken') object('taken');
    if (result.kind === 'far') setQuestion(result);
    if (result.kind === 'moved') {
      done(result.work, { kind: 'moved', at: result.work.choice!.at });
    }
  };
  const addPoint = (): Work | undefined => {
    if (isLocked || !work.choice) return undefined;
    const result = addAfter(work);
    if (result.kind === 'added') {
      return done(result.work, { kind: 'added', at: result.work.choice!.at });
    }
    object(result.kind);
    return undefined;
  };
  const removePoint = (): Work | undefined => {
    if (isLocked || !work.choice) return undefined;
    const result = remove(work);
    if (result.kind === 'removed') return done(result.work, { kind: 'removed' });
    object(result.kind);
    return undefined;
  };
  const askToJoin = () => {
    if (isLocked || !work.choice) return;
    const target = targetOf(work);
    if (target) setQuestion({ kind: 'join', target });
    else object('noNear');
  };
  const undoStep = (): Work | undefined => {
    if (isLocked || work.steps.length === 0) return undefined;
    return done(undo(work), { kind: 'undone' });
  };

  /** What was refused may be what is stored already: an earlier answer may have been lost. */
  const compare = async (isLast: boolean): Promise<void> => {
    const isOwn = works.ownership();
    const again = await reread();
    if (!isOwn()) return;
    const now = works.read(id);
    // After a failed reading the page says so, and everything is compared when it is read again.
    if (!now || again.error || !again.data) return;
    const settled = settle(again.data, now);
    if (settled.conflict) return;
    keep(settled.work);
    if (unsavedIn(settled.work).length === 0) return onSaved(again.data);
    if (isLast) return refuse({ kind: 'failed' });
    return send(settled.work, settled.work.version, true);
  };
  const send = async (asked: Work, version = asked.version, isLast = false): Promise<void> => {
    const change = { ...changeOf(asked), version };
    if (isTooLarge(change)) return refuse({ kind: 'tooLarge' });
    const marked = withSent(asked);
    const sent = marked.unanswered.at(-1)!;
    keep(marked);
    const isOwn = works.ownership();
    /** Nothing, when a reading has found it stored. */
    const present = () => {
      const now = works.read(id);
      return now?.unanswered.includes(sent) ? now : undefined;
    };
    let answer: BoundaryDraft;
    try {
      answer = await api.saveBoundaryDraft(id, change);
    } catch (failure) {
      if (!isOwn()) return;
      const now = present();
      if (now && !mayBeStored(failure)) keep(withoutSent(now, sent));
      return isConflict(failure) ? compare(isLast) : refuse(refusalOf(failure));
    }
    const now = isOwn() ? present() : undefined;
    if (!now) return;
    onAnswer(answer);
    keep(afterSave(now, sent, answer));
    // The answer about no districts says nothing about overlaps and gaps.
    if (change.districts.length === 0) await reread();
    if (!isOwn()) return;
    onSaved(answer);
  };
  const run = async (task: () => Promise<void>) => {
    setQuestion(undefined);
    forget();
    const end = works.beginSaving(id);
    try {
      await task();
    } finally {
      end();
    }
  };
  const save = () => {
    if (isLocked || unsaved.length === 0) return;
    if (work.hasDraft && draftOf(work).length === 0) return setQuestion({ kind: 'remove' });
    void run(() => send(work));
  };

  const answers = {
    far: (to: Position) => {
      setQuestion(undefined);
      moveTo(to, true);
    },
    /** It may have gone, or a save may run, since it was asked. */
    join: ({ at }: Target) => {
      setQuestion(undefined);
      const joined = isLocked ? undefined : joinTo(work, at);
      if (joined) done(joined, { kind: 'joined' });
    },
    remove: () => void run(() => send(work)),
    replace: () => void run(() => send(work, data.version)),
    open: () =>
      void run(async () => {
        const isOwn = works.ownership();
        const { data: now, error } = await reread();
        if (now && !error && isOwn()) keep(begin(now, work.choice));
      }),
    drop: () => {
      setQuestion(undefined);
      forget();
      keep(begin(data, work.choice));
    },
  };
  return {
    ...{ work, unsaved, conflict, saving, isLocked, question, refusal, note, event },
    ...{
      choose,
      moveTo,
      addPoint,
      removePoint,
      askToJoin,
      undoStep,
      save,
      ask: setQuestion,
      answers,
    },
  };
}
export type Editor = ReturnType<typeof useBoundaryEditor>;
