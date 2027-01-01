import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';
import { EVENT_EXCHANGE, type EventData, type EventType } from '@msrp/contracts/events';
import { requireEnv, type Actor, type Clock } from '@msrp/service-kit';
import { freePort } from '@msrp/test-kit';
import { connect, type Channel, type ChannelModel } from 'amqplib';
import { ChildService as MediaChild } from 'media-service/test-child';
import {
  executor,
  Harness as MediaHarness,
  resident,
  TOKENS,
  type HarnessOptions as MediaOptions,
  type Seed,
} from 'media-service/test-harness';
import pg from 'pg';
import { migrateComplaintDatabase } from '../../src/infrastructure/migrate.ts';
import type { Settings } from '../../src/settings.ts';
import { buildComplaintService, startComplaintService } from '../../src/start.ts';
import { ComplaintFixture } from '../fixture/complaint-fixture.ts';
import { ChildService } from './child.ts';
import {
  ANALYTICS_TOKEN,
  CATEGORY_TOKEN,
  Client,
  content,
  GATEWAY_TOKEN,
  MAP_TOKEN,
  NOTIFICATION_TOKEN,
  REASON,
  type StaffActorInTest,
} from './client.ts';
import type { StaffAction } from '../../src/domain/staff-access.ts';
import { CatalogStandIn, CITY_A, GeoStandIn, IdentityStandIn } from './stand-ins.ts';

export * from './client.ts';
export * from './stand-ins.ts';
export { executor, resident, type Actor };

type Service = Awaited<ReturnType<typeof buildComplaintService>>;

/** In this process. Regular work runs only when a test calls it, or in `running`. */
export class Instance extends Client {
  constructor(
    readonly service: Service,
    url: string,
  ) {
    super(url);
  }
}

/** Fixed when a test sets it, otherwise the present. */
export class TestClock implements Clock {
  private fixed: Date | null = null;
  now = () => this.fixed ?? new Date();
  set(time: string | Date | null): void {
    this.fixed = time === null ? null : new Date(time);
  }
}

export interface MediaRow {
  readonly complaint_id: string | null;
  readonly purpose: string | null;
  readonly expires_at: Date | null;
  readonly deleted_at: Date | null;
}
export interface FileRow {
  readonly media_id: string;
  readonly status: string;
  readonly reason: string | null;
}

/** The state of a complaint with everything that an action would have left behind. */
export interface Trace {
  readonly complaint: Record<string, unknown>;
  readonly log: readonly {
    readonly action: string;
    readonly actor_type: string;
    readonly actor_id: string | null;
    readonly from_status: string | null;
    readonly to_status: string;
    readonly payload: Record<string, unknown>;
  }[];
  readonly events: readonly { readonly type: string; readonly payload: Record<string, unknown> }[];
  /** By their IDs. */
  readonly files: readonly Record<string, unknown>[];
}

export const event = <Type extends EventType>(type: Type, data: EventData[Type]) => ({
  ...{ eventId: randomUUID(), type, occurredAt: new Date().toISOString() },
  ...{ correlationId: randomUUID(), data },
});

/** Own databases, buckets and broker space, and a real media-service in its own process. */
export class Harness {
  readonly clock = new TestClock();
  readonly geo = new GeoStandIn();
  readonly catalog = new CatalogStandIn();
  readonly identity = new IdentityStandIn();
  readonly fixture: ComplaintFixture;
  private readonly cleanups: (() => Promise<unknown>)[] = [];
  private broker: ChannelModel | undefined;

  private constructor(
    readonly settings: Settings,
    readonly pool: pg.Pool,
    readonly media: MediaHarness,
    readonly mediaService: MediaChild,
  ) {
    const mediaUrl = mediaService.url;
    this.fixture = new ComplaintFixture({ pool, mediaUrl, mediaToken: TOKENS.complaint });
  }

  static async create(mediaOptions: MediaOptions = {}): Promise<Harness> {
    const base = new URL(requireEnv('COMPLAINT_TEST_DATABASE_URL'));
    if (base.pathname !== '/complaint_test') throw new Error('Refusing to use this database');
    const id = randomBytes(6).toString('hex');
    const name = `complaint_test_${id}`;
    const administer = async (statement: string) => {
      const client = new pg.Client({ connectionString: base.href });
      await client.connect();
      await client.query(statement).finally(() => client.end());
    };
    await administer(`CREATE DATABASE ${name}`);
    const url = new URL(base);
    url.pathname = `/${name}`;
    await migrateComplaintDatabase(url.href);

    const media = await MediaHarness.create();
    const mediaService = new MediaChild(media.settingsWith(mediaOptions), media.clock);
    await mediaService.start();
    // It answers before it has made its buckets.
    for (let round = 0; ; round++) {
      const buckets = [media.objects('upload'), media.objects('result')];
      const isReady = await Promise.all(buckets).then(
        () => true,
        () => false,
      );
      if (isReady) break;
      if (round === 100) throw new Error('media-service made no buckets');
      await pause(100);
    }
    const pool = new pg.Pool({ connectionString: url.href, max: 3 });
    pool.on('error', () => undefined);
    const settings: Settings = {
      port: await freePort(30_000, 39_000),
      databaseUrl: url.href,
      rabbitUrl: media.vhost.url(),
      ...{
        geoUrl: '',
        geoToken: 'geo-complaint-token',
        catalogUrl: '',
        catalogToken: 'catalog-complaint-token',
      },
      ...{ identityUrl: '', identityToken: 'identity-complaint-token' },
      mediaUrl: mediaService.url,
      mediaToken: TOKENS.complaint,
      gatewayToken: GATEWAY_TOKEN,
      notificationToken: NOTIFICATION_TOKEN,
      categoryToken: CATEGORY_TOKEN,
      analyticsToken: ANALYTICS_TOKEN,
      mapToken: MAP_TOKEN,
      assertionPublicKey: media.settings.assertionPublicKey,
      ...{ recoverySeconds: 1, recoveryAfterSeconds: 10, citySyncSeconds: 1 },
      // So long that only the run at the start happens, unless a test asks for more.
      overdueSeconds: 600,
    };
    const h = new Harness(settings, pool, media, mediaService);
    await h.geo.start();
    await h.catalog.start();
    await h.identity.start();
    h.cleanups.push(
      () => h.geo.stop(),
      () => h.catalog.stop(),
      () => h.identity.stop(),
      async () => h.broker?.close(),
      () => mediaService.dispose(),
      () => pool.end(),
      () => administer(`DROP DATABASE ${name} WITH (FORCE)`),
      () => media.close(),
    );
    return h;
  }

  settingsWith(over: Partial<Settings> = {}): Settings {
    const { geo, catalog, identity } = this;
    const urls = { geoUrl: geo.url, catalogUrl: catalog.url, identityUrl: identity.url };
    return { ...this.settings, ...urls, ...over };
  }

  /** Knows the published cities, and does no regular work. */
  async instance(over: Partial<Settings> = {}): Promise<Instance> {
    const service = await buildComplaintService(this.settingsWith(over), this.clock);
    await service.app.listen(0, '127.0.0.1');
    this.cleanups.unshift(async () => {
      await service.app.close();
      await service.pool.end();
    });
    await service.syncCities().catch(() => undefined);
    const { port } = (service.app.getHttpServer() as { address(): AddressInfo }).address();
    return new Instance(service, `http://127.0.0.1:${port}`);
  }

  /** With all its regular work, as `main.ts` starts it. */
  async running(over: Partial<Settings> = {}): Promise<Instance & { stop(): Promise<void> }> {
    const settings = this.settingsWith(over);
    const service = await startComplaintService(settings, this.clock);
    let stopped: Promise<void> | undefined;
    const stop = () => (stopped ??= service.stop());
    this.cleanups.unshift(stop);
    const instance = new Instance(service, `http://127.0.0.1:${settings.port}`);
    return Object.assign(instance, { stop });
  }

  /** The program itself, started, in a process of its own. */
  async child(over: Partial<Settings> = {}): Promise<ChildService> {
    const child = new ChildService(this.settingsWith(over));
    this.cleanups.unshift(() => child.end());
    await child.start();
    return child;
  }

  /** What identity-service tells about this access. */
  access = (person: StaffActorInTest, over: Partial<EventData['staff.access-changed.v1']> = {}) =>
    event('staff.access-changed.v1', {
      ...{ staffId: person.accountId, revision: person.revision ?? 1, active: true },
      ...{ role: person.role, cityId: person.cityId, unitIds: [...person.unitIds] },
      ...over,
    });
  /** Everything about one complaint. Equal before and after means that nothing has happened. */
  async trace(id: string): Promise<Trace> {
    const [[complaint], log, events, files] = await Promise.all([
      this.rows('SELECT * FROM complaint WHERE id = $1', [id]),
      this.rows<Trace['log'][number]>(
        `SELECT action, actor_type, actor_id, from_status, to_status, payload FROM complaint_log
         WHERE complaint_id = $1 ORDER BY id`,
        [id],
      ),
      this.rows<Trace['events'][number]>(
        `SELECT type, payload FROM outbox WHERE payload->>'complaintId' = $1
         ORDER BY occurred_at`,
        [id],
      ),
      this.rows('SELECT * FROM complaint_media WHERE complaint_id = $1 ORDER BY media_id', [id]),
    ]);
    if (!complaint) throw new Error('No such complaint');
    return { complaint, log, events, files };
  }
  version = async (id: string) => (await this.trace(id)).complaint.version as number;
  /** With the present version, unless the body has one. */
  async act(client: Client, actor: Actor, id: string, action: StaffAction, body: object = {}) {
    return client.act(actor, id, action, { version: await this.version(id), ...body });
  }
  /** A step of the preparation. */
  async done(...args: Parameters<Harness['act']>): Promise<void> {
    const { status, body } = await this.act(...args);
    if (status !== 200) throw new Error(`${args[3]}: ${status} ${JSON.stringify(body)}`);
  }
  moderationVersion = async (id: string) =>
    (await this.trace(id)).complaint.moderation_version as number;
  /** With the present version, unless the body has one. */
  async decide(client: Client, admin: Actor, id: string, body: object) {
    const moderationVersion = await this.moderationVersion(id);
    return client.moderate(admin, id, { moderationVersion, ...body });
  }
  /** A step of the preparation. */
  async decided(...args: Parameters<Harness['decide']>): Promise<void> {
    const { status, body } = await this.decide(...args);
    if (status !== 200) throw new Error(`Decision: ${status} ${JSON.stringify(body)}`);
  }
  /** The text and every ready file of the resident. */
  async showAll(id: string): Promise<{ text: 'SHOW'; files: { id: string; hidden: false }[] }> {
    const rows = await this.rows<{ media_id: string }>(
      `SELECT media_id FROM complaint_media
       WHERE complaint_id = $1 AND kind = 'REPORT' AND status = 'READY' ORDER BY position`,
      [id],
    );
    return { text: 'SHOW', files: rows.map((row) => ({ id: row.media_id, hidden: false })) };
  }
  /** With the present version, unless the body has one. */
  async reopen(client: Client, author: Actor, id: string, body: object = {}) {
    return client.reopen(author, id, { version: await this.version(id), reason: REASON, ...body });
  }
  /** A step of the preparation. */
  async reopened(...args: Parameters<Harness['reopen']>): Promise<void> {
    const { status, body } = await this.reopen(...args);
    if (status !== 200) throw new Error(`Reopening: ${status} ${JSON.stringify(body)}`);
  }
  /** Taken and closed with one new photo through the routes. The ID of the photo. */
  async closed(client: Client, person: Actor, id: string, body: object = {}): Promise<string> {
    const photo = await this.photo(person);
    await this.done(client, person, id, 'take');
    await this.done(client, person, id, 'close', { evidenceMediaIds: [photo], ...body });
    return photo;
  }
  /** A new complaint that this person has taken. */
  async taken(client: Client, person: Actor, over: Parameters<typeof content>[1] = {}) {
    const id = await this.complaint(client, resident(), over);
    await this.done(client, person, id, 'take');
    return id;
  }

  /**
   * Holds the row of a complaint, so that requests which need it wait. `waiting(n)` resolves when
   * the database shows that n connections wait for a lock.
   */
  async hold(id: string) {
    const client = await this.pool.connect();
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM complaint WHERE id = $1 FOR UPDATE', [id]);
    const waiting = async (wanted: number) => {
      const endsAt = Date.now() + 3_500;
      for (let count = -1; count !== wanted;) {
        if (Date.now() > endsAt) throw new Error(`${count} of ${wanted} wait`);
        const [row] = await this.rows<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity
           WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        count = row?.n ?? 0;
        if (count !== wanted) await pause(5);
      }
    };
    const release = async () => {
      await client.query('COMMIT');
      client.release();
    };
    return { waiting, release };
  }

  photo = (owner: Actor, seed: Seed = {}) => this.media.seed(owner, seed);
  /** A complaint about a new photo, submitted now. */
  async complaint(client: Client, author: Actor, over: Parameters<typeof content>[1] = {}) {
    const cityId = this.geo.objects.get(over.objectId ?? '')?.cityId ?? CITY_A;
    return client.submitted(author, content([await this.photo(author, { cityId })], over));
  }
  /** Closed by a new executor with one photo as evidence. */
  async close(id: string, at?: Date, comment?: string): Promise<string> {
    const staff = executor(CITY_A);
    const evidence = await this.photo(staff);
    const who = { staffId: staff.accountId, ...(at && { at }) };
    await this.fixture.take(id, who);
    const more = { mediaIds: [evidence], ...(comment !== undefined && { comment }) };
    await this.fixture.close(id, { ...who, ...more });
    return evidence;
  }
  reject = (id: string, at?: Date) =>
    this.fixture.reject(id, {
      ...{ staffId: randomUUID(), reason: 'DUPLICATE', comment: 'Same as another' },
      ...(at && { at }),
    });

  async rows<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
    return (await this.pool.query(text, values)).rows as T[];
  }
  count = async (table: string): Promise<number> =>
    (await this.rows<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`))[0]?.n ?? 0;
  async mediaRow(id: string): Promise<MediaRow> {
    const [row] = await this.media.rows<MediaRow>(
      'SELECT complaint_id, purpose, expires_at, deleted_at FROM media WHERE id = $1',
      [id],
    );
    if (!row) throw new Error('No such file');
    return row;
  }
  filesOf = (complaintId: string) =>
    this.rows<FileRow>(
      `SELECT media_id, status, reason FROM complaint_media WHERE complaint_id = $1
       ORDER BY kind DESC, position`,
      [complaintId],
    );
  events = () =>
    this.rows<{ id: string; type: string; payload: Record<string, unknown> }>(
      'SELECT id, type, payload FROM outbox ORDER BY occurred_at',
    );

  /** What a refusal must leave as it was: rows of the service and the files. */
  async state(...mediaIds: string[]) {
    const tables = ['complaint', 'complaint_log', 'outbox', 'submission', 'complaint_media'];
    tables.push('closing_attempt', 'staff_access');
    return {
      rows: await Promise.all(tables.map(this.count)),
      files: await Promise.all(mediaIds.map((id) => this.mediaRow(id))),
    };
  }

  async channel(): Promise<Channel> {
    this.broker ??= await connect(this.media.vhost.url());
    return this.broker.createChannel();
  }
  /** Through the exchange, or to one queue only. */
  async publish(message: object, queue?: string): Promise<void> {
    const channel = await this.channel();
    const bytes = Buffer.from(JSON.stringify(message));
    if (queue) channel.sendToQueue(queue, bytes);
    else channel.publish(EVENT_EXCHANGE, (message as { type: string }).type, bytes);
    await channel.close();
  }
  waiting = async (queue: string): Promise<number> => {
    const channel = await this.channel();
    const { messageCount } = await channel.checkQueue(queue);
    await channel.close();
    return messageCount;
  };
  isProcessed = async (eventId: string): Promise<boolean> =>
    (await this.rows('SELECT 1 FROM processed_event WHERE event_id = $1', [eventId])).length > 0;
  /** Every place that can hold the ID of a resident. */
  async placesOf({ accountId }: Actor): Promise<string[]> {
    const tables = ['complaint', 'complaint_log', 'complaint_subscriber', 'submission'];
    const places = [];
    for (const table of [
      ...tables,
      'complaint_media',
      'outbox',
      'erased_citizen',
      'closing_attempt',
      'staff_access',
    ]) {
      const query = `SELECT 1 FROM ${table} t WHERE position($1 in t::text) > 0`;
      if ((await this.rows(query, [accountId])).length > 0) places.push(table);
    }
    return places;
  }
  unfinished = () =>
    this.rows<{ complaint_id: string; state: string }>(
      `SELECT complaint_id, state FROM submission WHERE state <> 'SAVED'`,
    );
  /** Makes the attempt look `seconds` old, instead of waiting. */
  age = (seconds: number) =>
    this.rows(
      `UPDATE submission SET updated_at = updated_at - make_interval(secs => $1),
         lease_until = lease_until - make_interval(secs => $1) WHERE state <> 'SAVED'`,
      [seconds],
    );

  attempts = () =>
    this.rows<{ resolution_no: number; media_ids: string[]; released_at: Date | null }>(
      'SELECT resolution_no, media_ids, released_at FROM closing_attempt ORDER BY created_at',
    );
  /** Makes the first release of evidence look `seconds` older, instead of waiting. */
  ageReleases = (seconds: number) =>
    this.rows('UPDATE closing_attempt SET released_at = released_at - make_interval(secs => $1)', [
      seconds,
    ]);

  async end(): Promise<void> {
    for (const clean of this.cleanups) await clean();
  }
}
