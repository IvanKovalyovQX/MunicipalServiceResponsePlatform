import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { photo } from 'media-service/test-files';
import { DATABASES, type Database } from '../../src/domain/databases.ts';
import { Mailbox, PASSWORD, People, type Person, type StaffPerson } from './client.ts';
import { until } from './containers.ts';
import { MIGRATE, withPool } from './data-d.ts';
import { Running, type Env, type Result, type RunOptions } from './run.ts';
import { freePort } from './services.ts';
import { SystemWorld, type Side } from './system.ts';
import { objectKeys } from './world.ts';

/** The test city of `pnpm db:seed`. */
export const CITY = '11111111-1111-4111-8111-111111111111';
const ROOT = 'root@example.test';

export const sqlOf =
  ({ env }: Side) =>
  <T extends object>(
    database: Database,
    text: string,
    values: readonly unknown[] = [],
  ): Promise<T[]> =>
    withPool(env[`${database.toUpperCase()}_DATABASE_URL`] ?? '', async (pool) => {
      const { rows } = await pool.query<T>(text, [...values]);
      return rows;
    });

/** Every import of the test city builds its map in the same folder of the repository. */
async function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const lock = join(tmpdir(), 'msrp-bktest-seed.lock');
  const isAlive = (pid: number) => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  await until(
    'the turn of this import',
    async () => {
      const isOurs = await writeFile(lock, String(process.pid), { flag: 'wx' }).then(
        () => true,
        () => false,
      );
      if (isOurs) return true;
      // Left by a run that was killed.
      const owner = Number(await readFile(lock, 'utf8').catch(() => '0'));
      if (owner > 0 && !isAlive(owner)) await rm(lock, { force: true });
      return false;
    },
    120_000,
  );
  try {
    return await work();
  } finally {
    await rm(lock, { force: true });
  }
}

type WorldOptions = NonNullable<Parameters<typeof SystemWorld.create>[0]> & {
  /** Of everybody. */
  readonly password?: string;
};

/** A running platform with people in it, its backups, and other systems to restore them to. */
export class Scenario {
  readonly backupKey = randomBytes(32).toString('base64');
  readonly sql: ReturnType<typeof sqlOf>;
  readonly backups: string;
  /** Set by `build`. */
  root!: StaffPerson;
  portal!: StaffPerson;
  private readonly tools = new Set<Running>();
  private categoryId = '';
  private objectId = '';

  private constructor(
    readonly world: SystemWorld,
    readonly totp: { readonly key: string; readonly id: string },
    readonly source: Side,
    readonly mail: Mailbox,
    readonly people: People,
    private readonly password: string,
  ) {
    this.sql = sqlOf(source);
    this.backups = join(world.folder, 'backups');
  }

  /** `env` changes the start of single services, for example to keep a job from running. */
  static async build(
    env: Env = {},
    { password = PASSWORD, ...wish }: WorldOptions = {},
    /** Told of the world at once, so that a stopped caller can end its processes. */
    onWorld: (world: SystemWorld) => void = () => undefined,
  ): Promise<Scenario> {
    const world = await SystemWorld.create(wish);
    onWorld(world);
    try {
      const totp = { key: randomBytes(32).toString('base64url'), id: '1' };
      const source = await world.side('src', totp);
      const mail = new Mailbox(world.parts.mail.httpPort);
      const people = new People(source.env, mail, password);
      const scenario = new Scenario(world, totp, source, mail, people, password);
      await scenario.prepare(env);
      return scenario;
    } catch (error) {
      await world.close();
      throw error;
    }
  }

  private async prepare(env: Env): Promise<void> {
    await mkdir(this.backups, { mode: 0o700 });
    const { processes } = this.source;
    for (const name of DATABASES) {
      await MIGRATE[name](this.world.parts.postgres.url(`src_${name}`));
    }
    if (processes.env.ANALYTICS_DATABASE_URL) {
      await processes.command('services/analytics-service/src/infrastructure/migrate-cli.ts');
    }
    await oneAtATime(() => processes.command('tools/osm-import/src/seed.ts'));
    const admin = ['--email', ROOT, '--name', 'Root', '--locale', 'uk'];
    const create = 'services/identity-service/src/cli/create-admin.ts';
    await processes.command(create, admin, `${this.password}\n`);
    await processes.startAll(undefined, env);
    this.root = await this.people.enrol(ROOT);
    this.portal = await this.people.staff(this.root, 'PORTAL_ADMIN', { cityId: CITY });
    const [building] = await this.sql<{ id: string }>(
      ...([
        'geo',
        `SELECT id FROM geo_object WHERE type = 'BUILDING' ORDER BY id LIMIT 1`,
      ] as const),
    );
    this.objectId = building?.id ?? '';
    const categories = await this.people.all<{ id: string; name: { en: string } }>(
      ...([this.people.visitor(), `/cities/${CITY}/categories`] as const),
    );
    this.categoryId = categories.find(({ name }) => name.en === 'Road surfacing')?.id ?? '';
  }

  photo = () => photo('png', 80, 60);

  /** Submitted with these files, or with one new photo that is ready. */
  async complaint(
    author: Person,
    description: string,
    files?: readonly string[],
    people = this.people,
  ) {
    const mediaIds = files ?? [await people.file(author, await this.photo(), { cityId: CITY })];
    const { objectId, categoryId } = this;
    return people.submit(author, { objectId, categoryId, description, mediaIds });
  }

  unitOf = async (id: string) =>
    (
      await this.sql<{ unit: string }>(
        'complaint',
        'SELECT unit_id AS unit FROM complaint WHERE id = $1',
        [id],
      )
    )[0]?.unit ?? '';

  /** Text and files are shown to everybody. */
  async approve(admin: StaffPerson, id: string, side: Side = this.source): Promise<void> {
    const sql = sqlOf(side);
    const [row] = await sql<{ version: number }>(
      ...([
        'complaint',
        'SELECT moderation_version AS version FROM complaint WHERE id = $1',
        [id],
      ] as const),
    );
    const files = await sql<{ id: string }>(
      ...([
        'complaint',
        `SELECT media_id AS id FROM complaint_media WHERE complaint_id = $1 AND kind = 'REPORT'`,
        [id],
      ] as const),
    );
    await admin.visitor.do(200, 'POST', `/staff/complaints/${id}/moderation`, {
      ...{ moderationVersion: row?.version, text: 'SHOW' },
      files: files.map((file) => ({ id: file.id, hidden: false })),
    });
  }

  /** Waits until everything that the outbox holds has been handed to the broker. */
  published = (database: Database) =>
    until(
      `the outbox of ${database}`,
      async () => {
        const waiting = await this.sql(database, 'SELECT 1 FROM outbox WHERE published_at IS NULL');
        return waiting.length === 0;
      },
      60_000,
    );

  /** `notification` cannot send from now on. Nobody listens on this port. */
  async cutMail(): Promise<void> {
    const port = await freePort();
    this.world.ports.add(port);
    const { processes } = this.source;
    await processes.stop('notification');
    await processes.start('notification', { SMTP_URL: `smtp://127.0.0.1:${port}` });
  }

  /* The tool */

  async tool(side: Side, args: readonly string[], options: RunOptions = {}): Promise<Result> {
    const env = {
      ...{ ...side.env, BACKUP_DIR: this.backups, BACKUP_KEY: this.backupKey },
      BACKUP_POSTGRES_CONTAINER: this.world.parts.postgres.name,
      BACKUP_CHECK_MEMORY_MB: '1024',
    };
    const { TOTP_ENCRYPTION_KEY: key, TOTP_KEY_ID: id } = side.env;
    const envFile = `TOTP_ENCRYPTION_KEY=${key}\nTOTP_KEY_ID=${id}\n`;
    const { folder, ports } = this.world;
    const running = await Running.start(folder, args, env, ports, { envFile, ...options });
    this.tools.add(running);
    return running.done;
  }
  restore = (side: Side, set: string, ...more: string[]) =>
    this.tool(side, ['restore', '--set', set, ...more], { input: `${set}\n` });

  private async mustEnd(side: Side, args: readonly string[], options: RunOptions = {}) {
    const { code, output } = await this.tool(side, args, options);
    if (code !== 0) throw new Error(`${args.join(' ')} ended with ${code}: ${output}`);
    return output;
  }
  async backup(options: RunOptions = {}): Promise<string> {
    const output = await this.mustEnd(this.source, ['create'], options);
    const set = /\b\d{8}T\d{6}Z\b/.exec(output)?.[0];
    if (!set) throw new Error(`No name of a backup in: ${output}`);
    await this.mustEnd(this.source, ['check', '--set', set]);
    return set;
  }

  /** The source is gone: no service runs, and no file can come from it. */
  async loseSource(): Promise<void> {
    await this.source.processes.stopAll();
    const { s3 } = this.world.parts.minio;
    for (const kind of ['media', 'uploads', 'tiles']) {
      const Bucket = `src-${kind}`;
      for (const Key of await objectKeys(s3, Bucket)) {
        await s3.send(new DeleteObjectCommand({ Bucket, Key }));
      }
    }
  }

  /** An empty system with the keys that the operator has kept. */
  target = (name: string, totp = this.totp) => this.world.side(name, totp, this.source);

  async close(): Promise<void> {
    await Promise.all([...this.tools].map((it) => it.stop()));
    await this.world.close();
  }
}
