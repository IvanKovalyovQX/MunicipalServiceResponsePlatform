import { setTimeout as pause } from 'node:timers/promises';
import pg from 'pg';
import { DATABASES, type Database } from '../domain/databases.ts';
import { Failure, refuse } from '../domain/failure.ts';
import {
  MARKER_DATABASE,
  markerText,
  parseMarker,
  temporaryName,
  type Activity,
  type Marker,
  type TargetFacts,
} from '../domain/target.ts';
import type { Source } from '../domain/settings.ts';
import { NO_SERVER_LOG, pgRestore } from './pg-restore.ts';
import { connect, nameOf, SERVER_ID, serverOfContainer, userOf } from './source-databases.ts';

/** Every server has it, and no service uses it. */
const ADMINISTRATION = 'postgres';
/** One restore at a time on a server, whatever backup folder it uses. */
const LOCK = 7_263_514_901;
const LEAVE_MS = 5_000;

const quote = pg.escapeIdentifier;

/** The same address with another database, and without anything in the log of the server. */
function addressOf(url: string, database: string): string {
  const address = new URL(url);
  address.pathname = `/${database}`;
  address.searchParams.set('options', NO_SERVER_LOG);
  return address.href;
}

const RELATIONS = `
  SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
    AND n.nspname <> 'information_schema' AND n.nspname NOT LIKE 'pg\\_%'
    AND NOT EXISTS (SELECT 1 FROM pg_depend d
      WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')`;

/** The PostgreSQL server that a restore fills. Databases get their real names only at the end. */
export class TargetServer {
  readonly names: Readonly<Record<Database, string>>;

  private constructor(
    private readonly target: Source,
    /** Holds the lock. When this connection is lost, the restore cannot go on. */
    private readonly admin: pg.Client,
    private readonly signal: AbortSignal,
  ) {
    this.names = Object.fromEntries(
      DATABASES.map((name) => [name, nameOf(target.databases[name])]),
    ) as Record<Database, string>;
  }

  /** The seven addresses and the container must name one server. */
  static async open(target: Source, signal: AbortSignal): Promise<TargetServer> {
    const expected = await serverOfContainer(target, signal, ADMINISTRATION);
    const clients: pg.Client[] = [];
    try {
      for (const name of DATABASES) {
        const setting = `${name.toUpperCase()}_DATABASE_URL`;
        const real = nameOf(target.databases[name]);
        if (real === ADMINISTRATION || real.startsWith(MARKER_DATABASE)) {
          throw refuse(`${setting}: this name of a database is used by the restore itself`);
        }
        const url = addressOf(target.databases[name], ADMINISTRATION);
        const client = await connect(url, signal).catch(() => {
          signal.throwIfAborted();
          throw refuse(`${setting}: the database does not answer or refuses the login`);
        });
        clients.push(client);
        const { rows } = await client.query<{ id: string }>(SERVER_ID);
        if (rows[0]?.id !== expected) {
          throw refuse(`${setting} and BACKUP_POSTGRES_CONTAINER name different servers`);
        }
      }
    } catch (error) {
      await Promise.all(clients.map((client) => client.end()));
      throw error;
    }
    const [admin, ...others] = clients;
    await Promise.all(others.map((client) => client.end()));
    if (!admin) throw new Error('No connection');
    return new TargetServer(target, admin, signal);
  }

  close = () => this.admin.end().catch(() => undefined);

  private async ask<T extends pg.QueryResultRow>(text: string, values: unknown[] = []) {
    return (await this.admin.query<T>(text, values)).rows;
  }

  async lock(): Promise<void> {
    const [row] = await this.ask<{ held: boolean }>('SELECT pg_try_advisory_lock($1) AS held', [
      LOCK,
    ]);
    if (!row?.held) throw refuse('Another backup command is running');
  }

  /* The marker */

  async readMarker(): Promise<{ readonly isThere: boolean; readonly marker: Marker | null }> {
    const [row] = await this.ask<{ text: string | null }>(
      `SELECT shobj_description(oid, 'pg_database') AS text FROM pg_database WHERE datname = $1`,
      [MARKER_DATABASE],
    );
    if (!row) return { isThere: false, marker: null };
    const marker = parseMarker(row.text);
    if (marker === null) throw notEmpty(MARKER_DATABASE);
    return { isThere: true, marker: marker === 'EMPTY' ? null : marker };
  }

  async writeMarker(marker: Marker, isThere: boolean): Promise<void> {
    if (!isThere) await this.admin.query(`CREATE DATABASE ${MARKER_DATABASE} TEMPLATE template0`);
    const text = pg.escapeLiteral(markerText(marker));
    await this.admin.query(`COMMENT ON DATABASE ${MARKER_DATABASE} IS ${text}`);
  }

  removeMarker = () => this.admin.query(`DROP DATABASE ${MARKER_DATABASE}`);

  /* What is there */

  async facts(): Promise<Pick<TargetFacts, 'databases' | 'names'>> {
    const found = await this.ask<{ name: string; is_open: boolean }>(
      'SELECT datname AS name, datallowconn AS is_open FROM pg_database WHERE datname = ANY($1)',
      [Object.values(this.names)],
    );
    const databases = {} as Record<Database, { isClosed: boolean; relations: number } | null>;
    for (const name of DATABASES) {
      const known = found.find((it) => it.name === this.names[name]);
      const isClosed = known?.is_open === false;
      const relations = known && !isClosed ? await this.relations(name) : 0;
      databases[name] = known ? { isClosed, relations } : null;
    }
    return { databases, names: this.names };
  }

  private async relations(name: Database): Promise<number> {
    const client = await connect(
      addressOf(this.target.databases[name], this.names[name]),
      this.signal,
    );
    try {
      return (await client.query<{ count: number }>(RELATIONS)).rows[0]?.count ?? 0;
    } finally {
      await client.end();
    }
  }

  async temporaries(): Promise<string[]> {
    const rows = await this.ask<{ name: string }>(
      'SELECT datname AS name FROM pg_database WHERE datname = ANY($1)',
      [DATABASES.map(temporaryName)],
    );
    return rows.map(({ name }) => name);
  }

  /** Of programs, not of the server itself: its own workers come and go. */
  connections = (): Promise<Activity['connections']> =>
    this.ask<{ database: string; count: number }>(
      `SELECT datname AS database, count(*)::int AS count FROM pg_stat_activity
       WHERE backend_type = 'client backend' AND datname = ANY($1) GROUP BY 1 ORDER BY 1`,
      [Object.values(this.names)],
    );

  /* Changes */

  /** From here on nobody can connect to the databases that the services use. */
  async closeAll(): Promise<void> {
    const { databases } = await this.facts();
    for (const name of DATABASES) if (databases[name]) await this.allow(this.names[name], false);
    // A connection from the moment before is counted. Our own leaves within that time.
    const deadline = performance.now() + LEAVE_MS;
    for (;;) {
      const left = await this.connections();
      if (left.length === 0) return;
      if (performance.now() > deadline) {
        throw new Failure(`Failed: somebody is connected to ${left[0]?.database}`);
      }
      await pause(100, undefined, { signal: this.signal });
    }
  }

  private allow = (database: string, isAllowed: boolean) =>
    this.admin.query(`ALTER DATABASE ${quote(database)} WITH ALLOW_CONNECTIONS ${isAllowed}`);

  /** A pg_restore of a killed command may still be at work in one of them. */
  async dropTemporaries(): Promise<void> {
    for (const name of await this.temporaries()) {
      await this.admin.query(`DROP DATABASE ${quote(name)} WITH (FORCE)`);
    }
  }

  /** For the statistics of a backup that has none. The migrations fill it with tables. */
  async makeEmpty(name: Database): Promise<void> {
    await this.admin.query(`CREATE DATABASE ${quote(temporaryName(name))} TEMPLATE template0`);
  }

  async restore(name: Database, dump: AsyncIterable<Buffer>, tables: readonly string[]) {
    const database = temporaryName(name);
    await this.makeEmpty(name);
    const user = userOf(this.target.databases[name]);
    const into = { container: this.target.container, user, database };
    await pgRestore(into, name, dump, tables, this.signal);
  }

  /** Where a restored database is until the end. */
  addressOfRestored = (name: Database) =>
    addressOf(this.target.databases[name], temporaryName(name));

  async inRestored<T>(name: Database, work: (client: pg.Client) => Promise<T>): Promise<T> {
    this.signal.throwIfAborted();
    const client = await connect(this.addressOfRestored(name), this.signal);
    try {
      return await work(client);
    } finally {
      await client.end();
    }
  }

  /** The rows of a SELECT in a restored database, with times as text like in the check. */
  query = async <T>(name: Database, select: string): Promise<T[]> => {
    const { rows } = await this.inRestored(name, (client) =>
      client.query<{ row: T }>(`SELECT row_to_json(q) AS row FROM (${select}) q`),
    );
    return rows.map(({ row }) => row);
  };

  /** After a failure: what was restored so far cannot be used under its temporary name either. */
  async closeTemporaries(): Promise<void> {
    for (const name of await this.temporaries()) await this.allow(name, false);
  }

  /** Each step is one statement of its own, so a kill between two leaves a state that is known. */
  async putInPlace(marker: Marker): Promise<void> {
    await this.closeTemporaries();
    for (const name of DATABASES) {
      const [real, temporary] = [quote(this.names[name]), quote(temporaryName(name))];
      await this.admin.query(`DROP DATABASE IF EXISTS ${real}`);
      await this.admin.query(`ALTER DATABASE ${temporary} RENAME TO ${real}`);
    }
    await this.writeMarker({ ...marker, phase: 'IN_PLACE' }, true);
    await this.openAll();
  }

  /** The end of a restore, also when it was interrupted here. Deletes nothing but the marker. */
  async openAll(): Promise<void> {
    for (const name of DATABASES) await this.allow(this.names[name], true);
    await this.removeMarker();
  }
}

export const notEmpty = (what: string) =>
  refuse(
    `Refused: the target is not empty (${what}). A restore needs an empty system: after pnpm infra:up only`,
  );
