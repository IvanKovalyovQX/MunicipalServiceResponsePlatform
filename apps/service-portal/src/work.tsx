import type { StaffAccount } from '@msrp/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AccountAction } from './api.ts';
import type { Assignment } from './assignment.ts';
import { formsOf, isUnsent, type ComplaintDraft } from './complaints/action-form.ts';
import { isDecisionUnsent, type DecisionDraft } from './moderation/decision.ts';

/** An approver's unfinished decision. */
export interface RequestDraft {
  readonly open: boolean;
  readonly assignment: Assignment;
  readonly rejecting: boolean;
  readonly reason: string;
}

export type StaffDialog = { readonly id: StaffAccount['id'] } & (
  { readonly action: AccountAction } | { readonly action: 'role'; readonly assignment: Assignment }
);

export interface Work {
  readonly drafts: Readonly<Record<string, RequestDraft>>;
  readonly dialog?: StaffDialog;
  /** Unfinished actions, by complaint. */
  readonly complaints: Readonly<Record<string, ComplaintDraft>>;
  /** Unfinished decisions about what the public sees, by complaint. */
  readonly decisions: Readonly<Record<string, DecisionDraft>>;
}

const NOTHING: Work = { drafts: {}, complaints: {}, decisions: {} };

interface OwnedWork {
  readonly owner: string;
  readonly work: Work;
}
const NOBODYS: OwnedWork = { owner: '', work: NOTHING };

/** The work belongs to one staff member. Another person who signs in here starts with nothing. */
export const workOf = ({ owner, work }: OwnedWork, staffId: string): Work =>
  owner === staffId ? work : NOTHING;
export const updated = (
  state: OwnedWork,
  staffId: string,
  change: (work: Work) => Work,
): OwnedWork => ({ owner: staffId, work: change(workOf(state, staffId)) });
export const settled = (
  state: OwnedWork,
  staffId: string,
  change: (work: Work) => Work,
): OwnedWork => (state.owner === staffId ? { owner: staffId, work: change(state.work) } : state);
export const claimed = (state: OwnedWork, staffId: string): OwnedWork =>
  state.owner === staffId || state.owner === '' ? state : NOBODYS;

/** An answer closes the window that asked, and not one that was opened after it. */
export const withoutDialog =
  ({ id, action }: StaffDialog) =>
  (work: Work): Work =>
    work.dialog?.id === id && work.dialog.action === action ? { ...work, dialog: undefined } : work;

const filesOf = ({ complaints }: Work) =>
  Object.values(complaints).flatMap((draft) =>
    formsOf(draft).flatMap(([, { files }]) => files ?? []),
  );
/** IDs of the files in all unfinished closings. */
export const filesIn = (work: Work): ReadonlySet<string | null> =>
  new Set(filesOf(work).flatMap((files) => files.current().map(({ id }) => id)));
const hasUnsent = ({ complaints, decisions }: Work) =>
  Object.values(complaints).some(isUnsent) || Object.values(decisions).some(isDecisionUnsent);

export const isUnfinished = (work: Work) =>
  work.dialog !== undefined || Object.keys(work.drafts).length > 0 || hasUnsent(work);

interface WorkStore {
  readonly work: (staffId: string) => Work;
  readonly update: (staffId: string, change: (work: Work) => Work) => void;
  /** For a late answer: changes nothing once the work belongs to somebody else. */
  readonly settle: (staffId: string, change: (work: Work) => Work) => void;
  /** Called when a person has signed in: work of anybody else ends here. */
  readonly claim: (staffId: string) => void;
  readonly clear: () => void;
  /** Something unfinished waits for its owner to sign in again. */
  readonly hasWork: boolean;
  /** Recovery codes between the two setup pages. They are never written to storage. */
  readonly codes: readonly string[] | undefined;
  readonly setCodes: (codes: readonly string[] | undefined) => void;
}

const WorkContext = createContext<WorkStore | null>(null);

/**
 * Lives above the pages, so an ended session does not lose unfinished work. The work belongs to one
 * staff member: another person who signs in here starts with nothing.
 */
export function WorkProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OwnedWork>(NOBODYS);
  const [codes, setCodes] = useState<readonly string[]>();
  const present = useRef(state.work);
  useEffect(() => {
    const kept = new Set(filesOf(state.work));
    // Sent, cancelled or of another person: nothing asks about these files any more.
    for (const files of filesOf(present.current)) if (!kept.has(files)) files.dispose();
    present.current = state.work;
  }, [state.work]);
  useEffect(() => {
    // Nothing is stored in the browser, so leaving the page would lose it.
    const warn = (event: BeforeUnloadEvent) => {
      if (hasUnsent(present.current)) event.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);
  const claim = useCallback(
    (staffId: string) => setState((current) => claimed(current, staffId)),
    [],
  );
  const store: WorkStore = {
    work: (staffId) => workOf(state, staffId),
    update: (staffId, change) => setState((current) => updated(current, staffId, change)),
    settle: (staffId, change) => setState((current) => settled(current, staffId, change)),
    claim,
    hasWork: isUnfinished(state.work),
    clear: () => setState(NOBODYS),
    codes,
    setCodes,
  };
  return <WorkContext value={store}>{children}</WorkContext>;
}

export function useWork(): WorkStore {
  const store = useContext(WorkContext);
  if (!store) throw new Error('WorkProvider is missing');
  return store;
}
