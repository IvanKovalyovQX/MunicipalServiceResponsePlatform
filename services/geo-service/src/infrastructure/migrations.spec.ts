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
