import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const folder = new URL('../../drizzle/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8');
const { entries } = JSON.parse(read('meta/_journal.json')) as {
  entries: { readonly when: number; readonly tag: string }[];
};

/** Drizzle skips a migration that is not later than the last applied one, without a word. */
test('stage3-cities AC-10 (journal only) NFR-07: every migration is listed, each later than the one before', () => {
  const files = readdirSync(folder).filter((name) => name.endsWith('.sql'));
  expect(entries.map(({ tag }) => `${tag}.sql`)).toEqual(files.toSorted());
  for (const [index, { when, tag }] of entries.entries()) {
    expect(when, tag).toBeGreaterThan(entries[index - 1]?.when ?? 0);
  }
  // tools/backup knows the migration by this number.
  expect(entries.find(({ tag }) => tag === '0002_city_admin')?.when).toBe(1_798_243_200_000);
});

test('stage3-cities AC-10 (text only) ADM-10: the migration only adds the version and the log with its trigger', () => {
  const statements = read('0002_city_admin.sql')
    .split('--> statement-breakpoint')
    .map((text) => text.replaceAll(/^\s*--.*$/gm, '').replaceAll(/\s+/g, ' '))
    .map((text) => text.trim());
  expect(statements).toHaveLength(4);
  const [version, table, refusal, trigger] = statements;
  expect(version).toBe('ALTER TABLE city ADD COLUMN version integer NOT NULL DEFAULT 1;');
  expect(table).toMatch(/^CREATE TABLE geo_audit_log \(.*\);$/);
  expect(refusal).toMatch(
    /^CREATE FUNCTION refuse_change\(\) RETURNS trigger .* RAISE EXCEPTION .* END \$\$;$/,
  );
  expect(trigger).toBe(
    'CREATE TRIGGER geo_audit_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ' +
      'ON geo_audit_log FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();',
  );
});

test('stage3-city-language AC-09 (text only) ADM-01 NFR-07: the migration only adds the language, Ukrainian for every city', () => {
  const text = read('0003_city_language.sql').replaceAll(/^\s*--.*$/gm, '');
  expect(text.replaceAll(/\s+/g, ' ').trim()).toBe(
    "ALTER TABLE city ADD COLUMN default_language text NOT NULL DEFAULT 'uk' " +
      "CHECK (default_language IN ('uk', 'en'));",
  );
  expect(entries.find(({ tag }) => tag === '0003_city_language')?.when).toBe(1_798_329_600_000);
});

test('stage3-map-prepare AC-08 AC-02 (text only) ADM-01 NFR-07: 0004 only adds, and fills the source of Kyiv', () => {
  const text = read('0004_map_update.sql').replaceAll(/^\s*--.*$/gm, '');
  const found = text
    .split(';')
    .map((it) => it.replaceAll(/\s+/g, ' ').trim())
    .filter((it) => it !== '');
  const starts = [
    'ALTER TABLE city ADD COLUMN',
    'UPDATE city SET',
    'ALTER TABLE osm_import.district ADD COLUMN update_id uuid',
    'ALTER TABLE osm_import.object ADD COLUMN update_id uuid',
    'CREATE TABLE osm_import.map_update (',
    'CREATE UNIQUE INDEX map_update_running ON osm_import.map_update',
    'CREATE TABLE osm_import.map_update_process (',
  ];
  expect(found.map((it, index) => it.slice(0, starts[index]?.length))).toEqual(starts);
  expect(text).not.toMatch(/\b(DROP|DELETE|TRUNCATE|RENAME)\b/i);

  const [city, kyiv, , , , running] = found;
  expect(city).toContain('(osm_relation_id IS NULL) = (osm_district_level IS NULL)');
  expect(city).toContain('osm_relation_id > 0 AND osm_district_level > 0');
  expect(kyiv).toBe(
    'UPDATE city SET osm_relation_id = 421866, osm_district_level = 10 ' +
      "WHERE id = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01'",
  );
  expect(running).toMatch(/\(\(true\)\) WHERE state IN \('QUEUED', 'PREPARING'\)$/);
  expect(entries.find(({ tag }) => tag === '0004_map_update')?.when).toBe(1_798_416_000_000);
});

test('stage3-map-publish AC-04 AC-09 (text only) ADM-01 NFR-07: 0005 only adds, and widens the running index', () => {
  const text = read('0005_map_publish.sql').replaceAll(/^\s*--.*$/gm, '');
  const found = text
    .split('--> statement-breakpoint')
    .map((it) => it.replaceAll(/^\s*--.*$/gm, ' ').replaceAll(/\s+/g, ' '))
    .join(' ')
    .split(';')
    .map((it) => it.trim())
    .filter((it) => it !== '');
  expect(found).toHaveLength(6);
  const [update, drop, index, name, kyiv, release] = found;
  // A check and an index are replaced by wider ones. No row, column or table goes.
  expect(text.match(/\bDROP\b[^,;]*/g)?.map((it) => it.trim())).toEqual([
    'DROP CONSTRAINT map_update_state_check',
    'DROP INDEX osm_import.map_update_running',
  ]);
  expect(text).not.toMatch(/\b(DELETE|TRUNCATE|RENAME)\b/i);
  const states = /CHECK \(state IN \((.*?)\)\)/.exec(update ?? '')?.[1];
  expect(states?.split(',').map((it) => it.trim())).toEqual([
    ...["'QUEUED'", "'PREPARING'", "'READY'", "'CONFIRMED'", "'PUBLISHING'", "'PUBLISHED'"],
    ...["'CANCELLED'", "'FAILED'"],
  ]);
  for (const column of [
    ...['confirmed_by uuid', 'confirmed_at timestamptz', 'effects jsonb', 'not_drawn integer'],
  ]) {
    expect(update).toContain(`ADD COLUMN ${column}`);
  }
  expect(update + name! + release!).not.toContain('NOT NULL');
  expect(drop).toBe('DROP INDEX osm_import.map_update_running');
  expect(index).toMatch(
    /^CREATE UNIQUE INDEX map_update_running .* \(\(true\)\) WHERE state IN \('QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING'\)$/,
  );
  expect(name).toContain('ADD COLUMN osm_download_name text');
  expect(kyiv).toBe(
    "UPDATE city SET osm_download_name = 'kyiv' WHERE id = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01'",
  );
  expect(release).toBe(
    'ALTER TABLE map_release ADD COLUMN update_id uuid, ADD COLUMN data_date timestamptz',
  );
  expect(entries.find(({ tag }) => tag === '0005_map_publish')?.when).toBe(1_798_502_400_000);
});

test('stage3-new-city AC-02 (text only) ADM-01 NFR-07: 0006 lets a boundary be empty and adds the mark', () => {
  const found = read('0006_new_city.sql')
    .replaceAll(/^\s*--.*$/gm, '')
    .split(';')
    .map((it) => it.replaceAll(/\s+/g, ' ').trim())
    .filter((it) => it !== '');
  // Present cities were opened long ago, and no row is written.
  expect(found).toEqual([
    'ALTER TABLE city ALTER COLUMN boundary DROP NOT NULL',
    'ALTER TABLE city ADD COLUMN awaits_opening boolean NOT NULL DEFAULT false, ' +
      "ADD CONSTRAINT city_awaits_opening CHECK (NOT awaits_opening OR status = 'DISABLED')",
  ]);
  const index = entries.findIndex(({ tag }) => tag === '0006_new_city');
  expect(index).toBe(6);
  expect(entries[index]?.when).toBeGreaterThan(entries[index - 1]?.when ?? Infinity);
});

test('stage3-boundary-drafts AC-03 (text only) ADM-11 NFR-07: 0007 only adds the two tables of drafts', () => {
  const found = read('0007_boundary_draft.sql')
    .replaceAll(/^\s*--.*$/gm, '')
    .split(';')
    .map((it) => it.replaceAll(/\s+/g, ' ').trim())
    .filter((it) => it !== '');
  // Exact, so a change of a present table or row cannot be here.
  expect(found).toEqual([
    'CREATE TABLE boundary_draft ( city_id uuid PRIMARY KEY REFERENCES city (id), ' +
      'version integer NOT NULL CHECK (version > 0), base text, saved_by uuid NOT NULL, ' +
      'saved_at timestamptz NOT NULL )',
    'CREATE TABLE boundary_draft_district ( ' +
      'city_id uuid NOT NULL REFERENCES boundary_draft (city_id), ' +
      'district_id uuid NOT NULL REFERENCES district (id), ' +
      'boundary geometry(MultiPolygon, 4326) NOT NULL, PRIMARY KEY (city_id, district_id) )',
  ]);
  expect(entries[7]).toMatchObject({ tag: '0007_boundary_draft', when: 1_798_675_200_000 });
});

test('stage3-edited-borders AC-NFR-01 (text only) ADM-04 NFR-07: 0008 only adds the empty column', () => {
  const found = read('0008_data_release.sql')
    .replaceAll(/^\s*--.*$/gm, '')
    .split(';')
    .map((it) => it.replaceAll(/\s+/g, ' ').trim())
    .filter((it) => it !== '');
  expect(found).toEqual(['ALTER TABLE map_release ADD COLUMN data_release_id uuid']);
  expect(entries[8]?.tag).toBe('0008_data_release');
});

test('stage3-edited-borders AC-06 (who reads the column only) ADM-04 G-3: only what is compared with the mark of a saved download', () => {
  const source = new URL('../', import.meta.url);
  const files = readdirSync(source, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
    .filter((name) => readFileSync(new URL(name, source), 'utf8').includes('data_release_id'));
  expect(files.toSorted()).toEqual([
    // Writes it: that of the release before.
    'map-import/boundary-publication.ts',
    ...['map-import/import-city.ts', 'map-import/renewal.ts', 'map-import/update-queue.ts'],
  ]);
});

test('stage3-boundary-publish AC-06 AC-07 (text only) ADM-10 ADM-11 NFR-07: 0009 only adds the state and the log with its trigger', () => {
  const found = read('0009_boundary_publication.sql')
    .replaceAll(/^\s*--.*$/gm, '')
    .split(';')
    .map((it) => it.replaceAll(/\s+/g, ' ').trim())
    .filter((it) => it !== '');
  expect(found).toHaveLength(4);
  const [state, running, log, trigger] = found;
  // Backups leave this schema out, so no publication comes back with one.
  expect(state).toMatch(
    /^CREATE TABLE osm_import\.boundary_publication \( city_id uuid PRIMARY KEY/,
  );
  expect(state).toContain("CHECK (state IN ('CONFIRMED', 'PUBLISHING', 'PUBLISHED', 'FAILED'))");
  expect(running).toBe(
    'CREATE UNIQUE INDEX boundary_publication_running ON osm_import.boundary_publication ' +
      "((true)) WHERE state IN ('CONFIRMED', 'PUBLISHING')",
  );
  expect(log).toBe(
    'CREATE TABLE boundary_log ( id uuid PRIMARY KEY, actor_id uuid NOT NULL, ' +
      'city_id uuid NOT NULL, created_at timestamptz NOT NULL, old_value jsonb NOT NULL, ' +
      'new_value jsonb NOT NULL )',
  );
  expect(trigger).toBe(
    'CREATE TRIGGER boundary_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ' +
      'ON boundary_log FOR EACH STATEMENT EXECUTE FUNCTION refuse_change()',
  );
  // tools/backup knows the migration by this number.
  expect(entries[9]).toMatchObject({ tag: '0009_boundary_publication', when: 1_798_848_000_000 });
});

test('stage3-district-follow AC-08 (text only) ADM-04 NFR-07: 0010 only adds the empty column', () => {
  const found = read('0010_district_follow.sql')
    .replaceAll(/^\s*--.*$/gm, '')
    .split(';')
    .map((it) => it.replaceAll(/\s+/g, ' ').trim())
    .filter((it) => it !== '');
  expect(found).toEqual(['ALTER TABLE district ADD COLUMN follow_requested_at timestamptz']);
  expect(entries[10]).toMatchObject({ tag: '0010_district_follow', when: 1_798_934_400_000 });
});
