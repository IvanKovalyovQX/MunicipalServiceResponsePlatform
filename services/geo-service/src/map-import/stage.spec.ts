import type pg from 'pg';
import { expect, test } from 'vitest';
import { extractFeatures } from './domain/features.ts';
import { testCityElements } from './domain/test-city.ts';
import { stageCity } from './stage.ts';

test('stage3-edited-borders AC-03 (the order of the statements only) ADM-02 D-03 G-2: live objects are found before districts are assigned, and districts before titles', async () => {
  const statements: string[] = [];
  const query = (text: string) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    statements.push(statement);
    const rows = statement.includes('AS srid') ? [{ srid: 32636 }] : [];
    return Promise.resolve({ rows, rowCount: 0 });
  };
  const features = extractFeatures(testCityElements());
  await stageCity({ query } as unknown as pg.ClientBase, 'city-a', features);
  const at = (pattern: RegExp) => statements.findIndex((it) => pattern.test(it));
  const order = [
    ...[/UPDATE osm_import\.district s SET district_id = gen|SET district_id = gen_random_uuid/],
    ...[/^INSERT INTO osm_import\.district .* FROM district live/],
    ...[
      /^UPDATE osm_import\.object s SET object_id/,
      /^UPDATE osm_import\.object o SET district_id/,
    ],
    /AS srid/,
  ].map(at);
  expect(order).not.toContain(-1);
  expect(order).toEqual(order.toSorted((a, b) => a - b));
});
