import { expect, test } from 'vitest';
import { migrateCatalogDatabase } from '../../src/infrastructure/migrate.ts';
import { Admin } from './admin-support.ts';
import { Harness } from './harness.ts';

test('AC-01 spec 5.6: a catalog of the previous version keeps everything', async () => {
  const h = await Harness.create();
  try {
    const service = await h.instance();
    await h.sync(service);
    await h.rows(`UPDATE category SET status = 'DISABLED' WHERE code = 'road'`);
    const before = await service.categories();

    // The database as the previous version left it.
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
