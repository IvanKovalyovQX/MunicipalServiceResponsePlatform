import type { CityStructure } from '@msrp/contracts/internal';
import type { Clock } from '@msrp/service-kit';
import { FRESH_MS, PAUSE_MS } from './city-zones.ts';
import { logError } from './log.ts';

/** The districts, departments and units of a city, hidden and deleted ones included. */
export interface CatalogDirectory {
  structureOf(cityId: string): Promise<CityStructure>;
}

/** A value that is not known yet may be asked for again so often. */
const AGAIN_MS = 60_000;

/** Structures of cities. The last known one is kept while the service runs (D-05). */
export class CityStructures {
  private readonly known = new Map<string, { structure: CityStructure; at: number }>();
  private readonly failedAt = new Map<string, number>();
  private readonly readAgainAt = new Map<string, number>();
  /** By city: requests share a question only about the same one. */
  private readonly asking = new Map<string, Promise<void>>();

  constructor(
    private readonly directory: CatalogDirectory,
    private readonly clock: Clock,
  ) {}

  /** Null while nothing is known. */
  async structureOf(cityId: string): Promise<CityStructure | null> {
    const remembered = this.known.get(cityId);
    if (!remembered || this.now() - remembered.at >= FRESH_MS) await this.ask(cityId);
    return this.known.get(cityId)?.structure ?? null;
  }

  /** Asks whatever the age of the remembered structure. Null while nothing is known. */
  async newestOf(cityId: string): Promise<CityStructure | null> {
    await this.ask(cityId);
    return this.known.get(cityId)?.structure ?? null;
  }

  /**
   * For a value that the remembered structure does not have: it may be new. At most once a minute
   * for each city, however many ask.
   */
  async readAgain(cityId: string): Promise<CityStructure | null> {
    const last = this.readAgainAt.get(cityId);
    const isDue = last === undefined || this.now() - last >= AGAIN_MS;
    if (this.asking.has(cityId)) await this.ask(cityId);
    else if (isDue && !this.isPaused(cityId)) {
      this.readAgainAt.set(cityId, this.now());
      await this.ask(cityId);
    }
    return this.known.get(cityId)?.structure ?? null;
  }

  private now = () => this.clock.now().getTime();

  private isPaused(cityId: string): boolean {
    const failedAt = this.failedAt.get(cityId);
    return failedAt !== undefined && this.now() - failedAt < PAUSE_MS;
  }

  /** Never throws. After a failure nobody asks for a while, so that no answer waits for it. */
  private ask(cityId: string): Promise<void> {
    if (this.isPaused(cityId)) return Promise.resolve();
    const running = this.asking.get(cityId);
    if (running) return running;
    const question = this.read(cityId).finally(() => this.asking.delete(cityId));
    this.asking.set(cityId, question);
    return question;
  }

  private async read(cityId: string): Promise<void> {
    try {
      const structure = await this.directory.structureOf(cityId);
      this.known.set(cityId, { structure, at: this.now() });
      this.failedAt.delete(cityId);
    } catch (error) {
      logError('the districts and departments of a city could not be read', error);
      const now = this.now();
      // A platform admin can name any city: what no longer matters is forgotten.
      for (const [id, at] of this.failedAt) if (now - at >= PAUSE_MS) this.failedAt.delete(id);
      this.failedAt.set(cityId, now);
    }
  }
}
