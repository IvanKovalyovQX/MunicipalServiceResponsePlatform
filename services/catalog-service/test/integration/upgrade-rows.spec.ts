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
