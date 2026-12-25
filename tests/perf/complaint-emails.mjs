// stage1-emails AC-09 D-16, narrow: one closing for 200 followers while a password reset is
// requested. Four runs: the reset at once, the reset midway, complaint-service not answering, and
// complaint-service slower by 1 s per call. The limit is 30 s for the reset; the rest is recorded.
// Needs the API test stack without notification-service, which this script starts itself, because
// it puts a proxy between notification-service and complaint-service. The data stays, so the stack
// must be disposable:
// Prepare it with `pnpm --filter api-tests prepare:stack` each time: the admin signs in once.
//   cd tests/api && pnpm exec tsx --env-file=../../.env ../perf/complaint-emails.mjs
import { spawn } from 'node:child_process';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { HttpFaultProxy } from '../../packages/test-kit/src/index.ts';
import { submitted } from '../api/src/fixtures/complaints.ts';
import { enrol, signedInResident } from '../api/src/fixtures/people.ts';
import { evidence, done, member, placeOf, unitNamed } from '../api/src/fixtures/staff-work.ts';
import { ROOT, stackEnv, url } from '../api/stack/env.ts';
import { connect } from './complaint-data.mjs';

const FOLLOWERS = 200;
const AT_ONCE = 8;
const RESET_LIMIT_MS = 30_000;
const FINISH_LIMIT_MS = 360_000;
const env = stackEnv();

async function until(name, check, limitMs) {
  const startedAt = performance.now();
  for (;;) {
    if (await check()) return performance.now() - startedAt;
    if (performance.now() - startedAt > limitMs) throw new Error(`${name}: over ${limitMs} ms`);
    await pause(50);
  }
}
/** Runs the work for each number, a few at a time. */
async function inTurns(count, work) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const index = next++;
      results[index] = await work(index);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return results;
}
const found = async (query) => {
  const path = `/api/v1/search?limit=1&query=${encodeURIComponent(query)}`;
  return (await (await fetch(`http://localhost:8025${path}`)).json()).messages_count;
};

const proxy = await new HttpFaultProxy(url('complaint')).up();
const service = spawn('pnpm', ['--filter', 'notification-service', 'start:test'], {
  cwd: fileURLToPath(new URL('../../', import.meta.url)),
  env: { ...process.env, ...env, COMPLAINT_SERVICE_URL: proxy.url },
  stdio: 'ignore',
  detached: true,
});
process.env.PERF_NOTIFICATION_DATABASE_URL = env.NOTIFICATION_DATABASE_URL;
const db = await connect('PERF_NOTIFICATION_DATABASE_URL');
try {
  const ready = () =>
    fetch(`${url('notification')}/health/ready`).then(
      (it) => it.ok,
      () => false,
    );
  await until('notification-service', ready, 30_000);
  const road = await unitNamed('Road');
  const { visitor: root } = await enrol(ROOT.email, ROOT.password);
  const executor = await member(root, 'EXECUTOR', { units: [road] });
  const place = await placeOf(road);
  const author = await signedInResident();
  const followers = await inTurns(FOLLOWERS, signedInResident);
  console.log(`${FOLLOWERS} followers are registered`);

  const alone = await submitted(author.visitor, place);
  await done(executor, alone.id, 'take');
  const without = await timedClose(alone.id);

  const table = [];
  for (const run of [
    { name: 'reset at once' },
    { name: 'reset midway', midway: true },
    { name: 'complaint-service silent', silent: true },
    { name: 'complaint-service slow', slow: true },
  ]) {
    table.push(await measure(run));
  }
  console.table(table);
  console.log(`Closing without followers: ${Math.round(without)} ms`);

  async function timedClose(id) {
    const evidenceMediaIds = [await evidence(executor)];
    const startedAt = performance.now();
    await done(executor, id, 'close', { evidenceMediaIds });
    return performance.now() - startedAt;
  }

  async function measure({ name, midway, silent, slow }) {
    const { id } = await submitted(author.visitor, place);
    await inTurns(FOLLOWERS, (index) =>
      followers[index].visitor.call('PUT', `/complaints/${id}/subscription`, undefined, 204),
    );
    await done(executor, id, 'take');
    const rows = async () =>
      (
        await db.query(
          `SELECT d.status, count(*)::int AS n, min(d.sent_at) AS first, max(d.sent_at) AS last
           FROM complaint_delivery d JOIN complaint_notice n USING (event_id)
           WHERE n.complaint_id = $1 AND n.kind = 'closed' GROUP BY d.status`,
          [id],
        )
      ).rows;
    const sent = async () => (await rows()).find((it) => it.status === 'SENT')?.n ?? 0;

    const gate = silent ? proxy.holdRequest('', Infinity) : null;
    if (slow) proxy.delayRequest('', 1_000);
    let connections = 0;
    const watch = setInterval(() => {
      const query = `SELECT count(*)::int AS n FROM pg_stat_activity
                     WHERE datname = current_database() AND pid <> pg_backend_pid()`;
      db.query(query).then(
        ({ rows: [row] }) => (connections = Math.max(connections, row.n)),
        () => undefined,
      );
    }, 200);
    const closeMs = await timedClose(id);
    const closedAt = Date.now();
    if (midway) await until('midway', async () => (await sent()) > FOLLOWERS / 4, 60_000);
    if (silent) await gate.arrived();

    const { email, visitor } = followers[table.length];
    const query = `to:"${email}" subject:"Відновлення пароля"`;
    const before = await found(query);
    await visitor.post('/auth/password/forgot', { email }, 202);
    const waitingAtReset = FOLLOWERS + 1 - (await sent());
    const resetMs = await until(
      'reset email',
      async () => (await found(query)) > before,
      RESET_LIMIT_MS,
    );
    if (gate) {
      proxy.clear();
      gate.release();
    }
    const isDone = async () => (await sent()) === FOLLOWERS + 1;
    await until('all emails', isDone, FINISH_LIMIT_MS);
    clearInterval(watch);
    proxy.clear();
    const states = await rows();
    if (states.length !== 1) throw new Error('Some emails were not sent');
    // One email for the submission and one for each recipient of the closing.
    const inMail = await found(`"${id}"`);
    if (inMail !== FOLLOWERS + 2) throw new Error(`${inMail} emails instead of ${FOLLOWERS + 2}`);
    return {
      run: name,
      'close, ms': Math.round(closeMs),
      'waiting at reset': waitingAtReset,
      'reset email, ms': Math.round(resetMs),
      'first email, ms': Math.max(0, states[0].first - closedAt),
      'last email, ms': states[0].last - closedAt,
      'connections, most': connections,
    };
  }
} finally {
  await db.end();
  process.kill(-service.pid, 'SIGTERM');
  await proxy.down();
}
