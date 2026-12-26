// stage1-deadline AC-NFR-02 SLA-02, narrow: 10,000 overdue complaints among 100,000 are marked after
// the start while an executor works, and again across a stop in the middle of a run. The limits are
// 15 minutes for all marks and 4.8 s for an action; the rest is recorded.
// Needs the API test stack without complaint-service, which this script starts itself. The data
// stays, so the stack must be disposable:
// Prepare it with `pnpm --filter api-tests prepare:stack` each time: the admin signs in once.
//   cd tests/api && pnpm exec tsx --env-file=../../.env ../perf/complaint-overdue.mjs
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { submitted } from '../api/src/fixtures/complaints.ts';
import { emailsTo } from '../api/src/fixtures/mail.ts';
import { enrol, signedInResident } from '../api/src/fixtures/people.ts';
import { evidence, done, member, placeOf, unitNamed } from '../api/src/fixtures/staff-work.ts';
import { ROOT, stackEnv, url } from '../api/stack/env.ts';
import { build, connect, save } from './complaint-data.mjs';

const TOTAL = Number(process.env.TOTAL ?? 100_000);
const OVERDUE = Number(process.env.OVERDUE ?? 10_000);
const ACTIONS = 20;
const MARK_LIMIT_MS = 900_000;
const ACTION_LIMIT_MS = 4_800;
const STOP_LIMIT_MS = 30_000;
const DAY = 86_400_000;
const env = stackEnv();

async function until(name, check, limitMs, everyMs = 20) {
  const startedAt = performance.now();
  for (;;) {
    if (await check()) return performance.now() - startedAt;
    if (performance.now() - startedAt > limitMs) throw new Error(`${name}: over ${limitMs} ms`);
    await pause(everyMs);
  }
}
let service;
/** The program itself without a wrapper, so that the signal reaches it. */
async function start() {
  service = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: fileURLToPath(new URL('../../services/complaint-service/', import.meta.url)),
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
  const ready = () =>
    fetch(`${url('complaint')}/health/ready`).then(
      (it) => it.ok,
      () => false,
    );
  await until('complaint-service', ready, 30_000);
}
async function stop() {
  if (!service || service.exitCode !== null || service.signalCode !== null) return 0;
  const startedAt = performance.now();
  const child = service;
  const ended = once(child, 'exit');
  child.kill('SIGTERM');
  let isLate = false;
  const limit = setTimeout(() => {
    isLate = true;
    child.kill('SIGKILL');
  }, STOP_LIMIT_MS);
  await ended;
  clearTimeout(limit);
  if (isLate) throw new Error(`complaint-service did not stop in ${STOP_LIMIT_MS} ms`);
  return performance.now() - startedAt;
}

process.env.PERF_COMPLAINT_DATABASE_URL = env.COMPLAINT_DATABASE_URL;
const db = await connect('PERF_COMPLAINT_DATABASE_URL');
const watcher = await connect('PERF_COMPLAINT_DATABASE_URL');
const one = async (text, values) => (await db.query(text, values)).rows[0];
const results = {};
let watch;
try {
  await start();
  const road = await unitNamed('Road');
  const { visitor: root } = await enrol(ROOT.email, ROOT.password);
  const executor = await member(root, 'EXECUTOR', { units: [road] });
  const place = await placeOf(road);
  const author = await signedInResident();
  const closing = await submitted(author.visitor, place);
  await done(executor, closing.id, 'take');
  const evidenceMediaIds = [await evidence(executor)];
  // Of the registration and of the submission, so that the next one is about the closing.
  const mails = async () => (await emailsTo(author.email)).length;
  await until('the first emails', async () => (await mails()) === 2, 60_000, 200);
  await stop();

  const object = await author.visitor.json(author.visitor.get(`/objects/${place.objectId}`, 200));
  const { type, title, detail, districtName, cityId, districtId } = object;
  const authors = Array.from({ length: 5_000 }, () => randomUUID());
  const make = async (count, isLate) => {
    const { rows } = await db.query(
      "SELECT nextval('complaint_number')::int AS number FROM generate_series(1, $1)",
      [count],
    );
    const ids = [];
    for (let from = 0; from < count; from += 5_000) {
      const built = rows.slice(from, from + 5_000).map(({ number }, offset) => {
        const index = from + offset;
        const active = index % 5 === 0 ? 'IN_PROGRESS' : 'OPEN';
        const ended = index % 10 === 0 ? 'REJECTED' : 'CLOSED';
        return build({
          ...{ number, authorId: authors[index % authors.length], isOverdue: isLate },
          ...{ status: isLate ? active : ended, unitId: road.id },
          place: {
            ...{ city: { id: cityId, timezone: 'Europe/Kyiv' }, districtId },
            ...{ objectId: place.objectId, snapshot: { type, title, detail, districtName } },
          },
          category: { id: place.categoryId, name: { uk: 'Дороги', en: 'Roads' } },
          createdAt: Date.now() - 20 * DAY - (index % 600) * DAY - index,
        });
      });
      await save(db, built);
      ids.push(...built.map(({ complaint }) => complaint));
    }
    return ids;
  };
  await make(TOTAL - OVERDUE, false);
  const late = await make(OVERDUE, true);
  await db.query('ANALYZE');

  await db.query('DROP INDEX complaint_overdue');
  let startedAt = performance.now();
  await db.query(`CREATE INDEX complaint_overdue ON complaint (due_at, id)
    WHERE status IN ('OPEN', 'IN_PROGRESS') AND NOT is_priority`);
  results['index build, ms'] = performance.now() - startedAt;

  /** Every complaint of the test is marked with one entry and one event, or not at all. */
  const state = async (ids) => {
    const found = await one(
      `SELECT count(*) FILTER (WHERE is_priority AND entries = 1 AND events = 1)::int AS once,
         count(*) FILTER (WHERE NOT is_priority AND entries = 0 AND events = 0)::int AS never,
         count(*)::int AS "all"
       FROM (SELECT c.is_priority, coalesce(l.n, 0) AS entries, coalesce(o.n, 0) AS events
             FROM complaint c
             LEFT JOIN (SELECT complaint_id, count(*) AS n FROM complaint_log
                        WHERE action = 'overdue' GROUP BY 1) l ON l.complaint_id = c.id
             LEFT JOIN (SELECT (payload->>'complaintId')::uuid AS id, count(*) AS n FROM outbox
                        WHERE type = 'complaint.overdue.v1' GROUP BY 1) o ON o.id = c.id
             WHERE c.id = ANY ($1)) AS marks`,
      [ids],
    );
    if (found.once + found.never !== found.all) throw new Error('Some are half marked');
    return found;
  };
  const left = async () =>
    (
      await one(`SELECT count(*)::int AS n FROM complaint
        WHERE status IN ('OPEN', 'IN_PROGRESS') AND NOT is_priority AND due_at <= now()`)
    ).n;
  let longest = 0;
  watch = setInterval(() => {
    // Only those that hold rows of complaints: the job and the actions, not the relay.
    const query = `SELECT coalesce(max(extract(epoch FROM clock_timestamp() - a.xact_start)), 0)
        ::float8 * 1000 AS ms FROM pg_stat_activity a
      WHERE a.datname = current_database() AND a.pid <> $1 AND EXISTS (SELECT 1 FROM pg_locks l
        WHERE l.pid = a.pid AND l.relation = 'complaint'::regclass AND l.mode = 'RowShareLock')`;
    watcher.query(query, [db.processID]).then(
      ({ rows: [row] }) => (longest = Math.max(longest, row.ms)),
      () => undefined,
    );
  }, 50);

  startedAt = performance.now();
  await start();
  const leftAtFirst = await left();
  if (leftAtFirst === 0) throw new Error('The run was over before the first action');
  const times = [];
  const timed = async (work) => {
    const from = performance.now();
    await work();
    times.push(performance.now() - from);
  };
  // From the whole run in turn, so that some are held by the job when they are taken.
  const waiting = late.filter(({ status }) => status === 'OPEN').sort((a, b) => a.dueAt - b.dueAt);
  const step = Math.floor(waiting.length / ACTIONS);
  const own = Array.from({ length: ACTIONS }, (_, index) => waiting[index * step]);
  await timed(() => done(executor, closing.id, 'close', { evidenceMediaIds }));
  const closedAt = performance.now();
  const leftAtClosing = await left();
  for (const { id } of own) await timed(() => done(executor, id, 'take'));
  const leftAfterActions = await left();
  await until('all marked', async () => (await left()) === 0, MARK_LIMIT_MS);
  results['all marked after the start, ms'] = performance.now() - startedAt;
  clearInterval(watch);
  results['left at the first action, closing, last action'] =
    `${leftAtFirst}, ${leftAtClosing}, ${leftAfterActions}`;
  results['longest action, ms'] = Math.max(...times);
  results['longest transaction with complaints, ms'] = longest;
  const ids = late.map(({ id }) => id);
  if ((await state(ids)).once !== OVERDUE) throw new Error('Not all are marked once');
  const isMailed = async () => (await mails()) > 2;
  await until('the email of the closing', isMailed, MARK_LIMIT_MS, 200);
  results['email of the closing, ms'] = performance.now() - closedAt;
  const unpublished = () =>
    one('SELECT count(*)::int AS n FROM outbox WHERE published_at IS NULL').then(({ n }) => n);
  await until('all published', async () => (await unpublished()) === 0, MARK_LIMIT_MS, 200);
  results['all events published after the start, ms'] = performance.now() - startedAt;

  await db.query('VACUUM ANALYZE complaint');
  const plan = await db.query(`EXPLAIN (ANALYZE, BUFFERS)
    SELECT * FROM complaint
    WHERE status IN ('OPEN', 'IN_PROGRESS') AND NOT is_priority AND due_at <= now()
    ORDER BY due_at, id LIMIT 100 FOR UPDATE SKIP LOCKED`);
  const text = plan.rows.map((row) => row['QUERY PLAN']).join('\n');
  if (!text.includes('complaint_overdue')) throw new Error(`Another index:\n${text}`);
  results['query without work, ms'] = Number(/Execution Time: ([\d.]+)/.exec(text)?.[1]);

  await stop();
  const second = (await make(OVERDUE, true)).map(({ id }) => id);
  // The script does what a person cannot: twenty actions and a stop inside one run.
  await start();
  const again = (
    await db.query(
      `SELECT id FROM complaint WHERE id = ANY ($1) AND status = 'OPEN'
     ORDER BY due_at DESC LIMIT $2`,
      [second, ACTIONS],
    )
  ).rows;
  times.length = 0;
  for (const { id } of again) await timed(() => done(executor, id, 'take'));
  results['stop, ms'] = await stop();
  const stopped = await state(second);
  results['marked at the stop, left'] = `${stopped.once}, ${stopped.never}`;
  if (stopped.once === 0 || stopped.never === 0) throw new Error('The stop was not inside a run');
  results['longest action before the stop, ms'] = Math.max(...times);
  startedAt = performance.now();
  await start();
  await until('the rest', async () => (await left()) === 0, MARK_LIMIT_MS);
  results['the rest after the second start, ms'] = performance.now() - startedAt;
  if ((await state(second)).once !== OVERDUE) throw new Error('Not all are marked once');
  const slowest = Math.max(results['longest action, ms'], Math.max(...times));
  if (slowest > ACTION_LIMIT_MS) throw new Error('An action was too slow');
} finally {
  clearInterval(watch);
  console.table(
    Object.fromEntries(
      Object.entries(results).map(([name, it]) => [
        name,
        { value: typeof it === 'number' ? Math.round(it * 10) / 10 : it },
      ]),
    ),
  );
  await db.end();
  await watcher.end();
  await stop();
}
