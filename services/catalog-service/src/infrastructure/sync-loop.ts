import type { Clock } from '@msrp/service-kit';
import type { CatalogReader, PublishedCities, WriterLock } from '../application/catalog.ts';
import { synchronise } from '../application/synchronise.ts';

export interface SyncOptions {
  readonly published: PublishedCities;
  readonly lock: WriterLock;
  readonly reader: CatalogReader;
  readonly clock: Clock;
  readonly everySeconds: number;
  /** Until the first success, also when another instance has it. */
  readonly retrySeconds: number;
  readonly write?: (line: string) => void;
}

/** Runs now and then regularly. The next wait starts when a run has ended, so none overlaps. */
export class SyncLoop {
  private timer: NodeJS.Timeout | undefined;
  private isStopped = false;

  constructor(private readonly options: SyncOptions) {}

  start(): void {
    void this.run();
  }

  stop(): void {
    this.isStopped = true;
    clearTimeout(this.timer);
  }

  private async run(): Promise<void> {
    const { published, lock, reader, clock, everySeconds, retrySeconds } = this.options;
    const { write = console.log } = this.options;
    const outcome = await synchronise(published, lock, clock);
    write(JSON.stringify({ service: 'catalog-service', event: 'synchronisation', ...outcome }));
    const isReady = await reader.isReady().catch(() => false);
    if (this.isStopped) return;
    this.timer = setTimeout(() => void this.run(), (isReady ? everySeconds : retrySeconds) * 1000);
  }
}
