// usage: node tester-b-signal.mjs <SIGNAL> <group|pid> <triggerRegex|-> <delayMs> <pnpm script> [args]
import { spawn, execFileSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';

const [signal, target, trigger, delay, ...args] = process.argv.slice(2);
const sh = (c, a) => execFileSync(c, a, { encoding: 'utf8' }).trim();
const started = Date.now();
let out = '';
let armed = false;
let sentAt = null;
let exitAt = null;
let atExit = '';
const child = spawn('pnpm', ['-s', ...args], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
const fire = () => {
  armed = true;
  setTimeout(() => {
    if (exitAt) return;
    sentAt = Date.now();
    process.kill(target === 'group' ? -child.pid : child.pid, signal);
  }, Number(delay));
};
if (trigger === '-') fire();
const onData = (d) => {
  out += d;
  if (!armed && new RegExp(trigger).test(out)) fire();
};
child.stdout.on('data', onData);
child.stderr.on('data', onData);
child.on('exit', (code, sig) => {
  exitAt = Date.now();
  atExit = `code=${code} signal=${sig}`;
});
const members = () => {
  try {
    return sh('ps', ['-o', 'pid=,command=', '-g', String(child.pid)]);
  } catch {
    return '';
  }
};
child.on('close', () => {
  console.log(out.trim().split('\n').slice(-6).join('\n'));
  const timing = sentAt
    ? `signal sent at ${sentAt - started}ms, pnpm ended ${exitAt - sentAt}ms later, output closed ${Date.now() - sentAt}ms later`
    : 'signal NOT sent (command ended first)';
  console.log(`pnpm ${atExit}; ${timing}`);
  setTimeout(report, 1500);
});
function report() {
  const dir = process.env.BACKUP_DIR;
  const pg = 'msrp-bktest-acc-b-pg';
  const sessions =
    "select coalesce(string_agg(datname||':'||state||':'||left(query,30), ' | '),'none') from pg_stat_activity where pid<>pg_backend_pid() and backend_type='client backend'";
  console.log('  group members left:', members() || 'none');
  console.log('  check containers:', sh('docker', ['ps', '-a', '--filter', 'label=msrp.backup.folder', '--format', '{{.Names}} {{.Status}}']) || 'none');
  console.log('  dangling volumes:', sh('docker', ['volume', 'ls', '-qf', 'dangling=true']).split('\n').filter(Boolean).length);
  console.log('  pg_dump in server:', sh('docker', ['exec', pg, 'sh', '-c', 'cat /proc/[0-9]*/comm 2>/dev/null | grep -c pg_dump || true']));
  console.log('  client sessions:', sh('docker', ['exec', pg, 'psql', '-U', 'bk_owner', '-d', 'complaint', '-Atc', sessions]));
  console.log('  folder:', existsSync(`${dir}/.lock`) ? 'LOCK LEFT' : 'no lock', '| sets:', readdirSync(`${dir}/sets`).join(' '), '| files:', readdirSync(`${dir}/files`).length);
}
