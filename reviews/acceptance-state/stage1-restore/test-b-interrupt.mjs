// Tester B helper: runs backup:restore on the disposable copy and interrupts it at one moment.
// node test-b-interrupt.mjs <db|files|rename|open> <SIGINT|SIGTERM|SIGKILL|stop-pg> <set>
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';

const S = '/private/tmp/claude-501/s/779546237886/scratchpad';
const env = parseEnv(readFileSync(`${S}/st-accb/.env`, 'utf8'));
if (env.BACKUP_POSTGRES_CONTAINER !== 'msrp-bktest-accb-pg') throw new Error('another system');
const req = createRequire(`${S}/copy-accb/tools/backup/package.json`);
const pg = req('pg');
const aws = req('@aws-sdk/client-s3');
const [phase, sig, set] = process.argv.slice(2);
const url = new URL(env.IDENTITY_DATABASE_URL);
url.pathname = '/postgres';
const db = new pg.Client({ connectionString: url.href });
db.on('error', () => {});
await db.connect();
const s3 = new aws.S3Client({ endpoint: env.S3_ENDPOINT, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY } });
const child = spawn('pnpm', ['--silent', 'backup:restore', '--set', set], { cwd: `${S}/copy-accb`, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
let out = '';
child.stdout.on('data', (d) => (out += d));
child.stderr.on('data', (d) => (out += d));
child.stdin.end(`${set}\n`);
let done = null;
child.on('close', (c, s) => (done = { c, s }));
const REAL = ['complaint', 'identity', 'catalog', 'geo', 'media', 'notification'].map((x) => `dst_${x}`);
let seenAll = false;
let hit = false;
const history = new Set();
const media = () => s3.send(new aws.ListObjectsV2Command({ Bucket: 'dst-media' })).then((r) => r.KeyCount, () => 0);
while (!done) {
  try {
    const rows = (await db.query('select datname, datallowconn from pg_database')).rows;
    const temps = rows.filter((r) => r.datname.startsWith('msrp_restore_'));
    const six = rows.filter((r) => REAL.includes(r.datname));
    const marker = rows.some((r) => r.datname === 'msrp_restore');
    if (temps.length >= 6) seenAll = true;
    const open = six.filter((r) => r.datallowconn).length;
    history.add(`temps=${temps.length} real=${six.length} open=${open} marker=${marker}`);
    const want =
      (phase === 'db' && temps.length > 0 && temps.length < 6 && !seenAll) ||
      (phase === 'files' && marker && (await media()) > 2) ||
      (phase === 'rename' && seenAll && temps.length < 6 && temps.length > 0) ||
      (phase === 'open' && seenAll && temps.length === 0 && marker && open > 0);
    if (!hit && want) {
      hit = true;
      if (sig === 'stop-pg') execFileSync('docker', ['stop', '-t', '0', 'msrp-bktest-accb-pg']);
      else process.kill(-child.pid, sig);
      console.log(`sent ${sig} at phase ${phase}`);
    }
  } catch {
    await new Promise((r) => setTimeout(r, 200));
  }
  await new Promise((r) => setTimeout(r, 2));
}
console.log(out.split('\n').filter((l) => !/^(PASS|Restored )/.test(l)).join('\n').trim());
console.log('end', JSON.stringify(done), 'hit', hit);
console.log([...history].join(' | '));
process.exit(0);
