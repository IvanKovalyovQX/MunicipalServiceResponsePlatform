import type pg from 'pg';
import { expect, test } from 'vitest';
import { mergeCity } from './publish.ts';

test('stage3-cities AC-10 stage3-city-language AC-09 (the statement only) ADM-01: an import changes only the boundary of a city that it knows', async () => {
  const statements: string[] = [];
  const db = {
    query: (text: string) => {
      statements.push(text.replaceAll(/\s+/g, ' ').trim());
      return Promise.resolve({ rows: [], rowCount: 0 });
    },
  } as unknown as pg.ClientBase;
  const city = { id: 'city-a', name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv' };
  await mergeCity(db, city, new Date(0));

  const ofCity = statements.filter((text) => /\b(INTO|UPDATE|FROM) city\b/.test(text));
  expect(ofCity).toHaveLength(1);
  expect(ofCity[0]).toMatch(/^INSERT INTO city \(id, name, timezone, boundary, status\)/);
  expect(ofCity[0]?.split(' ON CONFLICT ')[1]).toBe(
    '(id) DO UPDATE SET boundary = excluded.boundary',
  );
  // A new city gets the default of the column, and a known one keeps what an admin has set.
  expect(ofCity[0]).not.toContain('default_language');
});
