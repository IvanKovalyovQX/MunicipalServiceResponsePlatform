import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { PostgresMapCatalog } from './postgres-map-catalog.ts';

test('stage3-new-city-catalog AC-01 (statement only) ADM-01 D-01: one statement reads the cities with a map that were never open, with their active districts', async () => {
  const statements: string[] = [];
  const execute = (query: SQL) => {
    const { sql, params } = new PgDialect().sqlToQuery(query);
    expect(params).toEqual([]);
    statements.push(sql.replaceAll(/\s+/g, ' ').trim());
    return Promise.resolve({ rows: [{ id: 'city-1', districts: [] }] });
  };
  const catalog = new PostgresMapCatalog({ execute } as never);
  expect(await catalog.preparedCities()).toEqual([{ id: 'city-1', districts: [] }]);
  expect(statements).toHaveLength(1);
  expect(statements[0]).toContain(`WHERE d.city_id = c.id AND d.status = 'ACTIVE') AS districts`);
  expect(statements[0]).toMatch(
    /FROM city c WHERE c\.awaits_opening AND EXISTS \(SELECT 1 FROM map_release r WHERE r\.city_id = c\.id\) ORDER BY c\.id$/,
  );
});
