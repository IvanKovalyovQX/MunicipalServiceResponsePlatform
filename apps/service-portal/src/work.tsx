import type { StaffAccount } from '@msrp/contracts';
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { AccountAction } from './api.ts';
import type { Assignment } from './assignment.ts';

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
}

const NOTHING: Work = { drafts: {} };

export const isUnfinished = ({ drafts, dialog }: Work) =>
  dialog !== undefined || Object.keys(drafts).length > 0;

interface WorkStore {
  readonly work: (staffId: string) => Work;
  readonly update: (staffId: string, change: (work: Work) => Work) => void;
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
  const [state, setState] = useState<{ owner: string; work: Work }>({ owner: '', work: NOTHING });
  const [codes, setCodes] = useState<readonly string[]>();
  const store: WorkStore = {
    work: (staffId) => (state.owner === staffId ? state.work : NOTHING),
    update: (staffId, change) =>
      setState(({ owner, work }) => ({
        owner: staffId,
        work: change(owner === staffId ? work : NOTHING),
      })),
    hasWork: isUnfinished(state.work),
    clear: () => setState({ owner: '', work: NOTHING }),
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
