// Tester B helper for the lost-2FA-key journey: runs the services of the disposable copy with
// another 2FA key taken from the environment (LOST_K2), tries sign-in, resets the first admin
// with the documented command and signs in again. Writes no file. Run: node <this file> <copy> <st>
import { spawn, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const [copy, st] = process.argv.slice(2);
const env = parseEnv(readFileSync(`${st}/.env`, 'utf8'));
if (env.BACKUP_POSTGRES_CONTAINER !== 'msrp-bktest-accb-pg') throw new Error('another system');
const full = { PATH: process.env.PATH, DOCKER_HOST: process.env.DH, ...env, TOTP_ENCRYPTION_KEY: process.env.LOST_K2 };
const logs = [];
const children = ['geo', 'catalog', 'identity', 'media', 'complaint', 'notification', 'gateway'].map((s) => {
  const cwd = `${copy}/services/${s === 'gateway' ? 'api-gateway' : `${s}-service`}`;
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], { cwd, env: full, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => logs.push(`${s} ${d}`));
  return child;
});
const B = `http://127.0.0.1:${env.API_GATEWAY_PORT}/api/v1`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b32 = (s) => {
  let bits = '';
  for (const c of s) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)));
};
const totp = (s) => {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac('sha1', b32(s)).update(c).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
};
const call = async (method, path, { cookie, body } = {}) => {
  const r = await fetch(B + path, { method, headers: { origin: 'http://localhost:5173', 'x-msrp-csrf': '1', ...(cookie && { cookie }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { s: r.status, j: json, c: r.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ') };
};
const show = (label, r) => console.log(label, r.s, JSON.stringify(r.j).slice(0, 160));
const login = (email) => call('POST', '/staff/auth/login', { body: { email, password: 'Sunny-Harbor-2026' } });
const second = (cookie, body) => call('POST', '/staff/auth/2fa', { cookie, body });
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${B}/cities`).then((r) => r.ok, () => false)) break;
    await sleep(1000);
  }
  await sleep(3000);
  let a = await login('root@example.test');
  show('admin password step', a);
  show('old authenticator', await second(a.c, { code: totp('OPVV74BDGCW4ML36MOAO4IM4Y3RC7Y24') }));
  const p = await login('staff-297e3deb58aa@example.test');
  show('portal admin recovery code', await second(p.c, { recoveryCode: 'WKTU-S82Z-B8CM-C6KJ' }));
  console.log('--- pnpm staff:reset-admin-2fa');
  try {
    console.log(execFileSync('pnpm', ['staff:reset-admin-2fa', '--', '--email', 'root@example.test'], { cwd: copy, env: { ...process.env, ...full }, encoding: 'utf8' }));
  } catch (error) {
    console.log('exit', error.status, error.stdout, error.stderr);
  }
  a = await login('root@example.test');
  show('admin password step', a);
  if (a.j.next === 'SETUP') {
    const setup = await call('POST', '/staff/auth/2fa/setup', { cookie: a.c });
    console.log('setup', setup.s);
    const done = await call('POST', '/staff/auth/2fa/confirm', { cookie: a.c, body: { code: totp(setup.j.secret) } });
    console.log('confirm', done.s, Object.keys(done.j ?? {}).join(','));
  }
  console.log('--- error lines of services');
  console.log(logs.join('').split('\n').filter((l) => /"level":(50|60)/.test(l)).map((l) => l.slice(0, 250)).slice(-6).join('\n'));
} finally {
  for (const child of children) child.kill('SIGTERM');
  await sleep(3000);
}
process.exit(0);
