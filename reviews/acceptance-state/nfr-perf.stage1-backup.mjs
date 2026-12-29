// Performance pass of stage1-backup. Usage: node <this> <create|check> <backup dir> <probe file> [idle seconds]
// Disposable system only. Keeps its samples in memory and prints a summary.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const S = '/private/tmp/claude-501/s/779546237886/scratchpad';
const COPY = `${S}/copy-perf`;
const PG = 'msrp-bktest-perf-pg';
const [command, backupDir, probeFile, idle = '8'] = process.argv.slice(2);
const require = createRequire(`${COPY}/tools/backup/package.json`);
const pg = require('pg');
const env = Object.fromEntries(
  readFileSync(`${COPY}/.env`, 'utf8')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
if (env.BACKUP_POSTGRES_CONTAINER !== PG || process.env.BACKUP_POSTGRES_CONTAINER)
  throw new Error('wrong source container');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8' }).trim().split('\n');
const later = (file, args) =>
  new Promise((r) => execFile(file, args, (e, out) => r(e ? '' : out)));
const state = () => ({
  containers: docker('ps', '-a', '--format', '{{.Names}}'),
  volumes: docker('volume', 'ls', '-q'),
  tmp: readdirSync(tmpdir()),
});
const before = state();

// Connections and backend types, about every 10 ms.
const sampler = spawn('docker', [
  ...['exec', '-i', '-e', 'PGAPPNAME=perfsampler', PG],
  ...['timeout', '100', 'psql', '-XAtq', '-U', 'bk_owner', '-d', 'postgres'],
]);
let samples = '';
sampler.stdout.on('data', (d) => (samples += d));
sampler.stdin.end(
  `select extract(epoch from clock_timestamp())::numeric(20,3), coalesce(string_agg(backend_type||','||coalesce(application_name,'')||','||coalesce(datname,''), ';'),'') from pg_stat_activity where pid <> pg_backend_pid() and datname is not null \\watch i=0.01\n`,
);

// Latency of simple queries on complaint and geo.
const open = async (url) => {
  const client = new pg.Client({ connectionString: url, application_name: 'perfprobe' });
  await client.connect();
  return client;
};
const complaint = await open(env.COMPLAINT_DATABASE_URL);
const geo = await open(env.GEO_DATABASE_URL);
const ids = (await complaint.query('select id from complaint limit 500')).rows.map((r) => r.id);
const objects = (await geo.query('select id from geo_object limit 500')).rows.map((r) => r.id);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const queries = {
  complaintById: () =>
    complaint.query('select id, status from complaint where id = $1', [pick(ids)]),
  complaintList: () =>
    complaint.query('select id, number from complaint order by created_at desc limit 20'),
  complaintWriteRolledBack: async () => {
    await complaint.query('begin');
    await complaint.query("set local lock_timeout = '5s'");
    await complaint.query('update complaint set is_priority = is_priority where id = $1', [
      pick(ids),
    ]);
    await complaint.query('rollback');
  },
  geoById: () => geo.query('select id from geo_object where id = $1', [pick(objects)]),
  geoSpatial: () =>
    geo.query(
      'select id from district where ST_Contains(boundary, ST_SetSRID(ST_MakePoint(30.52,50.45),4326))',
    ),
};
let done = false;
const latencies = [];
const probing = (async () => {
  while (!done) {
    for (const [name, run] of Object.entries(queries)) {
      const [at, t] = [Date.now(), performance.now()];
      await run();
      latencies.push({ at, name, ms: performance.now() - t });
    }
    await sleep(50);
  }
})();

// Memory of the check container (cgroup) and of the processes on this computer.
const container = { samples: 0, peak: 0, current: 0, settings: '' };
const rss = {};
const monitoring = (async () => {
  while (!done) {
    const names = await later('docker', [
      ...['ps', '--filter', 'name=msrp-backup-check-', '--format', '{{.Names}}'],
    ]);
    for (const name of names.split('\n').filter(Boolean)) {
      container.settings ||= (
        await later('docker', [
          ...['inspect', '-f'],
          '{{.HostConfig.Memory}} swap={{.HostConfig.MemorySwap}} net={{.HostConfig.NetworkMode}} {{json .HostConfig.Tmpfs}}',
          name,
        ])
      ).trim();
      const out = await later('docker', [
        ...['exec', name, 'cat', '/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory.current'],
      ]);
      const [peak, current] = out.split('\n').map(Number);
      if (peak) {
        container.samples += 1;
        container.peak = Math.max(container.peak, Math.round(peak / 2 ** 20));
        container.current = Math.max(container.current, Math.round(current / 2 ** 20));
      }
    }
    for (const line of (await later('ps', ['-axo', 'rss=,command='])).split('\n')) {
      const [, kb, cmd] = line.match(/^\s*(\d+)\s+(.*)$/) ?? [];
      const kind = /^node .*backup\/bin\.mjs/.test(cmd ?? '')
        ? 'tool'
        : /^docker (exec -i msrp-backup-check|exec -i msrp-bktest-perf-pg sh)/.test(cmd ?? '')
          ? 'dockerCli'
          : null;
      if (kind) rss[kind] = Math.max(rss[kind] ?? 0, Math.round(kb / 1024));
    }
    await sleep(150);
  }
})();

await sleep(Number(idle) * 1000);
const since = new Date(Date.now() - 500).toISOString();
const t0 = Date.now();
const tool = spawn(
  '/usr/bin/time',
  [
    ...['-l', 'node', '--import', `${COPY}/tools/backup/test/support/probe.mjs`],
    ...['tools/backup/bin.mjs', command],
  ],
  {
    cwd: COPY,
    env: {
      ...process.env,
      BACKUP_CHECK_MEMORY_MB: '2048',
      BACKUP_DIR: backupDir,
      BKTEST_PROBE: probeFile,
    },
  },
);
let out = '';
let err = '';
tool.stdout.on('data', (d) => {
  for (const line of String(d).split('\n').filter(Boolean)) {
    out += `[+${((Date.now() - t0) / 1000).toFixed(1)}s] ${line}\n`;
    if (line.startsWith('Source:') && !line.includes(`container ${PG},`)) tool.kill('SIGINT');
  }
});
tool.stderr.on('data', (d) => (err += d));
const code = await new Promise((r) => tool.on('close', r));
const t1 = Date.now();
await sleep(1500);
done = true;
await Promise.all([probing, monitoring]);
await complaint.end();
await geo.end();
docker(
  ...['exec', PG, 'psql', '-XAtq', '-U', 'bk_owner', '-d', 'postgres', '-c'],
  "select count(pg_terminate_backend(pid)) from pg_stat_activity where application_name='perfsampler'",
);

console.log(`command=${command} exit=${code} wall=${((t1 - t0) / 1000).toFixed(1)}s`);
console.log(out);
console.log(
  'time -l:',
  err.split('\n').filter((l) => /maximum resident|peak memory footprint/.test(l)).join(' | ').replace(/ +/g, ' '),
);
console.log(
  'probe:',
  readFileSync(probeFile, 'utf8').split('\n').filter((l) => l.includes('maxRss')).join(' '),
);
console.log('ps peak RSS MB:', JSON.stringify(rss));
if (command === 'check') console.log('check container:', JSON.stringify(container));

// Sampled activity.
const max = {};
const seen = {};
let count = 0;
let first;
let last;
for (const line of samples.split('\n')) {
  const [time, rest] = line.split('|');
  if (rest === undefined) continue;
  count += 1;
  first ??= Number(time);
  last = Number(time);
  const rows = rest.split(';').filter(Boolean).map((x) => x.split(','));
  const tally = {};
  for (const [type, app] of rows) {
    if (app.startsWith('perf')) continue;
    seen[`${type}/${app}`] = (seen[`${type}/${app}`] ?? 0) + 1;
    tally[`type ${type}`] = (tally[`type ${type}`] ?? 0) + 1;
    if (type === 'client backend' && (app === 'msrp-backup' || app === 'pg_dump'))
      tally.ours = (tally.ours ?? 0) + 1;
  }
  for (const [k, v] of Object.entries(tally)) max[k] = Math.max(max[k] ?? 0, v);
}
console.log(`samples=${count} interval=${(((last - first) / (count - 1)) * 1000).toFixed(1)}ms`);
console.log('sampled max:', JSON.stringify(max));
console.log('sampled rows seen:', JSON.stringify(seen));

// Exact sessions from the server log.
const log = await new Promise((r) =>
  execFile('docker', ['logs', '--since', since, PG], { maxBuffer: 1 << 26 }, (e, o, x) => r(o + x)),
);
const sessions = new Map();
for (const line of log.split('\n')) {
  const m = line.match(/^(\S+ \S+) \S+ \[(\d+)\] (.*)$/);
  if (!m) continue;
  const at = Date.parse(`${m[1].replace(' ', 'T')}Z`);
  const [, , pid, text] = m;
  if (text.includes('connection received')) sessions.set(pid, { from: at });
  const app = text.match(/connection authorized:.*application_name=(\S+)/)?.[1];
  if (app && sessions.has(pid)) sessions.get(pid).app = app;
  if (text.includes('disconnection') && sessions.has(pid)) sessions.get(pid).to = at;
}
const peakOf = (filter) => {
  const events = [...sessions.values()]
    .filter(filter)
    .flatMap((s) => [[s.from, 1], [s.to ?? Infinity, -1]])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let [open, peak] = [0, 0];
  for (const [, delta] of events) peak = Math.max(peak, (open += delta));
  return peak;
};
const total = {};
for (const s of sessions.values()) total[s.app ?? 'none'] = (total[s.app ?? 'none'] ?? 0) + 1;
console.log(
  'log sessions by app:',
  JSON.stringify(total),
  'peak msrp-backup+pg_dump:',
  peakOf((s) => s.app === 'msrp-backup' || s.app === 'pg_dump'),
  'peak every non-perf app:',
  peakOf((s) => s.app && !s.app.startsWith('perf')),
);

const q = (v) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length
    ? `n=${s.length} p50=${s[s.length >> 1].toFixed(1)} p95=${s[Math.floor(s.length * 0.95)].toFixed(1)} max=${s.at(-1).toFixed(1)}`
    : 'n=0';
};
for (const name of Object.keys(queries)) {
  const of = latencies.filter((l) => l.name === name);
  console.log(
    `latency ms ${name}: idle ${q(of.filter((l) => l.at < t0).map((l) => l.ms))} | during ${q(of.filter((l) => l.at >= t0 && l.at <= t1).map((l) => l.ms))}`,
  );
}

const after = state();
for (const key of Object.keys(after)) {
  const added = after[key].filter((x) => !before[key].includes(x));
  const gone = before[key].filter((x) => !after[key].includes(x));
  console.log(`${key}: added=${JSON.stringify(added)} gone=${JSON.stringify(gone)}`);
}
const du = (dir) =>
  readdirSync(dir, { withFileTypes: true }).reduce(
    (sum, e) =>
      sum + (e.isDirectory() ? du(join(dir, e.name)) : statSync(join(dir, e.name)).size),
    0,
  );
console.log(
  `backup dir: ${(du(backupDir) / 1e9).toFixed(3)} GB, top=${readdirSync(backupDir)}, sets=${readdirSync(join(backupDir, 'sets')).map((n) => `${n}(${(du(join(backupDir, 'sets', n)) / 1e6).toFixed(1)} MB: ${readdirSync(join(backupDir, 'sets', n)).length} files)`)}`,
);
console.log(
  'left in source:',
  docker(
    ...['exec', PG, 'psql', '-XAtq', '-U', 'bk_owner', '-d', 'postgres', '-c'],
    "select application_name, count(*) from pg_stat_activity where backend_type='client backend' and pid<>pg_backend_pid() group by 1",
  ),
  'processes:',
  docker('top', PG).filter((l) => /pg_dump|timeout/.test(l)).length,
);
process.exit(0);
