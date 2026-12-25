/** An unfinished reopening. Only in the memory of the page. */
export interface ReopenDraft {
  readonly reason: string;
  readonly isSending?: boolean;
  /**
   * It is unknown whether the request with this version was saved. Sent again with the same one,
   * the server recognises it (CMP-09).
   */
  readonly sentVersion?: number;
}

let owner = '';
let known: Readonly<Record<string, ReopenDraft>> = {};
const listeners = new Set<() => void>();
const publish = (next: typeof known) => {
  known = next;
  for (const listener of listeners) listener();
};

/** By complaint, so that the text is still there after signing in again. */
export const reopenDrafts = {
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Nobody ever sees the text of somebody else. */
  find: (ownerId: string, id: string): ReopenDraft | undefined =>
    owner === ownerId ? known[id] : undefined,
  open: (ownerId: string, id: string): void => {
    const own = owner === ownerId ? known : {};
    owner = ownerId;
    publish({ ...own, [id]: { reason: '' } });
  },
  /** A late answer changes nothing once the draft is over. */
  change: (ownerId: string, id: string, change: Partial<ReopenDraft>): void => {
    const draft = reopenDrafts.find(ownerId, id);
    if (draft) publish({ ...known, [id]: { ...draft, ...change } });
  },
  end: (ownerId: string, id: string): void => {
    if (!reopenDrafts.find(ownerId, id)) return;
    publish(Object.fromEntries(Object.entries(known).filter(([other]) => other !== id)));
  },
  clear: (): void => publish({}),
};
