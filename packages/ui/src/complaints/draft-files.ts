import type {
  CreateUpload,
  MediaFailure,
  MediaItem,
  MediaKind,
  UnattachedMedia,
  UploadTicket,
} from '@msrp/contracts';
import { ApiError } from '../http.ts';

export type FileState =
  | { readonly status: 'UPLOADING'; readonly percent: number }
  /** `isFull`: the resident has too many unused files. */
  | { readonly status: 'UPLOAD_FAILED'; readonly isFull: boolean }
  /** `isStalled`: it took too long, and nobody asks any more. */
  | { readonly status: 'PROCESSING'; readonly isStalled?: boolean }
  | { readonly status: 'READY'; readonly preview?: string }
  | { readonly status: 'FAILED'; readonly reason: MediaFailure };

/** A photo or video in the form of a new complaint. */
export interface DraftFile {
  readonly key: string;
  /** Known once the server has given permission to upload. */
  readonly id: string | null;
  /** Null when it was uploaded earlier: the server does not keep names. */
  readonly name: string | null;
  readonly kind: MediaKind;
  readonly state: FileState;
}

export interface FilesPort {
  createUpload: (request: CreateUpload, signal: AbortSignal) => Promise<UploadTicket>;
  /** Sends the file to storage. Rejects unless storage has all of it. */
  store: (
    upload: UploadTicket['upload'],
    file: File,
    onProgress: (share: number) => void,
    signal: AbortSignal,
  ) => Promise<void>;
  completeUpload: (id: string, signal: AbortSignal) => Promise<MediaItem>;
  getMedia: (id: string, signal: AbortSignal) => Promise<MediaItem>;
  deleteMedia: (id: string) => Promise<void>;
}

interface Entry {
  view: DraftFile;
  readonly file?: File;
  isStored: boolean;
  work: AbortController;
}

const FIRST_LOOK_MS = 1_500;
const LAST_LOOK_MS = 10_000;
/** How long staff wait for one file before they are asked whether to go on. */
export const GIVE_UP_MS = 10 * 60_000;

function toState({ status, reason, preview }: MediaItem): FileState {
  if (status === 'READY') return { status, ...(preview && { preview: preview.url }) };
  if (status === 'FAILED') return { status, reason: reason ?? 'PROCESSING_FAILED' };
  return { status: 'PROCESSING' };
}

/**
 * The files of one unsent complaint. It lives outside the page, so uploads go on while the
 * resident signs in again. For `useSyncExternalStore`.
 */
export class DraftFiles {
  #entries: Entry[] = [];
  #views: readonly DraftFile[] = [];
  readonly #listeners = new Set<() => void>();
  readonly #deleted = new Set<string>();
  #count = 0;

  constructor(
    private readonly port: FilesPort,
    private readonly cityId: string,
    private readonly wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
    /** Asking about a file stops after this time, until `checkAgain`. */
    private readonly giveUpMs = Infinity,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
  readonly current = (): readonly DraftFile[] => this.#views;

  /** A list that was read before the deletion may still contain it. */
  readonly isDeleted = (id: string): boolean => this.#deleted.has(id);
  /** For an earlier file that was deleted without being added here. */
  readonly noteDeleted = (id: string): void => void this.#deleted.add(id);

  add(files: readonly { readonly file: File; readonly kind: MediaKind }[]): void {
    for (const { file, kind } of files) {
      const entry = this.#push({ id: null, name: file.name, kind, state: start }, file);
      void this.#upload(entry);
    }
  }

  /** A file that was uploaded before and belongs to no complaint. */
  addEarlier(item: UnattachedMedia): void {
    const { id, kind } = item;
    if (this.#entries.some(({ view }) => view.id === id)) return;
    const entry = this.#push({ id, name: null, kind, state: toState(item) });
    if (entry.view.state.status === 'PROCESSING') void this.#watch(entry);
  }

  /** Also from the server. If that fails, the file is deleted there within a day. */
  remove(key: string): void {
    const entry = this.#entries.find(({ view }) => view.key === key);
    if (!entry) return;
    this.#entries = this.#entries.filter((other) => other !== entry);
    this.#changed();
    this.#drop(entry);
  }

  retry(key: string): void {
    const entry = this.#entries.find(({ view }) => view.key === key);
    if (entry?.view.state.status !== 'UPLOAD_FAILED') return;
    entry.work = new AbortController();
    this.#set(entry, { state: start });
    void this.#upload(entry);
  }

  /** Asks once more about a file that took too long. */
  checkAgain(key: string): void {
    const entry = this.#entries.find(({ view }) => view.key === key);
    if (entry?.view.state.status !== 'PROCESSING' || !entry.view.state.isStalled) return;
    this.#set(entry, { state: { status: 'PROCESSING' } });
    void this.#watch(entry, 0);
  }

  /** The complaint is sent or discarded. What is uploaded stays on the server. */
  dispose(): void {
    for (const { work } of this.#entries) work.abort();
    this.#entries = [];
    this.#changed();
  }

  #push(view: Omit<DraftFile, 'key'>, file?: File): Entry {
    const key = String(++this.#count);
    const work = new AbortController();
    const entry: Entry = { view: { key, ...view }, file, isStored: false, work };
    this.#entries = [...this.#entries, entry];
    this.#changed();
    return entry;
  }

  #drop({ view: { id }, work }: Entry): void {
    work.abort();
    if (id) this.#delete(id);
  }

  #delete(id: string): void {
    this.#deleted.add(id);
    this.port.deleteMedia(id).catch(() => undefined);
  }

  async #upload(entry: Entry): Promise<void> {
    const { file, view } = entry;
    if (!file) return;
    const { signal } = entry.work;
    try {
      let { id } = entry.view;
      if (!id || !entry.isStored) {
        // The form of the first permission may have expired or been used.
        if (id) this.#delete(id);
        const request = { kind: view.kind, size: file.size, cityId: this.cityId };
        const ticket = await this.port.createUpload(request, signal);
        id = ticket.id;
        if (signal.aborted) return this.#delete(id);
        this.#set(entry, { id });
        const onProgress = (share: number) => {
          if (signal.aborted) return;
          const percent = Math.min(100, Math.floor(share * 100));
          this.#set(entry, { state: { status: 'UPLOADING', percent } });
        };
        await this.port.store(ticket.upload, file, onProgress, signal);
        entry.isStored = true;
      }
      const item = await this.port.completeUpload(id, signal);
      if (signal.aborted) return;
      this.#set(entry, { state: toState(item) });
    } catch (error) {
      if (signal.aborted) return;
      this.#set(entry, { state: failureOf(error) });
      return;
    }
    if (entry.view.state.status === 'PROCESSING') await this.#watch(entry);
  }

  /** Asks until the file is ready or refused. Sending the complaint does not wait for it (D-02). */
  async #watch(entry: Entry, first = FIRST_LOOK_MS): Promise<void> {
    const { signal } = entry.work;
    const endsAt = performance.now() + this.giveUpMs;
    for (
      let pause = first;
      ;
      pause = Math.min(Math.max(pause, FIRST_LOOK_MS) * 1.3, LAST_LOOK_MS)
    ) {
      await this.wait(pause);
      if (signal.aborted || !entry.view.id) return;
      if (performance.now() >= endsAt) {
        return this.#set(entry, { state: { status: 'PROCESSING', isStalled: true } });
      }
      try {
        const state = toState(await this.port.getMedia(entry.view.id, signal));
        if (signal.aborted) return;
        if (state.status !== 'PROCESSING') return this.#set(entry, { state });
      } catch (error) {
        // Removed in another window: sending will say so and name the file.
        if (error instanceof ApiError && error.status === 404) {
          // Closing waits for every file, so staff must be able to ask again.
          if (this.giveUpMs !== Infinity) {
            this.#set(entry, { state: { status: 'PROCESSING', isStalled: true } });
          }
          return;
        }
      }
    }
  }

  #set(entry: Entry, change: Partial<DraftFile>): void {
    entry.view = { ...entry.view, ...change };
    this.#changed();
  }

  #changed(): void {
    this.#views = this.#entries.map(({ view }) => view);
    for (const listener of this.#listeners) listener();
  }
}

const start: FileState = { status: 'UPLOADING', percent: 0 };

function failureOf(error: unknown): FileState {
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'MEDIA_LIMIT_EXCEEDED') return { status: 'FAILED', reason: 'TOO_LARGE' };
  return { status: 'UPLOAD_FAILED', isFull: code === 'RATE_LIMITED' };
}
