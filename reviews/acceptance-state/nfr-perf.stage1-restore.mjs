// Performance pass of stage1-restore: one timed restore on the disposable `perf` system.
// Usage: node <this> <output json>. Keys must be in the environment, TOTP_ENCRYPTION_KEY unset.
import { execFile, spawn } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const S = '/private/tmp/claude-501/s/779546237886/scratchpad';
const COPY = `${S}/copy-perf`;
const SET = '20261227T162648Z';
const PG = 'msrp-bktest-perf-pg';
const S3 = 'msrp-bktest-perf-s3';
const OWN = ['pg', 's3', 'mq', 'redis', 'mail', 'clamav'].map((n) => `msrp-bktest-perf-${n}`);
const [report] = process.argv.slice(2);
if (process.env.BACKUP_POSTGRES_CONTAINER || process.env.TOTP_ENCRYPTION_KEY)
  throw new Error('unexpected setting in the environment');
const sh = (file, args) =>
  new Promise((r) => execFile(file, args, { maxBuffer: 1 << 26 }, (e, out) => r(e ? '' : out)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = (s) => s.trim().split('\n').filter(Boolean);

const du = async () => {
  const pg = await sh('docker', ['exec', PG, 'sh', '-c', 'du -sk $PGDATA $PGDATA/pg_wal']);
  const s3 = await sh('docker', ['exec', S3, 'du', '-sk', '/data']);
  return {
    pg: Number(lines(pg)[0]?.split(/\s/)[0]),
    wal: Number(lines(pg)[1]?.split(/\s/)[0]),
    s3: Number(s3.split(/\s/)[0]),
  };
};
const memoryPeaks = async () =>
  Object.fromEntries(
    await Promise.all(
      OWN.map(async (name) => {
        const out = await sh('docker', [
          ...['exec', name, 'cat', '/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory.current'],
        ]);
        return [name, lines(out).map((v) => Math.round(v / 2 ** 20))];
      }),
    ),
  );
const state = async () => ({
  containers: lines(await sh('docker', ['ps', '-a', '--format', '{{.Names}}'])),
  volumes: lines(await sh('docker', ['volume', 'ls', '-q'])),
  tmp: readdirSync(tmpdir()),
});

const before = await state();
const beforeDisk = await du();
const beforePeaks = await memoryPeaks();
let t0 = Date.now();
const at = () => Number(((Date.now() - t0) / 1000).toFixed(2));

const psql = spawn('docker', [
  ...['exec', '-i', '-e', 'PGAPPNAME=perfsampler', PG],
  ...['timeout', '900', 'psql', '-XAtq', '-U', 'bk_owner', '-d', 'postgres'],
]);
const databaseSamples = [];
let rest = '';
psql.stdout.on('data', (d) => {
  const parts = (rest + d).split('\n');
  rest = parts.pop();
  for (const line of parts) databaseSamples.push([at(), line]);
});
psql.stdin.end(
  `select (select string_agg(datname||':'||datallowconn::int||':'||coalesce(pg_database_size(oid),0)/1024/1024, ',' order by datname) from pg_database where not datistemplate),
   (select coalesce(string_agg(datname||'/'||application_name||'/'||state||'/'||left(regexp_replace(query, E'\\\\s+', ' ', 'g'),40), ';'),'') from pg_stat_activity where pid<>pg_backend_pid() and backend_type='client backend') \\watch i=0.25\n`,
);

const stats = spawn('docker', ['stats', '--format', '{{.Name}}|{{.MemUsage}}|{{.CPUPerc}}']);
const statSamples = [];
const toMb = (s) => parseFloat(s) * (s.includes('GiB') ? 1024 : s.includes('KiB') ? 1 / 1024 : 1);
stats.stdout.on('data', (d) => {
  for (const line of String(d).split('\n')) {
    const [name, mem, cpu] = line.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split('|');
    if (!cpu || !name.startsWith('msrp-bktest-perf-')) continue;
    statSamples.push([at(), name, toMb(mem), parseFloat(cpu)]);
  }
});

let done = false;
const rss = [];
const disk = [];
const newContainers = new Set();
const watching = Promise.all([
  (async () => {
    while (!done) {
      for (const line of lines(await sh('ps', ['-axo', 'rss=,command=']))) {
        const [, kb, cmd] = line.match(/^\s*(\d+)\s+(.*)$/) ?? [];
        if (/^node .*backup\/bin\.mjs restore/.test(cmd ?? ''))
          rss.push([at(), Math.round(kb / 1024)]);
      }
      await sleep(100);
    }
  })(),
  (async () => {
    while (!done) {
      disk.push([at(), await du()]);
      for (const n of lines(await sh('docker', ['ps', '-a', '--format', '{{.Names}}'])))
        if (!before.containers.includes(n)) newContainers.add(n);
      await sleep(700);
    }
  })(),
]);
await sleep(3000);

// The command of `pnpm backup:restore`, under /usr/bin/time for the peak of its node process.
t0 = Date.now() - 0;
for (const list of [databaseSamples, statSamples, rss, disk]) list.length = 0;
const tool = spawn(
  '/usr/bin/time',
  ['-l', 'node', '--max-semi-space-size=1', 'tools/backup/bin.mjs', 'restore', '--set', SET],
  { cwd: COPY, env: process.env },
);
const output = [];
let err = '';
let buffered = '';
let targetOk = false;
tool.stdout.on('data', (d) => {
  const parts = (buffered + d).split('\n');
  buffered = parts.pop();
  for (const line of parts) {
    output.push([at(), line]);
    if (line.startsWith('Target:')) targetOk = line.startsWith(`Target: container ${PG},`);
    if (line.startsWith('Storage:') && !line.startsWith('Storage: 127.0.0.1:64428,'))
      targetOk = false;
    if (line.startsWith('Type the name')) tool.stdin.end(targetOk ? `${SET}\n` : 'stop\n');
  }
});
tool.stderr.on('data', (d) => (err += d));
const code = await new Promise((r) => tool.on('close', r));
const wall = at();
await sleep(3000);
done = true;
await watching;
stats.kill();
await sh('docker', [
  ...['exec', PG, 'psql', '-XAtq', '-U', 'bk_owner', '-d', 'postgres', '-c'],
  "select pg_terminate_backend(pid) from pg_stat_activity where application_name='perfsampler'",
]);
psql.kill();

const after = await state();
const afterDisk = await du();
const afterPeaks = await memoryPeaks();
const databases = await sh('docker', [
  ...['exec', PG, 'psql', '-XAtq', '-U', 'bk_owner', '-d', 'postgres', '-c'],
  "select datname, datallowconn, pg_size_pretty(pg_database_size(oid)) from pg_database where not datistemplate",
]);
writeFileSync(
  report,
  JSON.stringify({ t0, code, wall, output, err, rss, disk, statSamples, databaseSamples }),
);
console.log(`exit=${code} wall=${wall}s`);
for (const [t, line] of output) console.log(`[+${t}] ${line}`);
console.log('time -l:', lines(err).filter((l) => /maximum resident|peak memory/.test(l)).join(' |'));
console.log('other stderr:', lines(err).filter((l) => !/^\s+\d/.test(l)).slice(0, 8));
console.log('ps peak RSS MB:', Math.max(...rss.map((r) => r[1])), 'samples', rss.length);
console.log('memory.peak/current MB before:', JSON.stringify(beforePeaks));
console.log('memory.peak/current MB after:', JSON.stringify(afterPeaks));
for (const name of OWN) {
  const of = statSamples.filter((s) => s[1] === name);
  console.log(
    `stats ${name}: first=${of[0]?.[2].toFixed(0)} max=${Math.max(...of.map((s) => s[2])).toFixed(0)}MB cpuMax=${Math.max(...of.map((s) => s[3]))}% n=${of.length}`,
  );
}
for (const key of ['pg', 'wal', 's3']) {
  console.log(
    `disk ${key} KB: before=${beforeDisk[key]} peak=${Math.max(...disk.map((d) => d[1][key] || 0))} after=${afterDisk[key]}`,
  );
}
// When the set of databases or their openness changes.
let previous = '';
for (const [t, line] of databaseSamples) {
  const names = (line.split('|')[0] ?? '').replace(/:(\d+)(,|$)/g, '$2');
  if (names !== previous) console.log(`db [+${t}] ${names}`);
  previous = names;
}
console.log(
  'peak sum of database sizes MB:',
  Math.max(
    ...databaseSamples.map(([, l]) =>
      (l.split('|')[0] ?? '').split(',').reduce((s, d) => s + Number(d.split(':')[2] || 0), 0),
    ),
  ),
);
console.log('new containers during the run:', [...newContainers]);
for (const key of Object.keys(after)) {
  const added = after[key].filter((x) => !before[key].includes(x));
  const gone = before[key].filter((x) => !after[key].includes(x));
  console.log(`${key}: added=${JSON.stringify(added)} gone=${JSON.stringify(gone)}`);
}
console.log(databases);
process.exit(0);
