/** Creates missing databases. Works on a new volume and on one from an earlier version. */
import { execFileSync } from 'node:child_process';

const SERVICES = ['geo', 'identity', 'notification', 'catalog', 'media', 'complaint', 'analytics'];
const DATABASES = SERVICES.flatMap((name) => [name, `${name}_test`, `${name}_api`]);
const root = new URL('../', import.meta.url);

/** @param {string} sql */
const psql = (sql) =>
  execFileSync(
    'docker',
    [
      ...['compose', '--env-file', '.env', '-f', 'infra/compose/docker-compose.yml'],
      ...['exec', '-T', 'postgres', 'sh', '-c'],
      'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -At',
    ],
    { cwd: root, input: sql, encoding: 'utf8' },
  );

const existing = psql('SELECT datname FROM pg_database').split('\n');
for (const name of DATABASES.filter((database) => !existing.includes(database))) {
  psql(`CREATE DATABASE ${name}`);
  console.log(`Created database ${name}`);
}
