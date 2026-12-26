import { afterEach, beforeEach, expect, test } from 'vitest';
import { INITIAL_CATEGORIES } from '../../src/domain/initial-data.ts';
import { Admin, text } from './admin-support.ts';
import { A, B, cities, east, Harness, WEST, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterEach(() => h.close());

const count = async (table: string) =>
  (await h.rows<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`))[0]?.n;

test('AC-01 ADM-06 LIF-01: each city has its own categories, departments, units, routes', async () => {
  await h.sync(service);
  for (const [cityId, districts] of [
    [A, 2],
    [B, 1],
  ] as const) {
    const categories = await h.rows(
      `SELECT k.code, k.position, k.name, k.examples, k.status, p.code AS main, p.name AS department,
              p.position AS department_position, p.status AS department_status, p.city_id
       FROM category k JOIN department p ON p.id = k.department_id
       WHERE k.city_id = $1 ORDER BY k.position`,
      [cityId],
    );
    expect(categories).toEqual(
      INITIAL_CATEGORIES.map(({ code, category, examples, department }, index) => ({
        code,
        position: index + 1,
        name: category,
        examples,
        status: 'ENABLED',
        main: code,
        department,
        department_position: index + 1,
        department_status: 'ENABLED',
        city_id: cityId,
      })),
    );
    const routes = await h.rows<{ fits: boolean }>(
      `SELECT u.department_id = k.department_id AND u.district_id = r.district_id AS fits
       FROM routing_rule r JOIN category k ON k.id = r.category_id JOIN unit u ON u.id = r.unit_id
       WHERE k.city_id = $1`,
      [cityId],
    );
    expect(routes).toEqual(Array(districts * 5).fill({ fits: true }));
    const { body } = await service.allUnits(cityId);
    expect(body.items).toHaveLength(districts * 5);
  }
});

test('AC-02 ADM-08 LIF-07: settings and rejection reasons of each city', async () => {
  await h.sync(service);
  for (const cityId of [A, B]) {
    const settings = await h.rows<{ key: string; value: number; updated_by: null }>(
      'SELECT key, value, updated_by FROM setting WHERE city_id = $1',
      [cityId],
    );
    expect(settings.every(({ updated_by }) => updated_by === null)).toBe(true);
    expect(Object.fromEntries(settings.map(({ key, value }) => [key, value]))).toEqual({
      resolution_hours: 336,
      reopen_window_hours: 168,
      complaints_per_day: 10,
      max_photos: 5,
      max_photo_bytes: 10485760,
      max_videos: 1,
      max_video_bytes: 104857600,
    });
    expect(
      await h.rows(
        'SELECT code, name, status FROM rejection_reason WHERE city_id = $1 ORDER BY position',
        [cityId],
      ),
    ).toEqual(
      [
        ['SPAM', 'Спам', 'Spam'],
        ['NOT_MUNICIPAL', 'Проблема не належить до міських служб', 'Not a municipal problem'],
        ['DUPLICATE', 'Дублікат', 'Duplicate'],
        ['INSUFFICIENT_INFORMATION', 'Недостатньо інформації', 'Insufficient information'],
      ].map(([code, uk, en]) => ({ code, name: { uk, en }, status: 'ENABLED' })),
    );
  }
  const insert = 'INSERT INTO setting (city_id, key, value, updated_at) VALUES ($1, $2, $3, now())';
  await expect(h.sql.query(insert, [A, 'anything', 1])).rejects.toThrow('setting_key_check');
  await expect(
    h.sql.query(`UPDATE setting SET value = -1 WHERE key = 'max_photos'`),
  ).rejects.toThrow('setting_value_check');
});

test('AC-15 SLA-05 DF-01: later changes are never undone', async () => {
  await h.sync(service);
  await h.sql.query(
    `UPDATE setting SET value = 240 WHERE city_id = $1 AND key = 'resolution_hours'`,
    [A],
  );
  await h.sql.query(
    `UPDATE category SET name = '{"uk":"Дороги","en":"Roads"}', status = 'DISABLED'
     WHERE city_id = $1 AND code = 'road'`,
    [A],
  );
  const plumbing = `category_id = (SELECT id FROM category WHERE city_id = '${A}' AND code = 'plumbing')`;
  await h.sql.query(`DELETE FROM routing_rule WHERE district_id = $1 AND ${plumbing}`, [WEST]);
  await h.sql.query(`UPDATE rejection_reason SET status = 'DISABLED' WHERE code = 'SPAM'`);
  const changed = await h.snapshot();

  await h.sync(service);
  await h.sync(await h.instance());
  expect(await h.snapshot()).toEqual(changed);
  h.geo.cities = [{ id: A, districts: [east()] }, ...cities().slice(1)];
  await h.sync(service);
  h.geo.cities = cities();
  await h.sync(service);
  const { district: before, ...rest } = changed;
  const { district: after, ...restAfter } = await h.snapshot();
  expect(restAfter).toEqual(rest);
  expect(after).toHaveLength(before?.length ?? 0);
});

test('stage1-admin-reasons AC-09 DF-01: the synchronisation keeps a renamed, a disabled and an added reason', async () => {
  await h.sync(service);
  const pl = new Admin(h, service.url);
  await pl.changedReason('Spam', { name: text('Реклама', 'Advertising') });
  await pl.changedReason('Duplicate', { enabled: false });
  await pl.addedReason();
  const changed = await h.snapshot();
  expect(changed.rejection_reason).toHaveLength(9);
  await h.sync(service);
  await h.sync(await h.instance());
  expect(await h.snapshot()).toEqual(changed);
});

test('AC-16 DF-01: initial data is given completely or not at all', async () => {
  await h.sql.query('ALTER TABLE routing_rule RENAME TO away');
  const failed = await h.sync(service);
  expect(failed).toMatchObject({ outcome: 'FAILED', cities: 2, applied: 0 });
  for (const table of [
    'category',
    'department',
    'unit',
    'setting',
    'rejection_reason',
    'district',
  ]) {
    expect(await count(table), table).toBe(0);
  }
  expect(await count('city WHERE initial_data_at IS NOT NULL OR synced_at IS NOT NULL')).toBe(0);
  expect((await service.units()).status).toBe(503);

  await h.sql.query('ALTER TABLE away RENAME TO routing_rule');
  expect((await h.sync(service)).outcome).toBe('APPLIED');
  expect(await count('category')).toBe(10);
  expect(await count('unit')).toBe(15);
  expect(await count('routing_rule')).toBe(15);
  expect(await count('setting')).toBe(14);
  expect(await count('rejection_reason')).toBe(8);
});
