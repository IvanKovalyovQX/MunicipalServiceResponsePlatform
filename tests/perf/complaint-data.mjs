// Shared by the complaint checks: a disposable database, generated complaints, measuring.
// Run with tsx, because the complaints are built by the domain model of complaint-service.
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { submitComplaint } from '../../services/complaint-service/src/domain/submit.ts';
import { SETTINGS } from '../../services/complaint-service/src/domain/fixtures.ts';
import { transition } from '../../services/complaint-service/src/domain/transitions.ts';
import { toColumns } from '../../services/complaint-service/src/infrastructure/complaint-rows.ts';
import { ownAddresses } from './own-address.mjs';

const require = createRequire(
  new URL('../../services/complaint-service/package.json', import.meta.url),
);
const pg = require('pg');

export const env = (/** @type {string} */ name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

/** For a database of a disposable system: refuses every address of the shared one. */
export async function connectOwn(/** @type {string} */ variable) {
  const { [variable]: url } = ownAddresses(variable);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

/**
 * For the checks of submissions, emails and overdue complaints, which use the `*_api` databases of
 * the shared server. The complaint log cannot be emptied, so only a database made for tests is
 * accepted.
 */
export async function connect(/** @type {string} */ variable) {
  const url = env(variable);
  if (!/_(acc_[a-f]|api|test)$/.test(new URL(url).pathname)) {
    throw new Error(`${variable} must name a disposable database`);
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

const DAY = 86_400_000;
const STAFF = randomUUID();
const clockAt = (/** @type {number} */ time) => ({ now: () => new Date(time) });

/**
 * One complaint with its history, as the domain decides it. An active one has its deadline ahead,
 * whatever its age, unless `isOverdue` is asked for.
 */
export function build(wish) {
  const { number, authorId, place, category, status, createdAt } = wish;
  const { staffId = STAFF, unitId = randomUUID(), isOverdue = false } = wish;
  const id = randomUUID();
  const report = { id: randomUUID(), ownerId: authorId, type: 'PHOTO', status: 'READY' };
  const files = [{ ...report, kind: 'REPORT', resolutionNo: null }];
  const steps = [
    submitComplaint(
      {
        ...{ id, number, authorId, city: place.city, districtId: place.districtId },
        object: { id: place.objectId, snapshot: place.snapshot },
        category: { ...category, isEnabled: true },
        ...{ unitId, submittedToday: 0, media: [report] },
        description: `Generated complaint ${number}. `.repeat(8),
      },
      SETTINGS,
      clockAt(createdAt),
    ),
  ];
  const act = (command, days) => {
    const { complaint } = steps.at(-1);
    const actor = { type: 'STAFF', id: staffId, role: 'EXECUTOR', revision: 1 };
    const clock = clockAt(createdAt + days * DAY);
    steps.push(
      transition(complaint, command, {
        ...{ actor, expectedVersion: complaint.version, settings: SETTINGS, clock },
      }),
    );
  };
  if (status === 'REJECTED') act({ action: 'reject', reason: 'SPAM', comment: 'Generated' }, 1);
  if (status === 'IN_PROGRESS' || status === 'CLOSED') act({ action: 'take' }, 1);
  if (status === 'CLOSED') {
    const evidence = { id: randomUUID(), ownerId: staffId, type: 'PHOTO', status: 'READY' };
    act({ action: 'close', evidence: [evidence] }, 2);
    files.push({ ...evidence, kind: 'EVIDENCE', resolutionNo: 1 });
  }
  const { complaint } = steps.at(-1);
  // Otherwise complaint-service would make most of them a priority while something is measured.
  const isWaiting = !isOverdue && (status === 'OPEN' || status === 'IN_PROGRESS');
  const dueAt = isWaiting ? new Date(Date.now() + 14 * DAY) : complaint.dueAt;
  return { complaint: { ...complaint, dueAt }, log: steps.map((step) => step.log), files, steps };
}

const insert = (client, table, columns, rows) =>
  client.query(
    `INSERT INTO ${table} (${columns}) SELECT ${columns}
     FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`,
    [JSON.stringify(rows)],
  );

/** Saves what `build` made, some thousands at a time. */
export async function save(client, built) {
  const complaints = built.map(({ complaint }) => toColumns(complaint));
  await client.query('BEGIN');
  await insert(client, 'complaint', Object.keys(complaints[0]).join(', '), complaints);
  const log = built.flatMap((item) =>
    item.log.map((entry) => ({
      ...{ complaint_id: entry.complaintId, actor_type: entry.actor.type },
      ...{ actor_id: entry.actor.id ?? null, action: entry.action },
      ...{ from_status: entry.fromStatus, to_status: entry.toStatus, payload: entry.payload },
      created_at: entry.createdAt,
    })),
  );
  await insert(client, 'complaint_log', Object.keys(log[0]).join(', '), log);
  const files = built.flatMap(({ complaint, files: own }) =>
    own.map((file, index) => ({
      ...{ complaint_id: complaint.id, media_id: file.id, position: index + 1 },
      ...{ media_type: file.type, kind: file.kind, resolution_no: file.resolutionNo },
      ...{ status: file.status, reason: null, is_hidden: false },
    })),
  );
  await insert(client, 'complaint_media', Object.keys(files[0]).join(', '), files);
  await client.query('COMMIT');
}

/** Files that media-service takes for uploaded and ready. Nothing opens them. */
export async function readyFiles(
  client,
  cityId,
  /** @type {string[]} */ owners,
  kinds,
  ownerType = 'RESIDENT',
) {
  const rows = owners.flatMap((owner) =>
    kinds.map((kind) => ({
      ...{ id: randomUUID(), owner_type: ownerType, owner_id: owner, city_id: cityId, kind },
      ...{ status: 'READY', size: 1000, limit_bytes: 10_485_760 },
    })),
  );
  await client.query(
    `INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, size, limit_bytes,
       file_key, preview_key, created_at, upload_expires_at, completed_at, finished_at, expires_at)
     SELECT id, owner_type, owner_id, city_id, kind, status, size, limit_bytes,
       id || '/1/file', id || '/1/preview', now(), now() + interval '15 minutes', now(), now(),
       now() + interval '1 day'
     FROM jsonb_populate_recordset(NULL::media, $1::jsonb)`,
    [JSON.stringify(rows)],
  );
  return Map.groupBy(rows, (row) => row.owner_id);
}

/** One request as the application sends it. */
export async function call(cookie, method, path, body, headers = {}) {
  const response = await fetch(`${env('GATEWAY_URL')}/api/v1${path}`, {
    method,
    headers: {
      ...{ origin: env('WEB_ORIGIN'), 'x-msrp-csrf': '1', 'content-type': 'application/json' },
      ...(cookie && { cookie }),
      ...headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

/** `count` requests, ten at a time. */
export async function measure(count, expected, request) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const index = next++;
      const started = performance.now();
      const { status } = await request(index);
      results.push({ ms: performance.now() - started, status });
    }
  };
  await Promise.all(Array.from({ length: 10 }, worker));
  const times = results.map(({ ms }) => ms).sort((a, b) => a - b);
  const at = (share) => Math.round(times[Math.ceil(times.length * share) - 1]);
  return {
    ...{ 'p50 ms': at(0.5), 'p95 ms': at(0.95), 'max ms': at(1), requests: times.length },
    errors: results.filter(({ status }) => status !== expected).length,
  };
}
