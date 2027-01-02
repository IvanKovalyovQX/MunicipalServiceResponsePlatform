import type { AdminCity, BoundaryDraft, Position } from '@msrp/contracts';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { AdminApi } from './api.ts';
import { isConflict, mayBeStored, refusalOf, type Refusal } from './boundary.ts';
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
export type Event = { readonly kind: 'moved'; readonly at: Position } | { readonly kind: 'undone' };
export type Question =
  | { readonly kind: 'far'; readonly to: Position; readonly metres: number }
  | { readonly kind: 'remove' | 'open' | 'replace' | 'drop' };

/** ADM-02, ADM-11: the unsaved work on the borders of one city, and the way to save it. */
export function useBoundaryEditor(input: EditorInput) {
  const { city, data, api, works, reread, onAnswer, onSaved, onAct } = input;
  const id = data.cityId;
  const kept = useSyncExternalStore(works.subscribe, () => works.read(id));
  const { work, conflict, wasStored } = useMemo(() => settle(data, kept), [data, kept]);
  const unsaved = unsavedIn(work);
  const [saving, setSaving] = useState(false);
  const [question, setQuestion] = useState<Question>();
  const [refusal, setRefusal] = useState<{ id: number; of: Refusal }>();
  /** Counts the moves onto another point, so that each one is read out. */
  const [taken, setTaken] = useState(0);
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
  const forget = () => {
    onAct();
    setRefusal(undefined);
    setTaken(0);
  };

  const moveTo = (to: Position, isConfirmed = false) => {
    if (isLocked) return;
    const result = move(work, to, isConfirmed);
    if (result.kind === 'taken') setTaken((count) => count + 1);
    if (result.kind === 'far') setQuestion(result);
    if (result.kind !== 'moved') return;
    forget();
    keep(result.work);
    say({ kind: 'moved', at: result.work.choice!.at });
  };
  const undoStep = (): Work | undefined => {
    if (isLocked || work.steps.length === 0) return undefined;
    const before = undo(work);
    forget();
    keep(before);
    say({ kind: 'undone' });
    return before;
  };

  /** What was refused may be what is stored already: an earlier answer may have been lost. */
  const compare = async (isLast: boolean): Promise<void> => {
    const again = await reread();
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
    /** Nothing, when somebody else has signed in or a reading has found it stored. */
    const present = () => {
      const now = works.read(id);
      return now?.unanswered.includes(sent) ? now : undefined;
    };
    let answer: BoundaryDraft;
    try {
      answer = await api.saveBoundaryDraft(id, change);
    } catch (failure) {
      const now = present();
      if (now && !mayBeStored(failure)) keep(withoutSent(now, sent));
      return isConflict(failure) ? compare(isLast) : refuse(refusalOf(failure));
    }
    const now = present();
    if (!now) return;
    onAnswer(answer);
    keep(afterSave(now, sent, answer));
    // The answer about no districts says nothing about overlaps and gaps.
    if (change.districts.length === 0) await reread();
    onSaved(answer);
  };
  const run = async (task: () => Promise<void>) => {
    setQuestion(undefined);
    forget();
    setSaving(true);
    await task();
    setSaving(false);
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
    remove: () => void run(() => send(work)),
    replace: () => void run(() => send(work, data.version)),
    open: () =>
      void run(async () => {
        const { data: now, error } = await reread();
        if (now && !error) keep(begin(now, work.choice));
      }),
    drop: () => {
      setQuestion(undefined);
      forget();
      keep(begin(data, work.choice));
    },
  };
  return {
    ...{ work, unsaved, conflict, saving, isLocked, question, refusal, taken, event },
    ...{ keep, moveTo, undoStep, save, ask: setQuestion, answers },
  };
}
export type Editor = ReturnType<typeof useBoundaryEditor>;
