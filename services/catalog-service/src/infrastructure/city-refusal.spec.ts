import { readdirSync, readFileSync } from 'node:fs';
import type pg from 'pg';
import { expect, test } from 'vitest';
import { cityRefusal, type Audience } from './city-refusal.ts';
import { PostgresCatalogReader } from './postgres-catalog-reader.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const PAGE = { afterId: null, limit: 10 };
interface Stored {
  readonly published: boolean;
  readonly awaitsOpening: boolean;
  readonly isRead?: boolean;
}

/**
 * Answers the question about the city as PostgreSQL would: its condition has only the two columns,
 * brackets, AND, OR and NOT. `others` counts every other question but that about the readiness.
 */
function database(city?: Stored) {
  const seen = { others: 0 };
  const isTrue = (condition: string, { published, awaitsOpening }: Stored): boolean => {
    const words = condition
      .replaceAll('c.published', String(published))
      .replaceAll('c.awaits_opening', String(awaitsOpening))
      .replaceAll(/[()]/g, '');
    return words.split(' OR ').some((part) =>
      part.split(' AND ').every((word) => {
        const [, not, value] = /^(NOT )?(true|false)$/.exec(word.trim()) ?? [];
        if (!value) throw new Error(`Not understood: ${condition}`);
        return (value === 'true') !== Boolean(not);
      }),
    );
  };
  const query = (text: string) => {
    if (text.includes('AS ready')) return Promise.resolve({ rows: [{ ready: true }] });
    const [, condition] = /^SELECT (.+) AS is_seen,/.exec(text) ?? [];
    if (!condition) {
      seen.others += 1;
      return Promise.resolve({ rows: [] });
    }
    const rows = city && [{ is_seen: isTrue(condition, city), is_read: city.isRead ?? true }];
    return Promise.resolve({ rows: rows ?? [] });
  };
  return { pool: { query } as unknown as pg.Pool, seen };
}
const OPEN = { published: true, awaitsOpening: false };
const DISABLED = { published: false, awaitsOpening: false };
const PREPARED = { published: false, awaitsOpening: true };
/** As an older version can leave it: it opens a city and does not know the mark. */
const OPENED_BY_OLDER = { published: true, awaitsOpening: true };

test.each<[Audience, readonly (string | null)[]]>([
  ['RESIDENTS', [null, 'UNKNOWN_CITY', 'UNKNOWN_CITY', null]],
  ['SERVICES', [null, null, 'UNKNOWN_CITY', null]],
  ['PANEL', [null, 'UNKNOWN_CITY', null, null]],
  ['ROLES', [null, null, null, null]],
])(
  'stage3-new-city-catalog AC-04 AC-07 (refusal only) ADM-01 D-03: which cities %s have',
  async (audience, expected) => {
    const answers = [OPEN, DISABLED, PREPARED, OPENED_BY_OLDER].map((city) =>
      cityRefusal(database(city).pool, CITY, { audience }),
    );
    expect(await Promise.all(answers)).toEqual(expected);
    expect(await cityRefusal(database().pool, CITY, { audience })).toBe('UNKNOWN_CITY');
  },
);

test('stage3-new-city-catalog AC-04 (refusal only) D-03: a hidden city is unknown also before its first reading', async () => {
  const isRead = false;
  const ask = (city: Stored, audience: Audience) =>
    cityRefusal(database({ ...city, isRead }).pool, CITY, { audience });
  expect(await ask(PREPARED, 'RESIDENTS')).toBe('UNKNOWN_CITY');
  expect(await ask(PREPARED, 'SERVICES')).toBe('UNKNOWN_CITY');
  expect(await ask(OPEN, 'SERVICES')).toBe('NOT_READY');
});

const READS: Record<string, (reader: PostgresCatalogReader) => Promise<unknown>> = {
  categories: (reader) => reader.categories(CITY, PAGE),
  activeUnits: (reader) => reader.activeUnits(CITY, PAGE),
  cityLimits: (reader) => reader.cityLimits(CITY),
  rejectionReasons: (reader) => reader.rejectionReasons(CITY),
  allUnits: (reader) => reader.allUnits(CITY, 'SERVICES'),
  structure: (reader) => reader.structure(CITY),
  filters: (reader) => reader.filters(CITY),
  fileLimits: (reader) => reader.fileLimits(CITY),
  submissionRules: (reader) => reader.submissionRules(CITY, CITY, CITY),
};
const ONLY_OPEN = ['categories', 'activeUnits', 'cityLimits'];

test.each(Object.entries(READS))(
  'stage3-new-city-catalog AC-04 AC-05 AC-07 (catalog reads only) ADM-01 D-03 D-05: %s says nothing of a city that waits',
  async (name, read) => {
    const prepared = database(PREPARED);
    expect(await read(new PostgresCatalogReader(prepared.pool))).toBe('UNKNOWN_CITY');
    expect(prepared.seen.others).toBe(0);
    for (const [city, isAnswered] of [
      [OPEN, true],
      [DISABLED, !ONLY_OPEN.includes(name)],
    ] as const) {
      const { pool, seen } = database(city);
      await read(new PostgresCatalogReader(pool));
      expect(seen.others > 0).toBe(isAnswered);
    }
  },
);

test('stage3-new-city-staff AC-04 (statement only) ADM-06 D-04: units of a waiting city are active for the service that gives roles, and for nobody else', async () => {
  const activeFor = async (audience: 'ROLES' | 'SERVICES', city: Stored) => {
    const texts: string[] = [];
    const { pool } = database(city);
    const query = (text: string) => {
      texts.push(text);
      return pool.query(text);
    };
    await new PostgresCatalogReader({ query } as unknown as pg.Pool).allUnits(CITY, audience);
    return texts.flatMap((text) => /(\S.*) AS active/.exec(text)?.[1] ?? []);
  };
  const forRoles = 'd.active AND (c.published OR c.awaits_opening) AND p.deleted_at IS NULL';
  expect(await activeFor('ROLES', PREPARED)).toEqual([forRoles]);
  expect(await activeFor('SERVICES', PREPARED)).toEqual([]);
  // A disabled city has no active unit for either: neither of the two columns is true.
  const forOthers = 'd.active AND c.published AND p.deleted_at IS NULL';
  expect(await activeFor('SERVICES', DISABLED)).toEqual([forOthers]);
});

test('stage3-new-city-catalog AC-03 (one condition) ADM-06: no page of the panel asks for a published city in its own words', () => {
  const folder = new URL('./', import.meta.url);
  const stores = readdirSync(folder).filter((name) => /(-store|admin-.+)\.ts$/.test(name));
  expect(stores.length).toBeGreaterThan(6);
  const conditions = stores.flatMap((name) => {
    const text = readFileSync(new URL(name, folder), 'utf8');
    expect(text, name).not.toMatch(/\.published|RESIDENTS|SERVICES/);
    return text.match(/\$\{IN_PANEL\}|'PANEL'/g) ?? [];
  });
  // The lookups by an ID of their own; the lock of a change and three reads.
  expect(conditions.filter((it) => it === '${IN_PANEL}')).toHaveLength(5);
  expect(conditions.filter((it) => it === `'PANEL'`)).toHaveLength(4);
});
