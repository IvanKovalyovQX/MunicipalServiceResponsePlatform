/* The disposable system of one run: a whole platform with the map of Kyiv and people in it. */
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { newAddress, type Person, type StaffPerson } from 'backup/test/support/client.ts';
import { docker, PREFIX, until } from 'backup/test/support/containers.ts';
import { MIGRATE } from 'backup/test/support/data-d.ts';
import { CITY, Scenario } from 'backup/test/support/scenario.ts';
import { freePort, SERVICES } from 'backup/test/support/services.ts';
import { downSystem } from 'backup/test/support/stack-system.ts';
import type { SystemWorld } from 'backup/test/support/system.ts';
import type { Env } from 'backup/test/support/targets.ts';
import { databaseSettings, REPOSITORY } from './checks.ts';
import type { Who } from './reads.ts';

const TILE_FOLDERS = join(REPOSITORY, '.cache/osm/tiles-');
const STAFF = 100;
const REQUESTS = 20;
const JOBS =
  /^(CATALOG_SYNC|MEDIA_RETRY|MEDIA_SWEEP|MEDIA_CLEANUP|COMPLAINT_RECOVERY|COMPLAINT_CITY_SYNC|COMPLAINT_OVERDUE)(_\w+)?_SECONDS$/;

/** How often the jobs run in a real system. The tests of the backup have shorter times. */
export async function jobTimes(): Promise<Env> {
  const example = parseEnv(await readFile(join(REPOSITORY, '.env.example'), 'utf8'));
  return Object.fromEntries(Object.entries(example).filter(([name]) => JOBS.test(name)));
}

export interface Crowd {
  readonly resident: Person;
  readonly neighbour: Person;
  readonly executor: StaffPerson;
  readonly controller: StaffPerson;
  readonly portalAdmin: StaffPerson;
}
export interface Unit {
  readonly id: string;
  readonly districtId: string;
  readonly departmentId: string;
  readonly categoryId: string;
}

export class SpeedSystem {
  readonly name = `speed-${randomBytes(4).toString('hex')}`;
  scenario!: Scenario;
  crowd!: Crowd;
  unit!: Unit;
  cityId = '';
  tilesPort = 0;
  private world?: SystemWorld;
  private building?: Promise<unknown>;
  private isStopped = false;

  /** `beside` runs at the same time as the import, the only long step that leaves room for it. */
  build(beside: () => Promise<void> = () => Promise.resolve()): Promise<void> {
    const building = this.make(beside);
    this.building = building.catch(() => undefined);
    return building;
  }

  private async make(beside: () => Promise<void>): Promise<void> {
    const city = JSON.parse(
      await readFile(join(REPOSITORY, 'tools/osm-import/cities/kyiv.json'), 'utf8'),
    ) as { id: string };
    this.cityId = city.id;
    const wish = { id: this.name, isKept: true, isScannerNamed: true };
    const database = await databaseSettings();
    this.scenario = await Scenario.build({}, { ...wish, database }, (world) => {
      this.world = world;
      if (this.isStopped) throw new Error('The run was stopped');
    });
    const { source, world, sql } = this.scenario;
    // Nobody listens there: a missing map file cannot be downloaded.
    const nowhere = await freePort();
    this.tilesPort = await freePort();
    world.ports.add(nowhere).add(this.tilesPort);
    const importing = source.processes.command(
      ...(['tools/osm-import/src/cli.ts', ['kyiv', '--publish'], ''] as const),
      { OVERPASS_URL: `http://127.0.0.1:${nowhere}/` },
    );
    await Promise.all([importing, beside()]);
    await this.cityIsKnown();
    const [unit] = await sql<Unit>(
      'catalog',
      `SELECT u.id, u.district_id AS "districtId", u.department_id AS "departmentId",
         r.category_id AS "categoryId"
       FROM routing_rule r JOIN unit u ON u.id = r.unit_id JOIN category c ON c.id = r.category_id
       WHERE c.city_id = $1 AND u.district_id = r.district_id ORDER BY r.category_id, u.id LIMIT 1`,
      [this.cityId],
    );
    if (!unit) throw new Error('Kyiv has no unit with a route');
    this.unit = unit;
    await this.settle();
  }

  /** The services copy the cities and categories of each other now and then. */
  private async cityIsKnown(): Promise<void> {
    const guest = this.scenario.people.visitor();
    for (const list of ['units', 'categories', 'rejection-reasons']) {
      await until(
        `the ${list} of Kyiv`,
        async () => {
          const { status, body } = await guest.ask<{ items?: unknown[] }>(
            ...(['GET', `/cities/${this.cityId}/${list}`] as const),
          );
          return status === 200 && (body.items?.length ?? 0) > 0;
        },
        120_000,
      );
    }
    await this.cityInComplaints();
  }
  private cityInComplaints = () =>
    until(
      'Kyiv in complaint-service',
      async () => {
        const query = 'SELECT 1 FROM city WHERE id = $1 AND published';
        return (await this.scenario.sql('complaint', query, [this.cityId])).length > 0;
      },
      120_000,
    );

  private async settle(): Promise<void> {
    const { people, root, sql } = this.scenario;
    const { cityId, unit } = this;
    const [resident, neighbour, executor, controller, portalAdmin] = await Promise.all([
      people.resident(),
      people.resident(),
      people.staff(root, 'EXECUTOR', { cityId, unitIds: [unit.id] }),
      people.staff(root, 'CONTROLLER', { cityId }),
      people.staff(root, 'PORTAL_ADMIN', { cityId }),
    ]);
    this.crowd = { resident, neighbour, executor, controller, portalAdmin };
    // Colleagues for the staff list. Nobody signs in as them.
    const staff = Array.from({ length: STAFF }, (_, index) => ({
      ...{ id: randomUUID(), email: newAddress('colleague'), name: `Colleague ${index + 1}` },
      ...{ role: index % 2 === 0 ? 'EXECUTOR' : 'CONTROLLER', city_id: cityId },
      unit_id: index % 2 === 0 ? unit.id : null,
    }));
    const rows = `jsonb_to_recordset($1::jsonb) AS it(id uuid, email text, name text, role text,
      city_id uuid, unit_id uuid)`;
    const data = [JSON.stringify(staff)];
    await sql(
      'identity',
      `INSERT INTO staff (id, email, name, status, locale, created_at)
       SELECT id, email, name, 'ACTIVE', 'uk', now() FROM ${rows}`,
      data,
    );
    await sql(
      'identity',
      `INSERT INTO staff_role (staff_id, role, city_id, unit_id)
       SELECT id, role, city_id, unit_id FROM ${rows}`,
      data,
    );
    await Promise.all(
      Array.from({ length: REQUESTS }, () =>
        people.visitor().do(202, 'POST', '/staff/access-requests', {
          ...{ name: 'Olha Bondar', email: newAddress('request'), cityId, role: 'EXECUTOR' },
          ...{ unitIds: [unit.id], locale: 'uk' },
        }),
      ),
    );
  }

  /** From now on as in a real system: the usual job times, and the tiles over a slowed line. */
  private async env(): Promise<Env> {
    const tiles = `http://127.0.0.1:${this.tilesPort}/${this.scenario.source.env.TILES_BUCKET}`;
    return { ...(await jobTimes()), TILES_PUBLIC_URL: tiles };
  }
  async restart(): Promise<void> {
    const { processes } = this.scenario.source;
    await processes.stopAll();
    await processes.startAll(SERVICES, await this.env());
    await this.cityInComplaints();
  }

  /** The log of complaints cannot be emptied, so the second set gets a new database. */
  async emptyComplaints(): Promise<void> {
    const { source, world } = this.scenario;
    await source.processes.stop('complaint');
    await world.administer('DROP DATABASE src_complaint WITH (FORCE)');
    await world.administer('CREATE DATABASE src_complaint');
    await MIGRATE.complaint(world.parts.postgres.url('src_complaint'));
    await source.processes.start('complaint', await this.env());
    await this.cityInComplaints();
  }

  /** Its facts come from the history only, as after an installation. Returns when it was started. */
  async emptyStatistics(): Promise<number> {
    const { source, world } = this.scenario;
    await source.processes.stop('analytics');
    await world.administer('DROP DATABASE src_analytics WITH (FORCE)');
    await world.administer('CREATE DATABASE src_analytics');
    await MIGRATE.analytics(world.parts.postgres.url('src_analytics'));
    const env = await this.env();
    const started = performance.now();
    await source.processes.start('analytics', env);
    return started;
  }

  get ports(): Set<number> {
    return this.scenario.world.ports;
  }
  get gateway(): string {
    return `http://127.0.0.1:${this.scenario.source.env.API_GATEWAY_PORT}`;
  }
  file = (name: string) => join(this.scenario.world.folder, name);

  /** The headers of a browser of this person. */
  headers(who: Who): Record<string, string> {
    if (who === 'guest') return {};
    const { visitor } = who === 'platformAdmin' ? this.scenario.root : this.crowd[who];
    return { cookie: [...visitor.cookies].map((pair) => pair.join('=')).join('; ') };
  }
  /** A session of staff ends after 30 minutes without a request. */
  async keepSignedIn(): Promise<void> {
    const { executor, controller, portalAdmin, resident } = this.crowd;
    for (const { visitor } of [executor, controller, portalAdmin, this.scenario.root]) {
      await visitor.do(200, 'GET', '/staff/me');
    }
    await resident.visitor.do(200, 'GET', '/me');
  }

  /** What the database and each service have written since they were started. */
  async logs(): Promise<{ database: string; services: Record<string, string> }> {
    const { folder, parts } = this.scenario.world;
    const services: Record<string, string> = {};
    for (const name of SERVICES) {
      services[name] = await readFile(join(folder, 'src', `${name}.log`), 'utf8');
    }
    // The server writes to the other stream.
    const database = await new Promise<string>((resolve, reject) => {
      const options = { maxBuffer: 256 * 1024 * 1024 };
      execFile('docker', ['logs', parts.postgres.name], options, (error, out, err) => {
        if (error) reject(new Error('the log of the database cannot be read'));
        else resolve(out + err);
      });
    });
    return { database, services };
  }

  /** Everything that was made, also what is still being made. Waits for tools of an import. */
  async remove(): Promise<string[]> {
    const reasons: string[] = [];
    this.isStopped = true;
    if (this.building) {
      await this.world?.close().catch((error: unknown) => {
        // An own container can be gone already when the preparation has failed.
        if (error instanceof Error && /connected to|shared container/.test(error.message)) {
          reasons.push(error.message);
        }
      });
      await this.building;
      // It may have been created only now.
      await this.world?.close().catch(() => undefined);
      if (this.world) await rm(this.world.folder, { recursive: true, force: true });
      await until('the tools of the import', async () => (await this.tools()) === '', 120_000);
      await downSystem(this.name);
      const left = await docker('ps', '-aq', '--filter', `name=${PREFIX}${this.name}`);
      const volumes = await docker('volume', 'ls', '-q', '--filter', `name=${PREFIX}${this.name}`);
      if (left || volumes) reasons.push('a container or volume of this run is left');
    }
    return reasons;
  }
  /** Containers of the import and of the media service: they have no name of this run. */
  private async tools(): Promise<string> {
    const images = ['msrp-tippecanoe', 'msrp-media-tools'];
    const filters = images.map((it) => docker('ps', '-q', '--filter', `ancestor=${it}`));
    const own = [CITY, this.cityId].map((it) => `${TILE_FOLDERS}${it}`);
    if (this.world) own.push(this.world.folder);
    const found: string[] = [];
    for (const id of (await Promise.all(filters)).join('\n').split('\n').filter(Boolean)) {
      const format = '{{range .Mounts}}{{println .Source}}{{end}}';
      // It may have ended in the meantime.
      const mounts = await docker('inspect', '-f', format, id).catch(() => '');
      if (own.some((it) => mounts.includes(it))) found.push(id);
    }
    return found.join(' ');
  }
}
