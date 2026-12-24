/** Makes a clean stack for the API and browser tests. Run before the services start. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { management } from '@msrp/test-kit';
import pg from 'pg';
import { LOGS, ROOT, stackEnv, VHOST } from './env.ts';

const stack = stackEnv();
const env = { ...process.env, ...stack, SEED_SECOND_CITY: 'true' };
const root = new URL('../../../', import.meta.url);
const pnpm = (args: string[], input = '') =>
  execFileSync('pnpm', args, {
    cwd: root,
    env,
    input,
    stdio: ['pipe', 'inherit', 'inherit'],
  });

rmSync(LOGS, { recursive: true, force: true });
// Values of earlier runs would hide that this run recorded none.
rmSync(new URL('../known-values.log', LOGS), { force: true });
mkdirSync(LOGS, { recursive: true });

// Only these names, which nothing but this suite uses.
const admin = new URL(stack.IDENTITY_DATABASE_URL);
admin.pathname = '/postgres';
const client = new pg.Client({ connectionString: admin.href });
await client.connect();
for (const name of ['geo_api', 'identity_api', 'notification_api', 'catalog_api']) {
  await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${name}`);
}
await client.end();

await management('DELETE', `vhosts/${VHOST}`).catch(() => undefined);
await management('PUT', `vhosts/${VHOST}`, {});
const user = new URL(stack.RABBITMQ_URL).username;
const all = { configure: '.*', write: '.*', read: '.*' };
await management('PUT', `permissions/${VHOST}/${user}`, all);

pnpm(['db:migrate']);
pnpm(['db:seed']);
const options = ['--email', ROOT.email, '--name', 'Root', '--locale', 'uk'];
pnpm(['staff:create-admin', '--', ...options], `${ROOT.password}\n`);
