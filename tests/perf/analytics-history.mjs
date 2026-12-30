// stage2-facts, performance pass: analytics-service reads the history of about 100,000 complaints
// while residents read and submit, and then works off waiting events. The limits are 500 ms for the
// 95th percentile of requests (NFR-04), 5 connections, and 5 minutes for 1,000 events (NFR-06).
// Starts the API test stack itself. Its data stays, so prepare it before each run:
//   pnpm --filter api-tests prepare:stack
//   cd tests/api && pnpm exec tsx --env-file=../../.env ../perf/analytics-history.mjs
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { management } from '../../packages/test-kit/src/broker.ts';
import { accountId } from '../api/src/fixtures/media.ts';
import { signedInResident } from '../api/src/fixtures/people.ts';
import { LOGS, stackEnv, VHOST } from '../api/stack/env.ts';
import { services } from '../api/stack/services.ts';
import { fillHistory, placeIn } from './analytics-history-data.mjs';
import { connect, readyFiles } from './complaint-data.mjs';

const TOTAL = Number(process.env.TOTAL ?? 100_000);
const RESIDENTS = 20;
const QUEUE = 'analytics.complaints';
const P95_LIMIT_MS = 500;
const env = stackEnv();
const root = fileURLToPath(new URL('../../', import.meta.url));
const children = new Set();

async function until(name, check, limitMs, everyMs = 50) {
  const startedAt = performance.now();
  while (!(await check())) {
    if (performance.now() - startedAt > limitMs) throw new Error(`${name}: over ${limitMs} ms`);
    await pause(everyMs);
  }
  return performance.now() - startedAt;
}
const isUp = (address) =>
  fetch(address).then(
    ({ ok }) => ok,
    () => false,
  );
/** In a group of its own, so that the end reaches the program behind the shell too. */
async function start({ command, url: ready }) {
  if (await isUp(ready)) throw new Error(`Something already answers at ${ready}`);
  const child = spawn('sh', ['-c', command], {
    ...{ cwd: root, env: { ...process.env, ...env }, stdio: 'ignore', detached: true },
  });
  children.add(child);
  await until(ready, () => isUp(ready), 60_000);
  return child;
}
async function stop(child, address) {
  children.delete(child);
  process.kill(-child.pid, 'SIGTERM');
  if (address) await until('the end', async () => !(await isUp(address)), 30_000);
}

const p95 = (times) => {
  const sorted = [...times].sort((one, other) => one - other);
  return Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1] ?? Number.NaN);
};
const results = {};
const wrong = [];
const expectAtMost = (name, value, limit) => {
  results[name] = value;
  if (!(value <= limit)) wrong.push(`${name}: ${value}, limit ${limit}`);
};

mkdirSync(LOGS, { recursive: true });
Object.assign(process.env, env);
const [complaints, facts, media, catalog, geo] = await Promise.all(
  ['COMPLAINT', 'ANALYTICS', 'MEDIA', 'CATALOG', 'GEO'].map((name) =>
    connect(`${name}_DATABASE_URL`),
  ),
);
const one = async (client, text, values) => (await client.query(text, values)).rows[0];
let isWatching = true;
try {
  const all = services();
  const analytics = all.find(({ command }) => command.includes('analytics-service'));
  // Sign-in needs geo and catalog first, as in the usual start.
  for (const it of all.filter((other) => other !== analytics)) await start(it);

  const place = await placeIn(catalog, geo);
  let startedAt = performance.now();
  const events = await fillHistory(complaints, place, TOTAL);
  results['events in the history'] = events;
  results['filling, s'] = Math.round((performance.now() - startedAt) / 1000);

  const residents = [];
  for (let count = 0; count < RESIDENTS; count += 5) {
    residents.push(...(await Promise.all(Array.from({ length: 5 }, signedInResident))));
  }
  const ids = await Promise.all(residents.map(({ visitor }) => accountId(visitor, 'resident')));
  const files = await readyFiles(
    ...[media, place.city, ids, Array.from({ length: 8 }, () => 'PHOTO')],
  );
  const { rows: known } = await complaints.query('SELECT id FROM complaint LIMIT 500');

  /** Four residents read all the time. Submissions are few: a day has ten for each person. */
  async function load(isOver) {
    const reads = [];
    const submissions = [];
    const timed = async (times, expected, work) => {
      const begin = performance.now();
      const answer = await work();
      times.push(performance.now() - begin);
      if (answer.status() !== expected) wrong.push(`an answer ${answer.status()}`);
    };
    const reader = async ({ visitor }) => {
      for (let turn = 0; !isOver(); turn++) {
        const id = known[turn % known.length].id;
        const paths = [`/objects/${place.object}/complaints`, '/me/complaints'];
        for (const path of paths) await timed(reads, 200, () => visitor.get(path));
        // Not decided by the portal admin yet, so its page does not exist for others.
        await timed(reads, 404, () => visitor.get(`/me/complaints/${id}`));
      }
    };
    const author = async () => {
      for (let turn = 0; !isOver(); turn++) {
        const index = turn % residents.length;
        const mediaIds = [files.get(ids[index]).pop()?.id];
        if (!mediaIds[0]) return;
        const body = {
          ...{ objectId: place.object, categoryId: place.category, mediaIds },
          description: `Measured submission ${turn}`,
        };
        const headers = { 'idempotency-key': randomUUID() };
        await timed(submissions, 201, () =>
          residents[index].visitor.call('POST', '/complaints', body, undefined, headers),
        );
        await pause(150);
      }
    };
    await Promise.all([...residents.slice(0, 4).map(reader), author()]);
    return { reads, submissions };
  }

  const alone = performance.now() + 10_000;
  const before = await load(() => performance.now() > alone);
  results['reads without analytics, p95 ms'] = p95(before.reads);
  results['submissions without analytics, p95 ms'] = p95(before.submissions);

  const peak = { analytics: 0, all: 0 };
  const watcher = (async () => {
    while (isWatching) {
      const row = await one(
        facts,
        `SELECT count(*)::int AS "all", count(*) FILTER (WHERE datname = 'analytics_api'
           AND pid <> pg_backend_pid())::int AS analytics
         FROM pg_stat_activity WHERE backend_type = 'client backend'`,
      );
      for (const name of Object.keys(peak)) peak[name] = Math.max(peak[name], row[name]);
      await pause(50);
    }
  })();
  let isRead = false;
  startedAt = performance.now();
  let running = await start(analytics);
  const reading = until(
    'the history',
    async () =>
      (await one(facts, 'SELECT completed_at IS NOT NULL AS done FROM history_state')).done,
    900_000,
  ).finally(() => (isRead = true));
  const during = await load(() => isRead);
  await reading;
  results['time of the reading, s'] = Math.round((performance.now() - startedAt) / 100) / 10;
  expectAtMost('reads during the reading, p95 ms', p95(during.reads), P95_LIMIT_MS);
  expectAtMost('submissions during the reading, p95 ms', p95(during.submissions), P95_LIMIT_MS);
  results['requests during the reading'] = during.reads.length + during.submissions.length;
  const pages = readFileSync(new URL('complaint-service.log', LOGS), 'utf8')
    .split('\n')
    .filter((line) => line.includes('/internal/events/complaints'))
    .map((line) => JSON.parse(line));
  results.pages = pages.length;
  expectAtMost('slowest page, ms', Math.max(...pages.map((it) => it.durationMs)), 5_000);
  if (pages.length < events / 500) wrong.push('Not all pages were read');
  if (pages.some(({ status }) => status !== 200)) wrong.push('A page failed');

  const inQueue = async () =>
    (await (await management('GET', `queues/${VHOST}/${QUEUE}`)).json()).messages ?? 0;
  await until('the live events', async () => (await inQueue()) === 0, 60_000, 500);
  await pause(6_000);
  const wanted = await one(
    complaints,
    `SELECT count(*)::int AS complaints, count(*) FILTER (WHERE status = 'CLOSED')::int AS closings
     FROM complaint`,
  );
  const found = await one(
    facts,
    `SELECT (SELECT count(*)::int FROM complaint_fact) AS complaints,
       (SELECT count(*)::int FROM complaint_closing) AS closings`,
  );
  results.facts = `${found.complaints} complaints, ${found.closings} closings`;
  if (JSON.stringify(found) !== JSON.stringify(wanted)) wrong.push('The facts are not complete');

  for (const count of [1_000, 10_000]) {
    await stop(running, analytics.url);
    const processed = async () =>
      (await one(facts, 'SELECT count(*)::int AS n FROM processed_event')).n;
    const known = await processed();
    for (let sent = 0; sent < count; sent += 25) {
      await Promise.all(
        Array.from({ length: 25 }, () => {
          const data = {
            ...{ complaintId: randomUUID(), cityId: place.city, districtId: place.district },
            ...{ categoryId: place.category, unitId: place.unit },
          };
          const event = {
            ...{ eventId: randomUUID(), type: 'complaint.created.v1', data },
            ...{ occurredAt: new Date().toISOString(), correlationId: randomUUID() },
          };
          return management('POST', `exchanges/${VHOST}/amq.default/publish`, {
            ...{ routing_key: QUEUE, payload: JSON.stringify(event), payload_encoding: 'string' },
            properties: { delivery_mode: 2 },
          });
        }),
      );
    }
    await until('the queue', async () => (await inQueue()) >= count, 60_000, 500);
    const queue = await (await management('GET', `queues/${VHOST}/${QUEUE}`)).json();
    results['bytes of a waiting event'] = Math.round(queue.message_bytes / queue.messages);
    startedAt = performance.now();
    running = await start(analytics);
    await until('the events', async () => (await processed()) >= known + count, 600_000, 100);
    const seconds = Math.round((performance.now() - startedAt) / 100) / 10;
    if (count === 1_000) expectAtMost('1,000 waiting events, s', seconds, 300);
    else results['10,000 waiting events, s'] = seconds;
  }
  expectAtMost('connections of analytics-service', peak.analytics, 5);
  expectAtMost('connections of everything', peak.all, 200);
  isWatching = false;
  await watcher;
} finally {
  isWatching = false;
  for (const child of [...children]) await stop(child).catch(() => undefined);
  await pause(1_000);
  await Promise.all([complaints, facts, media, catalog, geo].map((client) => client.end()));
}
console.table(results);
for (const line of wrong) console.error(line);
console.log(wrong.length === 0 ? 'PASSED' : 'FAILED');
process.exitCode = wrong.length === 0 ? 0 : 1;
