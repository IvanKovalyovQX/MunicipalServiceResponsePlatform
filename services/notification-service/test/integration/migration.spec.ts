import { randomBytes, randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { expect, test } from 'vitest';
import { migrateNotificationDatabase } from '../../src/infrastructure/migrate.ts';
import { databaseUrl, emailsTo } from './environment.ts';
import { START, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
const drizzleFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

/** The migrations of step 1 only, as an installation has them before the upgrade. */
async function migrateAsBefore(connectionString: string): Promise<void> {
  const folder = await mkdtemp(join(tmpdir(), 'msrp-migrations-'));
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    await cp(drizzleFolder, folder, { recursive: true });
    const file = join(folder, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(file, 'utf8')) as { entries: unknown[] };
    await writeFile(file, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }));
    await migrate(drizzle(pool), { migrationsFolder: folder });
  } finally {
    await pool.end();
    await rm(folder, { recursive: true });
  }
}

test('AC-10 D-17: the upgrade only adds, and an account email that waited is still sent', async () => {
  const name = `notification_test_${randomBytes(6).toString('hex')}`;
  await suite.db.query(`CREATE DATABASE ${name}`);
  const url = new URL(databaseUrl);
  url.pathname = `/${name}`;
  const db = new pg.Pool({ connectionString: url.href, max: 1 });
  let app: INestApplication | undefined;
  try {
    await migrateAsBefore(url.href);
    const { event, recipient, emailRequestId } = suite.confirmation('upgrade');
    await db.query(
      `INSERT INTO delivery (event_id, correlation_id, kind, reference_id, status, attempts,
         next_attempt_at, last_error_code, created_at, sent_at)
       VALUES ($1, $2, 'email-confirmation', $3, 'PENDING', 1, $5, 'ECONNREFUSED', $5, NULL),
              ($4, $2, 'email-confirmation', $3, 'SENT', 1, $5, NULL, $5, $5)`,
      [event.eventId, event.correlationId, emailRequestId, randomUUID(), START],
    );
    const read = async (query: string) => (await db.query<Record<string, unknown>>(query)).rows;
    const rows = () => read('SELECT * FROM delivery ORDER BY event_id');
    const columns = () =>
      read(
        `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
         WHERE table_name = 'delivery' ORDER BY column_name`,
      );
    const [rowsBefore, columnsBefore] = [await rows(), await columns()];
    expect(rowsBefore).toHaveLength(2);
    await expect(db.query('SELECT 1 FROM complaint_notice')).rejects.toThrow('does not exist');

    await migrateNotificationDatabase(url.href);
    expect(await rows()).toEqual(rowsBefore);
    expect(await columns()).toEqual(columnsBefore);
    expect((await db.query('SELECT 1 FROM complaint_notice')).rowCount).toBe(0);
    expect((await db.query('SELECT 1 FROM complaint_delivery')).rowCount).toBe(0);

    app = await suite.start({ databaseUrl: url.href });
    const status = 'SELECT status, attempts FROM delivery WHERE event_id = $1';
    await expect
      .poll(async () => (await db.query(status, [event.eventId])).rows[0] as object, {
        timeout: 10_000,
      })
      .toEqual({ status: 'SENT', attempts: 2 });
    expect(await emailsTo(recipient)).toHaveLength(1);
  } finally {
    if (app) await suite.stop(app);
    await db.end();
    // Not forced: PostgreSQL waits a few seconds for connections that are just closing.
    await suite.db.query(`DROP DATABASE ${name}`);
  }
});
