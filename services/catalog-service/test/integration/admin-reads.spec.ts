import type { AdminCategory } from '@msrp/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, refusalOf, text } from './admin-support.ts';
import { A, B, Harness, ids } from './harness.ts';

let h: Harness;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  const service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const itemsOf = async (query = '', cityId = A) =>
  (await pl.list(cityId, query)).body as { items: AdminCategory[]; nextCursor: string | null };

test('AC-03 ADM-06: every category in its order, with its department, a disabled one too', async () => {
  const road = await pl.see('Road surfacing');
  await pl.changed(road, { enabled: false });
  const { items, nextCursor } = await itemsOf();
  expect(items.map(({ name, enabled }) => [name.en, enabled])).toEqual([
    ['Public amenities', true],
    ['Plumbing problems', true],
    ['Electrical problems', true],
    ['Road surfacing', false],
    ['Repair works', true],
  ]);
  expect(nextCursor).toBeNull();
  expect(items[3]).toEqual({
    ...{ id: road.id, name: text('Дорожнє покриття', 'Road surfacing') },
    examples: text('Яма, проблема на проїжджій частині', 'Pothole, problem on the roadway'),
    ...{ enabled: false, departmentId: await pl.department('Road service'), version: 2 },
  });
});

test('AC-03 spec 5.2: both lists are read in pages', async () => {
  const all = (await itemsOf()).items;
  const first = await itemsOf('?limit=2');
  const second = await itemsOf(`?limit=3&cursor=${first.nextCursor}`);
  expect([...first.items, ...second.items]).toEqual(all);
  expect(second.nextCursor).toBeNull();
  const departments = await pl.departments(A, '?limit=4');
  const last = await pl.departments(A, `?limit=4&cursor=${String(departments.body.nextCursor)}`);
  const every = await pl.departments();
  expect([departments, last].flatMap((it) => ids(it))).toEqual(ids(every));
  expect(ids(every)).toHaveLength(5);
  const refused = await pl.list(A, `?cursor=${Buffer.from(UNKNOWN).toString('base64url')}`);
  expect(refusalOf(refused)).toEqual([400, 'VALIDATION_FAILED']);
});

test('AC-03 spec 5.3: an unknown, an unpublished and an unread city', async () => {
  const calls = (cityId: string) => [
    pl.list(cityId),
    pl.departments(cityId),
    pl.post(
      { name: text('Лавки', 'Benches'), examples: text('Лавка', 'Bench'), departmentId: UNKNOWN },
      cityId,
    ),
  ];
  const refusals = async (cityId: string) => (await Promise.all(calls(cityId))).map(refusalOf);
  const hidden = await pl.see('Repair works', B);
  await h.rows('UPDATE city SET published = false WHERE id = $1', [B]);
  for (const cityId of [UNKNOWN, B]) {
    expect(await refusals(cityId)).toEqual(Array(3).fill([404, 'NOT_FOUND']));
  }
  const { id, ...content } = hidden;
  for (const reply of [await pl.put(id, content), await pl.delete(id, 1)]) {
    expect(refusalOf(reply)).toEqual([404, 'NOT_FOUND']);
  }
  await h.rows('UPDATE city SET published = true, synced_at = NULL WHERE id = $1', [B]);
  expect(await refusals(B)).toEqual(Array(3).fill([503, 'SERVICE_UNAVAILABLE']));
  await h.rows('UPDATE city SET synced_at = now() WHERE id = $1', [B]);
  expect((await pl.list(B)).status).toBe(200);
});
