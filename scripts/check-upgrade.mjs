/**
 * stage2-facts AC-03 and AC-09: does a started installation have the facts of all its complaints?
 * Only reads. Takes the containers of `COMPOSE_PROJECT_NAME`, or those of development.
 *   node scripts/check-upgrade.mjs [--overdue 300] [--submitted <id>=<time>] [--closed <id>]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs, parseEnv } from 'node:util';

const root = new URL('../', import.meta.url);
const text = { type: /** @type {const} */ ('string') };
const { values } = parseArgs({ options: { overdue: text, submitted: text, closed: text } });

/** @param {string} database @param {string} sql */
const psql = (database, sql) =>
  execFileSync(
    'docker',
    [
      ...['compose', '--env-file', '.env', '-f', 'infra/compose/docker-compose.yml'],
      ...['exec', '-T', 'postgres', 'sh', '-c'],
      `psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d ${database} -At`,
    ],
    { cwd: root, input: sql, encoding: 'utf8', maxBuffer: 1024 ** 3 },
  ).trim();

/** @type {[string, boolean, string][]} */
const checks = [];
/** @param {string} name @param {boolean} isRight @param {unknown} [found] */
const check = (name, isRight, found = '') => checks.push([name, isRight, String(found)]);

const settings = parseEnv(readFileSync(new URL('.env', root), 'utf8'));
for (const service of ['ANALYTICS', 'COMPLAINT']) {
  const port = settings[`${service}_SERVICE_PORT`];
  const status = await fetch(`http://localhost:${port}/health/ready`).then(
    (answer) => answer.status,
    () => 'no answer',
  );
  check(`${service} answers on ${port}`, status === 200, status);
}
const limit = psql('postgres', 'SHOW max_connections');
check('PostgreSQL allows 200 connections', limit === '200', limit);

const known = psql(
  'complaint',
  `SELECT id, status, version, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.MS')
   FROM complaint ORDER BY id`,
);
const facts = psql(
  'analytics',
  `SELECT complaint_id, state, state_version,
     to_char(submitted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.MS')
   FROM complaint_fact ORDER BY complaint_id`,
);
const count = known === '' ? 0 : known.split('\n').length;
check('every complaint has its one fact, with state, version and time', known === facts, count);
const closed = psql(
  'complaint',
  `SELECT payload->>'complaintId', payload->>'resolutionNo' FROM outbox
   WHERE type = 'complaint.closed.v1' ORDER BY 1, 2`,
);
const closings = psql(
  'analytics',
  'SELECT complaint_id, resolution_no FROM complaint_closing ORDER BY 1, 2',
);
check(
  'every closing is there once',
  closed === closings,
  closings === '' ? 0 : closings.split('\n').length,
);
const complete = psql('analytics', 'SELECT completed_at IS NOT NULL FROM history_state');
check('the history is complete', complete === 't', complete);

if (values.overdue !== undefined) {
  const value = settings.COMPLAINT_OVERDUE_SECONDS;
  check('COMPLAINT_OVERDUE_SECONDS is unchanged', value === values.overdue, value);
}
if (values.submitted !== undefined) {
  const [id = '', time] = values.submitted.split('=');
  const line = facts.split('\n').find((it) => it.startsWith(id));
  check('the submission time is that of the complaint', line?.split('|')[3] === time, line);
}
if (values.closed !== undefined) {
  const line = facts.split('\n').find((it) => it.startsWith(String(values.closed)));
  check('W is closed', line?.split('|')[1] === 'CLOSED', line);
}

for (const [name, isRight, found] of checks) {
  console.log(`${isRight ? 'ok  ' : 'FAIL'} ${name}${found ? `: ${found}` : ''}`);
}
process.exitCode = checks.every(([, isRight]) => isRight) ? 0 : 1;
