import type { AdminCity, BoundaryDraft, Position } from '@msrp/contracts';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Refusal } from './boundary.ts';
import type { PublishResult } from './boundary-publication.ts';
import { addAfter, joinTo, remove, targetOf, type Target } from './boundary-points.ts';
import {
  begin,
  draftOf,
  isSameMap,
  move,
  settle,
  undo,
  unsavedIn,
  type BoundaryWorks,
  type Work,
} from './boundary-work.ts';
import {
  openSaved,
  saveWork,
  takeOver,
  type Outcome,
  type Reading,
  type TaskInput,
  type TaskPage,
} from './boundary-tasks.ts';

export interface EditorInput {
  readonly city: AdminCity;
  readonly data: BoundaryDraft;
  readonly api: TaskInput['api'];
  readonly works: BoundaryWorks;
  readonly reread: () => Promise<Reading>;
  /** The page shows this answer from now on. */
  readonly onAnswer: (answer: BoundaryDraft) => void;
  readonly onSaved: (now: Pick<BoundaryDraft, 'state'>) => void;
  /** Borders of the city are published, so nothing can be changed or saved. */
  readonly isPublishing: boolean;
  readonly onDiscarded: (result: Extract<Outcome, { kind: 'discarded' }>['result']) => void;
  /** A publication that somebody else has confirmed may be the reason. */
  readonly onRefused: () => void;
  readonly onNotPublished: (result: PublishResult) => void;
  readonly onFollowed: (outcome: Extract<Outcome, { kind: 'followed' }>) => void;
  readonly stopReading: TaskPage['stopReading'];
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
  const { city, data, api, works, reread, stopReading, onAnswer, onSaved, onDiscarded, onAct } =
    input;
  const { isPublishing, onNotPublished, onFollowed, onRefused } = input;
  const id = data.cityId;
  const kept = useSyncExternalStore(works.subscribe, () => works.read(id));
  const { work, conflict, wasStored } = useMemo(() => settle(data, kept), [data, kept]);
  const unsaved = unsavedIn(work);
  const saving = useSyncExternalStore(works.subscribe, () => works.isSaving(id));
  const [question, setQuestion] = useState<Question & { readonly base: string }>();
  const [refusal, setRefusal] = useState<{ id: number; of: Refusal }>();
  /** Counted, so that each one is read out. */
  const [note, setNote] = useState<{ id: number; of: Note }>();
  const [event, setEvent] = useState<{ id: number; of: Event }>();
  const isBusy = saving || isPublishing;
  const isLocked = isBusy || conflict !== undefined || data.state === 'OUT_OF_DATE';

  const keep = (next: Work) => works.keep(next, city.name);
  useEffect(() => {
    if (!kept || work === kept || works.read(id) !== kept) return;
    works.keep(work, city.name);
    if (!wasStored || unsavedIn(work).length > 0) return;
    setRefusal(undefined);
    onSaved(data);
  });

  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  const say = (of: Event) => setEvent((last) => ({ id: (last?.id ?? 0) + 1, of }));
  const refuse = (of: Refusal) => setRefusal((last) => ({ id: (last?.id ?? 0) + 1, of }));
  const object = (of: Note) => setNote((last) => ({ id: (last?.id ?? 0) + 1, of }));
  const forget = () => {
    onAct();
    setRefusal(undefined);
    setNote(undefined);
  };
  const tell = (outcome: Outcome) => {
    if (outcome.kind === 'saved') onSaved(outcome);
    if (outcome.kind === 'refused') {
      refuse(outcome.refusal);
      onRefused();
    }
    if (outcome.kind === 'discarded') onDiscarded(outcome.result);
    if (outcome.kind === 'notPublished') onNotPublished(outcome.result);
    if (outcome.kind === 'followed') onFollowed(outcome);
  };
  const task: TaskInput = {
    ...{ api, works, city: { id, name: city.name } },
    page: { isOpen: () => isOpen.current, reread, stopReading, onAnswer, tell },
  };
  /** Of a page that was left: this one says it, and looks what is saved now. */
  const left = useSyncExternalStore(works.subscribe, () => works.left(id));
  useEffect(() => {
    const outcome = left && works.takeLeft(id);
    if (!outcome) return;
    void takeOver(task, outcome);
  });
  /** What was said before is over, also when the answer is no. */
  const ask = (next: Question) => {
    forget();
    setQuestion({ ...next, base: work.base });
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
    if (result.kind === 'far') ask(result);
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
    if (target) ask({ kind: 'join', target });
    else object('noNear');
  };
  const undoStep = (): Work | undefined => {
    if (isLocked || work.steps.length === 0) return undefined;
    return done(undo(work), { kind: 'undone' });
  };

  const run = (begun: () => Promise<void>) => {
    setQuestion(undefined);
    // It may have begun since the question was asked. The page says that.
    if (isPublishing) return;
    forget();
    void begun();
  };
  const save = () => {
    if (isLocked || unsaved.length === 0) return;
    if (work.hasDraft && draftOf(work).length === 0) return ask({ kind: 'remove' });
    run(() => saveWork(task, work));
  };

  /** Ends the question. Nothing is done on other districts than it was asked about. */
  const isStillAsked = (): boolean => {
    setQuestion(undefined);
    if (question && isSameMap(data, question.base)) return true;
    // Otherwise the page says already that they have changed.
    if (data.state !== 'OUT_OF_DATE' && !conflict) refuse({ kind: 'mapChanged' });
    return false;
  };
  const answers = {
    far: (to: Position) => {
      if (isStillAsked()) moveTo(to, true);
    },
    /** It may have gone, or a save may run, since it was asked. */
    join: ({ at }: Target) => {
      if (!isStillAsked()) return;
      const joined = isLocked ? undefined : joinTo(work, at);
      if (joined) done(joined, { kind: 'joined' });
    },
    remove: () => run(() => saveWork(task, work)),
    replace: () => run(() => saveWork(task, work, data.version)),
    open: () => run(() => openSaved(task, work.choice)),
    drop: () => {
      setQuestion(undefined);
      forget();
      keep(begin(data, work.choice));
    },
  };
  return {
    ...{ work, unsaved, conflict, saving, isBusy, isLocked, question, refusal, note, event },
    ...{
      choose,
      moveTo,
      addPoint,
      removePoint,
      askToJoin,
      undoStep,
      save,
      ...{ ask, close: () => setQuestion(undefined), forget },
      answers,
    },
  };
}
export type Editor = ReturnType<typeof useBoundaryEditor>;
