import type pg from 'pg';
import { expect, test } from 'vitest';
import { assignedDistricts } from '../infrastructure/district-assignment.ts';
import { extractFeatures } from './domain/features.ts';
import { testCityElements } from './domain/test-city.ts';
import { keptBordersOf } from './kept-districts.ts';
import { stageCity } from './stage.ts';

const oneLine = (text: string) => text.replaceAll(/\s+/g, ' ').trim();
/** The statements of an import, in their order. */
async function recorded(updateId?: string): Promise<string[]> {
  const statements: string[] = [];
  const query = (text: string) => {
    const statement = oneLine(text);
    statements.push(statement);
    const rows = statement.includes('AS srid') ? [{ srid: 32636 }] : [];
    return Promise.resolve({ rows, rowCount: 0 });
  };
  const features = extractFeatures(testCityElements());
  await stageCity({ query } as unknown as pg.ClientBase, 'city-a', features, updateId);
  return statements;
}

test('stage3-edited-borders AC-03 (the order of the statements only) ADM-02 D-03 G-2: live objects are found before districts are assigned, and districts before titles', async () => {
  const statements = await recorded();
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

test('stage3-boundary-preview AC-02 (the statement only) ADM-02 ADM-11 G-1: an import assigns districts by the same words as the preview', async () => {
  // What objects and districts there are differs. How one is chosen does not.
  const [, rule] = oneLine(assignedDistricts('', '')).split(' d ON ');
  expect(rule).toContain('ORDER BY');
  const assigning = (await recorded()).filter((it) =>
    it.startsWith('UPDATE osm_import.object o SET district_id'),
  );
  expect(assigning).toHaveLength(1);
  expect(assigning[0]).toContain(` d ON ${rule}`);
});

test('stage3-district-follow AC-05 AC-07 (statements only) ADM-04 G-3: only an update from the panel takes a waiting district as never edited', async () => {
  const waits = 'follow_requested_at >';
  const other = await recorded();
  expect(other.join()).not.toContain('follow_requested_at');
  const panel = await recorded('update-1');
  // Matching by overlap, the four statements about kept districts, and the assignment.
  const named = panel.filter((it) => it.includes(waits));
  expect(named).toHaveLength(6);
  // Nothing else differs, apart from the mark of the update.
  const marked = panel.filter((it) => !/SET update_id/.test(it));
  expect(marked).toHaveLength(other.length);
  for (const [index, statement] of marked.entries()) {
    if (!statement.includes(waits)) expect(statement).toBe(other[index]);
  }
  expect(keptBordersOf('$1')).not.toContain('follow_requested_at');
  expect(keptBordersOf('$1', true)).toContain(waits);
});
