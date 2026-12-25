import { DraftFiles, type FilesPort, type ReportValue } from '@msrp/ui/complaints';

const EMPTY: ReportValue = { categoryId: '', description: '' };

/** A complaint that is not sent yet. Only in the memory of the page (DF-25). */
export class ReportDraft {
  /** The same for every attempt to send it (CMP-09). */
  readonly key = crypto.randomUUID();
  readonly files: DraftFiles;
  #value = EMPTY;
  #hasEnded = false;
  readonly #listeners = new Set<() => void>();

  constructor(
    readonly ownerId: string,
    readonly objectId: string,
    cityId: string,
    port: FilesPort,
  ) {
    this.files = new DraftFiles(port, cityId);
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
  readonly current = (): ReportValue => this.#value;
  /** Sent or discarded: an answer that arrives later concerns nobody. */
  readonly hasEnded = (): boolean => this.#hasEnded;

  change(change: Partial<ReportValue>): void {
    this.#value = { ...this.#value, ...change };
    for (const listener of this.#listeners) listener();
  }

  /** Something would be lost. A chosen category alone is not worth a question. */
  isTouched(): boolean {
    return this.#value.description.trim() !== '' || this.files.current().length > 0;
  }

  /** Sent or discarded. */
  end(): void {
    this.#hasEnded = true;
    this.files.dispose();
    this.change(EMPTY);
  }
}

let current: ReportDraft | null = null;

/** One draft at a time, so that it is still there after signing in again. */
export const drafts = {
  /** The draft about this object, whoever wrote it. */
  find: (objectId: string): ReportDraft | null => (current?.objectId === objectId ? current : null),

  /** The draft of this resident, or a new one. That of somebody else is never shown. */
  open(ownerId: string, objectId: string, cityId: string, port: FilesPort): ReportDraft {
    if (current?.ownerId !== ownerId || current.objectId !== objectId) {
      current?.end();
      current = new ReportDraft(ownerId, objectId, cityId, port);
    }
    return current;
  },

  clear(): void {
    current?.end();
    current = null;
  },
};
