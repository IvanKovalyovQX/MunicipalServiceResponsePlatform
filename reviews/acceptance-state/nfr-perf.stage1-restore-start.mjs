// After the restore: starts the services of `perf`, times readiness, `backup:verify`, the outbox,
// the queues, the emails and the public API. Usage: node <this> <output json>. Services stay running.
import { execFile, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const S = '/private/tmp/claude-501/s/779546237886/scratchpad';
const COPY = `${S}/copy-perf`;
const SET = '20261227T162648Z';
const PG = 'msrp-bktest-perf-pg';
const API = 'http://127.0.0.1:64632/api/v1';
const MAIL = 'http://127.0.0.1:64423/api/v1/messages';
const [report] = process.argv.slice(2);
const sh = (file, args, options = {}) =>
  new Promise((r) =>
    execFile(file, args, { maxBuffer: 1 << 26, ...options }, (e, out, err) =>
      r({ code: e ? (e.code ?? 1) : 0, out, err }),
    ),
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = async (database, text) =>
  (
    await sh('docker', [
      ...['exec', PG, 'psql', '-XAtq', '-U', 'bk_owner', '-d', database, '-c', text],
    ])
  ).out.trim();

const complaints = (
  await sql(
    'dst_complaint',
    "select id from complaint where status='CLOSED' order by random() limit 10",
  )
).split('\n');
const objects = (
  await sql('dst_complaint', 'select object_id from complaint order by random() limit 10')
).split('\n');

const t0 = Date.now();
const at = () => Number(((Date.now() - t0) / 1000).toFixed(2));
let done = false;

const api = [];
const bodies = {};
const probe = async (kind, url) => {
  const start = performance.now();
  let status = 0;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    status = response.status;
    const text = await response.text();
    if (status === 200) bodies[kind] ??= text;
    else bodies[`${kind}:${status}`] ??= text.slice(0, 200);
  } catch {
    /* not listening yet */
  }
  api.push({ t: at(), kind, status, ms: Number((performance.now() - start).toFixed(1)) });
};
const probing = (async () => {
  for (let i = 0; !done; i++) {
    await probe('complaint', `${API}/complaints/${complaints[i % complaints.length]}`);
    await probe('ofObject', `${API}/objects/${objects[i % objects.length]}/complaints`);
    await sleep(500);
  }
})();

const queue = [];
const watching = (async () => {
  while (!done) {
    const unpublished = {};
    for (const name of ['complaint', 'media', 'identity', 'catalog', 'geo', 'notification']) {
      unpublished[name] = await sql(
        `dst_${name}`,
        "select case when to_regclass('public.outbox') is null then '-' else (xpath('/row/c/text()', query_to_xml('select count(*) filter (where published_at is null) || $q$/$q$ || count(*) as c from outbox', false, true, '')))[1]::text end",
      );
    }
    const pending = await sql(
      'dst_notification',
      "select (select count(*) from delivery where status='PENDING')+(select count(*) from complaint_delivery where status='PENDING')+(select count(*) from complaint_notice where status='PENDING')",
    );
    const listed = await sh('docker', [
      ...['exec', 'msrp-bktest-perf-mq', 'rabbitmqctl', '-q', 'list_queues', '--no-table-headers'],
      ...['name', 'messages', 'consumers'],
    ]);
    const queues = listed.out.trim().split('\n').filter(Boolean);
    const mail = await fetch(MAIL)
      .then((r) => r.json())
      .then((m) => m.total)
      .catch(() => null);
    queue.push({ t: at(), unpublished, pending, queues, mail });
    await sleep(2000);
  }
})();

// The check container that `verify` starts for the list of deleted accounts.
const check = { names: new Set(), peakMb: 0, samples: 0 };
const containers = (async () => {
  while (!done) {
    const found = await sh('docker', [
      ...['ps', '--filter', 'name=msrp-backup-check-', '--format', '{{.Names}}'],
    ]);
    for (const name of found.out.trim().split('\n').filter(Boolean)) {
      check.names.add(name);
      const peak = await sh('docker', ['exec', name, 'cat', '/sys/fs/cgroup/memory.peak']);
      const mb = Number(peak.out) / 2 ** 20;
      if (mb) {
        check.samples += 1;
        check.peakMb = Math.max(check.peakMb, Math.round(mb));
      }
    }
    await sleep(150);
  }
})();

const started = await sh(
  'pnpm',
  ['--silent', '--filter', 'backup', 'test:stack', 'start', 'perf', `${S}/st-perf`],
  { cwd: COPY, timeout: 420_000 },
);
const readyAt = at();
console.log(`start exit=${started.code} ready after ${readyAt}s: ${started.out.trim()}`);
if (started.code !== 0) console.log(started.err.slice(-2000));

const verifies = [];
let verifiedAt = null;
while (started.code === 0 && verifiedAt === null && at() < 420) {
  const from = at();
  const run = await sh(
    '/usr/bin/time',
    ['-l', 'node', 'tools/backup/bin.mjs', 'verify', '--set', SET],
    { cwd: COPY },
  );
  const rss = Number(run.err.match(/(\d+)\s+maximum resident/)?.[1] ?? 0);
  verifies.push({ from, to: at(), code: run.code, rssMb: Math.round(rss / 2 ** 20), out: run.out });
  if (run.code === 0) verifiedAt = at();
  else await sleep(5000);
}
// Long enough for the sweeps of the services, late events and emails.
await sleep(Number(process.env.QUIET_SECONDS ?? 60) * 1000);
done = true;
await Promise.all([probing, watching, containers]);

writeFileSync(report, JSON.stringify({ t0, readyAt, verifies, api, queue, bodies }));
for (const v of verifies)
  console.log(
    `verify ${v.from}-${v.to}s exit=${v.code} rss=${v.rssMb}MiB: ${v.out.trim().replaceAll('\n', ' / ')}`,
  );
console.log('check container of verify:', check.samples, 'samples, peak MiB', check.peakMb);
for (const kind of ['complaint', 'ofObject']) {
  const of = api.filter((a) => a.kind === kind);
  const ok = of.filter((a) => a.status === 200);
  const s = ok.map((a) => a.ms).sort((a, b) => a - b);
  const codes = {};
  for (const a of of) codes[a.status] = (codes[a.status] ?? 0) + 1;
  console.log(
    `api ${kind}: first 200 at ${ok[0]?.t}s; statuses ${JSON.stringify(codes)}; 200 ms p50=${s[s.length >> 1]} p95=${s[Math.floor(s.length * 0.95)]} max=${s.at(-1)}; non-200 after first 200: ${of.filter((a) => ok[0] && a.t > ok[0].t && a.status !== 200).length}`,
  );
}
let previous = '';
for (const q of queue) {
  const now = JSON.stringify([q.unpublished, q.pending, q.queues, q.mail]);
  if (now !== previous) console.log(`[+${q.t}] ${now}`);
  previous = now;
}
console.log(`watch samples=${queue.length}, last at ${queue.at(-1)?.t}s`);
console.log('bodies:', JSON.stringify(bodies).slice(0, 1500));
process.exit(0);
