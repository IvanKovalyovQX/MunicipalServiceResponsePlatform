/* One run: what each stage does, and which reasons it gives. */
import { withPool } from 'backup/test/support/data-d.ts';
import { checkAll } from './checks.ts';
import { makeMainSet, objectOf } from './data.ts';
import { readHistory } from './history.ts';
import { judgeCount, judgeFacts, judgeLogs, judgeMap, judgeReads } from './judge.ts';
import { BUILD, openMaps } from './maps.ts';
import { alone, mixed, timed, type Figures } from './measure.ts';
import type { Stage } from './orchestrate.ts';
import { stagesOf, type Part, type StageName } from './plan.ts';
import { Programs } from './programs.ts';
import { groupsOf, readyReads, type Facts, type ReadyRead } from './reads.ts';
import type { Report } from './report.ts';
import { SpeedSystem } from './system.ts';

/** Without these there is nothing to measure. */
const NEEDED: readonly StageName[] = ['checks', 'preparation', 'restart', 'data'];
type Found = {
  -readonly [
    Key in 'waiting' | 'mainSet' | 'statistics' | 'reads' | 'mix' | 'map' | 'weak'
  ]?: Report[Key];
};

/** What a run is made of, so that a test can put stand-ins in the place of a real system. */
export interface Tools {
  readonly system: SpeedSystem;
  readonly programs: Programs;
  readonly checkAll: typeof checkAll;
  readonly makeMainSet: typeof makeMainSet;
  readonly readHistory: typeof readHistory;
  readonly objectOf: typeof objectOf;
  readonly readyReads: typeof readyReads;
  readonly withPool: typeof withPool;
}
const realTools = (): Tools => ({
  ...{ system: new SpeedSystem(), programs: new Programs() },
  ...{ checkAll, makeMainSet, readHistory, objectOf, readyReads, withPool },
});

export class Run {
  readonly found: Found = {};
  private readonly system: SpeedSystem;
  private readonly programs: Programs;
  private facts?: Facts;
  private ready?: ReadyRead[];

  constructor(
    private readonly part?: Part,
    private readonly tools = realTools(),
  ) {
    this.system = tools.system;
    this.programs = tools.programs;
  }

  private readonly work: Readonly<Record<StageName, () => Promise<readonly string[]>>> = {
    checks: () => this.tools.checkAll(),
    preparation: async () => {
      console.log(`The system of this run: ${this.system.name}`);
      await this.system.build(async () => {
        if (stagesOf(this.part).includes('map')) await this.programs.build(this.system.file(BUILD));
      });
      return [];
    },
    restart: async () => {
      await this.system.restart();
      return [];
    },
    waiting: () => this.waiting(),
    data: async () => {
      await this.system.emptyComplaints();
      await this.system.keepSignedIn();
      const { facts, count } = await this.tools.makeMainSet(this.system);
      this.facts = facts;
      this.found.mainSet = count;
      const { wanted, found, history, seconds } = await this.tools.readHistory(this.system);
      this.found.statistics = { ...found, seconds };
      return [...judgeCount('main set', count), ...judgeFacts(wanted, found, history)];
    },
    reads: () => this.reads(),
    mix: () => this.mix(),
    map: () => this.map(),
  };

  private async readsNow(): Promise<ReadyRead[]> {
    if (!this.facts) throw new Error('there is nothing to read');
    await this.system.keepSignedIn();
    return (this.ready ??= await this.tools.readyReads(this.facts, ({ who, path, check }) => {
      const headers = this.system.headers(who);
      return () => timed(`${this.system.gateway}/api/v1${path}`, { headers }, check);
    }));
  }

  private async waiting() {
    const { source } = this.system.scenario;
    await this.system.keepSignedIn();
    const result = await this.programs.measure<{ complaints: number; figures: Figures[] }>(
      'complaint-moderation-reads.mjs',
      this.system.file('waiting.json'),
      {
        ...{ GATEWAY_URL: this.system.gateway, JUDGED_ONLY: '1' },
        ...{ WEB_ORIGIN: source.env.CITIZEN_WEB_URL, PORTAL_ORIGIN: source.env.SERVICE_PORTAL_URL },
        COMPLAINT_DATABASE_URL: source.env.COMPLAINT_DATABASE_URL,
        OBJECT_ID: (await this.tools.objectOf(this.system)).id,
        STAFF_COOKIES: JSON.stringify({ portalAdmin: this.system.headers('portalAdmin').cookie }),
      },
      this.system.ports,
    );
    this.found.waiting = result;
    const names = ['page 1', 'page 10'].map((it) => `GET /staff/moderation, ${it}`);
    return [...judgeCount('waiting list', result.complaints), ...judgeReads(names, result.figures)];
  }

  private async reads() {
    const variants = (await this.readsNow())
      .filter(({ isOnlyMixed }) => !isOnlyMixed)
      .flatMap((it) => it.variants);
    const figures: Figures[] = [];
    this.found.reads = figures;
    for (const { name, send } of variants) figures.push({ name, ...(await alone(send)) });
    return judgeReads(
      variants.map(({ name }) => name),
      figures,
    );
  }

  private async mix() {
    const ready = await this.readsNow();
    const { postgres } = this.system.scenario.world.parts;
    return this.tools.withPool(postgres.url('postgres'), async (pool) => {
      let connections = 0;
      let isOver = false;
      const count = async () => {
        while (!isOver) {
          const { rows } = await pool.query<{ count: number }>(
            `SELECT count(*)::int AS count FROM pg_stat_activity
             WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()`,
          );
          connections = Math.max(connections, rows[0]?.count ?? 0);
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
      };
      const counting = count();
      // An interruption ends the database first. The error is still reported below.
      counting.catch(() => undefined);
      const { figures, total } = await mixed(groupsOf(ready)).finally(() => (isOver = true));
      await counting;
      this.found.mix = { figures, total, connections };
      const { database, services } = await this.system.logs();
      const names = ready.map(({ name }) => name);
      const none = connections > 0 ? [] : ['mix: the connections were not counted'];
      return [...judgeReads(names, figures, 'mix'), ...none, ...judgeLogs(database, services)];
    });
  }

  private async map() {
    const { system, found } = this;
    const target = {
      ...{ gateway: system.gateway, storage: system.scenario.source.env.S3_ENDPOINT },
      ...{ tilesPort: system.tilesPort, ports: system.ports, file: system.file },
    };
    await openMaps(this.programs, target, (part) => Object.assign(found, part));
    if (!found.map || !found.weak) return ['district map: no result'];
    return [...judgeMap(found.map), ...judgeMap(found.weak, { loads: 1 })];
  }

  stages = (): Stage[] =>
    stagesOf(this.part).map((name) => ({
      ...{ name, isNeeded: NEEDED.includes(name), run: this.work[name] },
    }));

  remove = async () => {
    await this.programs.stop();
    return this.system.remove();
  };
}
