import { expect, test } from 'vitest';
import { INITIAL_REASONS } from '../../src/domain/initial-data.ts';
import { migrateCatalogDatabase } from '../../src/infrastructure/migrate.ts';
import { Admin, PRIVATE, text } from './admin-support.ts';
import { A, B, EAST, Harness, WEST, type Instance } from './harness.ts';

/** Takes away what migration 0004 adds, so that a test can run it again. */
async function withoutReasonAdmin(h: Harness): Promise<void> {
  await h.rows(`ALTER TABLE rejection_reason DROP CONSTRAINT rejection_reason_code_check,
    DROP COLUMN id, DROP COLUMN version`);
  await h.rows('ALTER TABLE unit DROP COLUMN overdue_threshold_percent');
}

test('AC-01 spec 5.6: a catalog of the previous version keeps everything', async () => {
  const h = await Harness.create();
  try {
    const service = await h.instance();
    await h.sync(service);
    await h.rows(`UPDATE category SET status = 'DISABLED' WHERE code = 'road'`);
    const before = await service.categories();

    // The database as the previous version left it.
    await withoutReasonAdmin(h);
    await h.rows('DROP TABLE catalog_audit_log');
    await h.rows('DROP FUNCTION refuse_change');
    await h.rows('ALTER TABLE category DROP COLUMN version, DROP COLUMN disabled_at');
    await h.rows('ALTER TABLE department DROP COLUMN version, DROP COLUMN deleted_at');
    await h.rows('DELETE FROM drizzle.__drizzle_migrations WHERE created_at > 1798149600000');
    const old = await h.rows('SELECT * FROM category ORDER BY id');

    await migrateCatalogDatabase(h.databaseUrl);
    const rows = await h.rows('SELECT * FROM category ORDER BY id');
    expect(rows).toEqual(old.map((row) => ({ ...row, version: 1, disabled_at: null })));
    const migrated = await service.categories();
    expect(migrated).toEqual(before);
    const pl = new Admin(h, service.url);
    const road = await pl.see('Road surfacing');
    expect(await pl.changed(road, { enabled: true })).toMatchObject({ enabled: true, version: 2 });
    const now = [await h.snapshot(), await h.rows('SELECT * FROM drizzle.__drizzle_migrations')];
    await migrateCatalogDatabase(h.databaseUrl);
    const again = [await h.snapshot(), await h.rows('SELECT * FROM drizzle.__drizzle_migrations')];
    expect(again).toEqual(now);
  } finally {
    await h.close();
  }
});

test('stage1-admin-departments AC-11 spec 5.4: departments and records of the previous version stay', async () => {
  const h = await Harness.create();
  try {
    const service = await h.instance();
    await h.sync(service);
    const pl = new Admin(h, service.url);
    await pl.changed(await pl.see('Road surfacing'), { enabled: false });

    // The database as the previous version left it, which knew only categories.
    await withoutReasonAdmin(h);
    await h.rows('ALTER TABLE department DROP COLUMN version, DROP COLUMN deleted_at');
    await h.rows(`ALTER TABLE catalog_audit_log DROP CONSTRAINT catalog_audit_log_entity_type_check,
      ADD CONSTRAINT catalog_audit_log_entity_type_check CHECK (entity_type IN ('CATEGORY'))`);
    await h.rows('DELETE FROM drizzle.__drizzle_migrations WHERE created_at > 1798214400000');
    const read = () =>
      Promise.all([
        h.rows('SELECT * FROM department ORDER BY id'),
        h.rows('SELECT * FROM catalog_audit_log ORDER BY id'),
        h.rows('SELECT * FROM category ORDER BY id'),
      ]);
    const [departments, records, categories] = await read();
    expect(records).toHaveLength(1);

    await migrateCatalogDatabase(h.databaseUrl);
    expect(await read()).toEqual([
      departments.map((row) => ({ ...row, version: 1, deleted_at: null })),
      ...[records, categories],
    ]);
    const { id } = await pl.addedDepartment();
    expect((await pl.deleteDepartment(id, 1)).status).toBe(204);
    await expect(h.rows('DELETE FROM catalog_audit_log')).rejects.toThrow('append-only');
  } finally {
    await h.close();
  }
});

test('stage1-admin-settings AC-10 spec 5.3: records of the previous version stay, and settings can be recorded', async () => {
  const h = await Harness.create();
  try {
    const service = await h.instance();
    await h.sync(service);
    const pl = new Admin(h, service.url);
    await pl.changed(await pl.see('Road surfacing'), { enabled: false });
    await pl.addedDepartment();

    // The database as the previous version left it.
    await withoutReasonAdmin(h);
    await h.rows(`ALTER TABLE catalog_audit_log DROP CONSTRAINT catalog_audit_log_entity_type_check,
      ADD CONSTRAINT catalog_audit_log_entity_type_check
      CHECK (entity_type IN ('CATEGORY', 'DEPARTMENT'))`);
    await h.rows('DELETE FROM drizzle.__drizzle_migrations WHERE created_at > 1798279200000');
    const read = () =>
      Promise.all([
        h.rows('SELECT * FROM catalog_audit_log ORDER BY id'),
        h.rows('SELECT * FROM setting ORDER BY city_id, key'),
      ]);
    const before = await read();
    expect(before[0]).toHaveLength(2);
    await expect(pl.savedSettings({ maxPhotos: 6 })).rejects.toThrow('503');

    await migrateCatalogDatabase(h.databaseUrl);
    expect(await read()).toEqual(before);
    await pl.savedSettings({ maxPhotos: 6 });
    expect(await h.rows('SELECT 1 FROM catalog_audit_log')).toHaveLength(3);
    for (const statement of [
      `UPDATE catalog_audit_log SET action = 'x' WHERE entity_type = 'SETTINGS'`,
      `DELETE FROM catalog_audit_log WHERE entity_type = 'SETTINGS'`,
      'TRUNCATE catalog_audit_log',
    ]) {
      await expect(h.rows(statement), statement).rejects.toThrow('append-only');
    }
  } finally {
    await h.close();
  }
});

/** The database as the version before the management of reasons left it. */
async function toPreviousVersion(h: Harness): Promise<void> {
  await withoutReasonAdmin(h);
  await h.rows(`ALTER TABLE catalog_audit_log DROP CONSTRAINT catalog_audit_log_entity_type_check,
    ADD CONSTRAINT catalog_audit_log_entity_type_check
    CHECK (entity_type IN ('CATEGORY', 'DEPARTMENT', 'SETTINGS'))`);
  await h.rows('DELETE FROM drizzle.__drizzle_migrations WHERE created_at > 1798293600000');
}

test('stage1-admin-reasons AC-09 spec 5.4: reasons of the previous version stay, get IDs, and its inserts still work', async () => {
  const h = await Harness.create();
  try {
    const service: Instance = await h.instance();
    await h.sync(service);
    await h.rows(
      `UPDATE rejection_reason SET status = 'DISABLED' WHERE city_id = $1 AND code = 'SPAM'`,
      [A],
    );
    await toPreviousVersion(h);
    const pl = new Admin(h, service.url);
    const read = () =>
      h.rows<{ id?: string }>('SELECT * FROM rejection_reason ORDER BY city_id, position');
    const categoryId = (await pl.see('Road surfacing')).id;
    const answers = () =>
      Promise.all([
        ...[service.reasons(A), service.reasons(B)],
        ...[service.rules(categoryId, WEST), service.rules(categoryId, EAST)],
      ]);
    const [old, before] = [await read(), await answers()];
    expect(old).toHaveLength(8);
    expect(old[0]).not.toHaveProperty('id');
    expect(before.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect(before[0]?.body.items).toHaveLength(3);

    await migrateCatalogDatabase(h.databaseUrl);
    const rows = await read();
    expect(rows).toEqual(
      old.map((row) => ({ ...row, id: expect.any(String) as string, version: 1 })),
    );
    expect(new Set(rows.map(({ id }) => id)).size).toBe(8);
    expect(await answers()).toEqual(before);
    const all = async () => [
      await h.snapshot(),
      await h.rows('SELECT * FROM drizzle.__drizzle_migrations'),
    ];
    const now = await all();
    await migrateCatalogDatabase(h.databaseUrl);
    expect(await all()).toEqual(now);

    // As the synchronisation of the previous version writes it, word for word.
    await h.rows('DELETE FROM rejection_reason WHERE city_id = $1', [B]);
    expect(await pl.allReasons(B)).toEqual([]);
    for (const [index, { code, name }] of INITIAL_REASONS.entries()) {
      await h.rows(
        `INSERT INTO rejection_reason (city_id, code, position, name, status)
         VALUES ($1, $2, $3, $4, 'ENABLED')`,
        [B, code, index + 1, name],
      );
    }
    const given = await pl.allReasons(B);
    expect(new Set(given.map(({ id }) => id)).size).toBe(4);
    expect(await pl.changedReason('Spam', { name: PRIVATE }, B)).toMatchObject({ version: 2 });

    const insert = (code: string) =>
      h.rows(
        `INSERT INTO rejection_reason (city_id, code, position, name, status)
         VALUES ($1, $2, 9, $3, 'ENABLED')`,
        [B, code, text('Інше', 'Other')],
      );
    for (const code of ['added-1', '', 'A'.repeat(65), 'SPAM 2', 'OTHER\n']) {
      await expect(insert(code), code).rejects.toThrow('rejection_reason_code_check');
    }
    await insert('ADDED_1');
  } finally {
    await h.close();
  }
});

test('stage1-admin-reasons AC-10 spec 5.4: records of the previous version stay, and reasons can be recorded', async () => {
  const h = await Harness.create();
  try {
    const service = await h.instance();
    await h.sync(service);
    const pl = new Admin(h, service.url);
    await pl.changed(await pl.see('Road surfacing'), { enabled: false });
    await pl.addedDepartment();
    await pl.savedSettings({ maxPhotos: 6 });
    await toPreviousVersion(h);
    const read = () => h.rows('SELECT * FROM catalog_audit_log ORDER BY id');
    const before = await read();
    expect(before).toHaveLength(3);

    await migrateCatalogDatabase(h.databaseUrl);
    expect(await read()).toEqual(before);
    await pl.addedReason();
    expect(await read()).toHaveLength(4);
    for (const statement of [
      `UPDATE catalog_audit_log SET action = 'x' WHERE entity_type = 'REJECTION_REASON'`,
      `DELETE FROM catalog_audit_log WHERE entity_type = 'REJECTION_REASON'`,
      'TRUNCATE catalog_audit_log',
    ]) {
      await expect(h.rows(statement), statement).rejects.toThrow('append-only');
    }
  } finally {
    await h.close();
  }
});
