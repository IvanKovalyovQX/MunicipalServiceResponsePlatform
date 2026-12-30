// stage2-facts: complaints with their whole history of events, straight into the database. They are
// marked as published, so that they reach the statistics only by reading the history.
// As a program, only for the manual upgrade run, whose containers are a compose project of its own:
//   TOTAL=20000 pnpm --filter perf-tests exec tsx --env-file=<worktree>/.env <this file>
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SETTINGS } from '../../services/complaint-service/src/domain/fixtures.ts';
import { transition } from '../../services/complaint-service/src/domain/transitions.ts';
import { build, env, save } from './complaint-data.mjs';

const DAY = 86_400_000;
const PAGE = 2_000;
const UPGRADE = 'msrp-upgrade';

/** A category with its unit, and a building in the same district. */
export async function placeIn(catalog, geo) {
  const { rows: routes } = await catalog.query(
    `SELECT u.id AS unit, u.district_id AS district, r.category_id AS category, c.city_id AS city
     FROM routing_rule r JOIN unit u ON u.id = r.unit_id JOIN category c ON c.id = r.category_id
     WHERE u.district_id = r.district_id ORDER BY c.city_id, r.category_id, u.id`,
  );
  for (const { unit, district, category, city } of routes) {
    const { rows } = await geo.query(
      `SELECT o.id FROM geo_object o JOIN city c ON c.id = o.city_id
       WHERE o.district_id = $1 AND o.type = 'BUILDING' AND o.status = 'ACTIVE'
         AND c.status = 'ACTIVE' ORDER BY o.id LIMIT 1`,
      [district],
    );
    if (rows[0]) return { unit, district, category, city, object: rows[0].id };
  }
  throw new Error('No category leads to a building');
}

/** Nine of ten are closed after a detour, with five events. The rest waits. */
function make(place, number, index) {
  const isClosed = index % 10 !== 0;
  const createdAt = Date.now() - 20 * DAY - (index % 600) * DAY - index;
  const snapshot = {
    ...{ type: 'BUILDING', title: { uk: 'Будинок', en: 'Building' }, detail: null },
    districtName: { uk: 'Район', en: 'District' },
  };
  const built = build({
    ...{ number, authorId: randomUUID(), status: isClosed ? 'CLOSED' : 'OPEN', createdAt },
    ...{ unitId: place.unit, category: { id: place.category, name: { uk: 'Д', en: 'R' } } },
    place: {
      ...{ city: { id: place.city, timezone: 'Europe/Kyiv' }, districtId: place.district },
      ...{ objectId: place.object, snapshot },
    },
  });
  const { complaint } = built;
  const data = {
    ...{ complaintId: complaint.id, cityId: place.city, districtId: place.district },
    ...{ categoryId: place.category, unitId: place.unit },
  };
  const at = (days) => new Date(createdAt + days * DAY);
  const events = [['complaint.created.v1', data, at(0)]];
  if (isClosed) {
    const { slaStartedAt, dueAt, closedAt } = complaint;
    const times = { resolutionNo: 1, slaStartedAt, dueAt, closedAt };
    events.push(
      ['complaint.taken.v1', { ...data, version: 2 }, at(1)],
      ['complaint.released.v1', { ...data, version: 3 }, at(1.2)],
      ['complaint.taken.v1', { ...data, version: 4 }, at(1.4)],
      ['complaint.closed.v1', { ...data, version: 5, ...times }, closedAt],
    );
  }
  return {
    built: { ...built, complaint: { ...complaint, version: events.length } },
    events: events.map(([type, payload, occurredAt]) => ({
      ...{ id: randomUUID(), type, payload, correlation_id: randomUUID() },
      ...{ occurred_at: occurredAt, published_at: occurredAt },
    })),
  };
}

/**
 * For a backup, whose check wants every file of a complaint to be stored: 99 of 100 are taken,
 * closed and reopened and have no files; the others stay closed with one evidence photo, which the
 * caller has to store. Five events each, or three.
 */
export function makeForBackup(place, number, index) {
  const isClosed = index % 100 === 0;
  const made = make(place, number, isClosed ? 1 : index * 10 + 1);
  const { log, files } = made.built;
  const complaint = { ...made.built.complaint, version: 3 };
  const evidence = files.filter(({ kind }) => kind === 'EVIDENCE');
  const pick = (from, ...types) =>
    types.map((type) => from.find((event) => event.type === `complaint.${type}.v1`));
  const [created, taken, closed] = pick(made.events, 'created', 'taken', 'closed');
  const first = [created, taken, { ...closed, payload: { ...closed.payload, version: 3 } }];
  if (isClosed) return { built: { complaint, log, files: evidence }, events: first };
  const at = new Date(complaint.closedAt.getTime() + DAY / 2);
  const reopened = transition(...[complaint, { action: 'reopen', reason: 'Generated reason' }], {
    ...{ actor: { type: 'RESIDENT', id: complaint.authorId }, settings: SETTINGS },
    ...{ expectedVersion: complaint.version, clock: { now: () => at } },
  });
  const { slaStartedAt, dueAt } = complaint;
  const times = { slaStartedAt, dueAt };
  const { payload } = taken;
  const next = (type, more, occurredAt) => ({
    ...{ ...closed, id: randomUUID(), type, payload: { ...payload, ...more } },
    ...{ occurred_at: occurredAt, published_at: occurredAt },
  });
  const events = [
    ...first,
    next('complaint.overdue.v1', { version: 2, ...times }, new Date(at.getTime() - DAY)),
    next(
      'complaint.reopened.v1',
      { version: 4, resolutionNo: 1, closedAt: complaint.closedAt, ...times },
      at,
    ),
  ];
  // The deadline is ahead, or the job for overdue complaints would mark all of them.
  const open = { ...reopened.complaint, dueAt: new Date(Date.now() + 14 * DAY) };
  return { built: { complaint: open, log: [...log, reopened.log], files: [] }, events };
}

/** `shape` makes one complaint. Told of each page: `onFiles`. Returns the number of events. */
export async function fillHistory(db, place, total, shape = make, onFiles = () => undefined) {
  let events = 0;
  for (let from = 0; from < total; from += PAGE) {
    const count = Math.min(PAGE, total - from);
    const { rows } = await db.query(
      "SELECT nextval('complaint_number')::int AS number FROM generate_series(1, $1)",
      [count],
    );
    const page = rows.map(({ number }, index) => shape(place, number, from + index));
    await save(
      db,
      page.map(({ built }) => built),
    );
    await onFiles(page.map(({ built }) => built));
    const stored = page.flatMap((it) => it.events);
    await db.query(
      `INSERT INTO outbox (id, type, payload, correlation_id, occurred_at, published_at)
       SELECT id, type, payload, correlation_id, occurred_at, published_at
       FROM jsonb_populate_recordset(NULL::outbox, $1::jsonb)`,
      [JSON.stringify(stored)],
    );
    events += stored.length;
  }
  await db.query('ANALYZE');
  return events;
}

/** Refuses to write unless the database is that of the upgrade run and not of development. */
function assertUpgrade() {
  const { port } = new URL(env('COMPLAINT_DATABASE_URL'));
  const format = '{{.Label "com.docker.compose.project"}}';
  const list = ['ps', '--filter', `publish=${port || 5432}`, '--format', format];
  const found = execFileSync('docker', list, { encoding: 'utf8' }).trim();
  if (found !== UPGRADE) throw new Error(`Refusing: the database is of "${found}"`);
}

async function main() {
  assertUpgrade();
  const require = createRequire(
    new URL('../../services/complaint-service/package.json', import.meta.url),
  );
  const pg = require('pg');
  const open = async (name) => {
    const client = new pg.Client({ connectionString: env(name) });
    await client.connect();
    return client;
  };
  const [db, catalog, geo] = await Promise.all(
    ['COMPLAINT', 'CATALOG', 'GEO'].map((name) => open(`${name}_DATABASE_URL`)),
  );
  try {
    const place = await placeIn(catalog, geo);
    const total = Number(process.env.TOTAL ?? 20_000);
    console.log(`${total} complaints, ${await fillHistory(db, place, total)} events`);
    // M of AC-03: an old release stored a slightly later time with the event.
    const { rows } = await db.query(
      `UPDATE complaint SET created_at = '2026-01-31T21:59:59.999Z'
       WHERE id = (SELECT id FROM complaint WHERE status = 'OPEN' ORDER BY number DESC LIMIT 1)
       RETURNING id`,
    );
    await db.query(
      `UPDATE outbox SET occurred_at = '2026-01-31T22:00:00.004Z'
       WHERE type = 'complaint.created.v1' AND payload->>'complaintId' = $1`,
      [rows[0].id],
    );
    console.log(`M: ${rows[0].id}`);
  } finally {
    await Promise.all([db, catalog, geo].map((client) => client.end()));
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
