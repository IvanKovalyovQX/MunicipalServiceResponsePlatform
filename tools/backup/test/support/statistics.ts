import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { HistoryStandIn, readerSettings, TOKEN } from 'analytics-service/test-history';
import { until } from './containers.ts';
import type { DataD } from './data-d.ts';
import { assertOwnTargets } from './targets.ts';
import type { Case, Target, World } from './world.ts';

const SERVICE = fileURLToPath(new URL('../../../../services/analytics-service', import.meta.url));

/** The complaints C1 to C5 of the criteria: two of "D" and three more. */
export interface DataF {
  readonly c1: string;
  readonly c2: string;
  readonly c3: string;
  readonly c4: string;
  readonly c5: string;
}

/** `it` has a copy of "D" and gets the work that makes it "F": 5 complaints, 3 closings. */
export async function addF({ data, world }: Case): Promise<DataF> {
  const [c2, c4, c5] = [
    await data.submit(100_003, 'Taken'),
    await data.submit(100_004, 'Closed twice'),
    await data.submit(100_005, 'Rejected'),
  ];
  await data.take(c2);
  await data.close(c4);
  await data.reopen(c4);
  await data.close(c4);
  await data.reject(c5);
  return { c1: world.d.open, c2, c3: world.d.closed, c4, c5 };
}
export const factsOfF = ({ c1, c2, c3, c4, c5 }: DataF) =>
  [
    [c1, 'OPEN'],
    [c2, 'IN_PROGRESS'],
    [c3, 'CLOSED'],
    [c4, 'CLOSED'],
    [c5, 'REJECTED'],
  ]
    .map(([id, state]) => ({ id, state }))
    .sort((one, other) => ((one.id ?? '') < (other.id ?? '') ? -1 : 1));

type Sql = (database: 'analytics', text: string) => Promise<unknown[]>;
/** What `analytics-service` knows. */
export async function factsIn(sql: Sql) {
  const count = async (table: string) =>
    ((await sql('analytics', `SELECT count(*)::int AS n FROM ${table}`)) as { n: number }[])[0]?.n;
  const [history] = (await sql(
    'analytics',
    'SELECT completed_at IS NOT NULL AS "isComplete", last_read_at IS NOT NULL AS "isRead" FROM history_state',
  )) as { isComplete: boolean; isRead: boolean }[];
  return {
    complaints: await sql(
      'analytics',
      'SELECT complaint_id AS id, state FROM complaint_fact ORDER BY complaint_id',
    ),
    closings: await count('complaint_closing'),
    events: await count('processed_event'),
    ...history,
  };
}
export const NO_FACTS = {
  ...{ complaints: [], closings: 0, events: 0, isComplete: false, isRead: false },
};

/** The program of `analytics-service` beside one system. The history has the events of its outbox. */
export class StatisticsService {
  readonly history = new HistoryStandIn();
  output = '';
  private readonly children = new Set<ChildProcess>();

  private constructor(
    private readonly world: World,
    private readonly data: DataD,
  ) {}

  static async beside({ world, data }: Case): Promise<StatisticsService> {
    const service = new StatisticsService(world, data);
    await service.history.up();
    world.ports.add(Number(new URL(service.history.url).port));
    const rows = (await data.sql(
      'complaint',
      `SELECT id AS "eventId", type, occurred_at AS "occurredAt",
         correlation_id AS "correlationId", payload AS data FROM outbox`,
    )) as { eventId: string; occurredAt: Date }[];
    service.history.events = rows.map((it) => ({
      ...it,
      occurredAt: it.occurredAt.toISOString(),
    }));
    return service;
  }

  private run(file: string, more: Record<string, string | undefined> = {}): ChildProcess {
    const env = {
      ANALYTICS_DATABASE_URL: this.data.urls.analytics,
      COMPLAINT_SERVICE_URL: this.history.url,
      COMPLAINT_ANALYTICS_TOKEN: TOKEN,
      ...readerSettings(this.history.url),
      ...more,
    };
    assertOwnTargets(env, this.world.ports);
    const child = spawn(process.execPath, ['--import', 'tsx', file], {
      cwd: SERVICE,
      env: { PATH: process.env.PATH, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8').on('data', (text: string) => (this.output += text));
    }
    this.children.add(child);
    child.on('close', () => this.children.delete(child));
    return child;
  }

  /** `pnpm facts:rebuild`: needs no message broker. */
  async rebuild(expected = 0): Promise<void> {
    const [code] = (await once(this.run('src/rebuild-cli.ts'), 'close')) as [number | null];
    if (code !== expected) throw new Error(`The rebuild ended with ${code}: ${this.output}`);
  }

  /** Reads the history on its own. Resolves when a reading has ended or the page is held. */
  async start({ env }: Target, heldPage?: number): Promise<void> {
    const held = heldPage === undefined ? undefined : this.history.holdPage(heldPage).arrived;
    const { RABBITMQ_URL, ANALYTICS_SERVICE_PORT } = env;
    this.run('src/main.ts', { RABBITMQ_URL, ANALYTICS_SERVICE_PORT });
    const isRead = async () =>
      (await factsIn((database, text) => this.data.sql(database, text))).isRead === true;
    await (held ?? until(`a reading: ${this.output}`, isRead, 60_000));
  }

  async stop(signal: NodeJS.Signals = 'SIGTERM'): Promise<void> {
    await Promise.all(
      [...this.children].map(async (child) => {
        const closed = once(child, 'close');
        child.kill(signal);
        await closed;
      }),
    );
  }

  async close(): Promise<void> {
    await this.stop('SIGKILL');
    await this.history.down();
  }
}

/** The facts of a system as its service has built them. */
export async function buildFacts(it: Case): Promise<void> {
  const service = await StatisticsService.beside(it);
  try {
    await service.rebuild();
  } finally {
    await service.close();
  }
}
