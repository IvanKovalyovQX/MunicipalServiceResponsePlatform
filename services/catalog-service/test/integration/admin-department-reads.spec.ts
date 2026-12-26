import type { AdminDepartment } from '@msrp/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, GREEN, refusalOf, text } from './admin-support.ts';
import { A, B, Harness, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const itemsOf = async (query = '') =>
  (await pl.departments(A, query)).body as { items: AdminDepartment[]; nextCursor: string | null };
const cursorOf = (id: string) => Buffer.from(id).toString('base64url');

test('stage1-admin-departments AC-02 D-13: every department in its order, a deleted one left out', async () => {
  const green = await pl.addedDepartment();
  const other = await pl.addedDepartment(text('Служба парків', 'Parks service'));
  const { items, nextCursor } = await itemsOf();
  expect(items.map(({ name }) => name.en)).toEqual([
    ...['Public amenities', 'Plumbing service', 'Electrical service', 'Road service'],
    ...['Repair service', 'Green spaces service', 'Parks service'],
  ]);
  expect(items[5]).toEqual({ id: green.id, name: GREEN, enabled: true, version: 1 });
  expect(nextCursor).toBeNull();

  const first = await itemsOf('?limit=6');
  expect(first.nextCursor).toBe(cursorOf(green.id));
  expect((await pl.deleteDepartment(green.id, 1)).status).toBe(204);
  expect((await itemsOf()).items.map(({ id }) => id)).not.toContain(green.id);
  // It still marks its place, so a walk goes on after a deletion.
  const second = await itemsOf(`?limit=6&cursor=${first.nextCursor}`);
  expect(second.items.map(({ id }) => id)).toEqual([other.id]);
  expect(refusalOf(await pl.departments(A, `?cursor=${cursorOf(UNKNOWN)}`))).toEqual([
    ...[400, 'VALIDATION_FAILED'],
  ]);
});

test('stage1-admin-departments AC-02 spec 5.2: an unknown, an unpublished and an unread city', async () => {
  const hidden = await pl.seeDepartment('Repair service', B);
  const calls = [
    (cityId: string) => pl.departments(cityId),
    (cityId: string) => pl.postDepartment({ name: GREEN }, cityId),
  ];
  const refusals = async (cityId: string) =>
    (await Promise.all(calls.map((call) => call(cityId)))).map(refusalOf);
  const NOT_FOUND = [404, 'NOT_FOUND'];
  await h.rows('UPDATE city SET published = false WHERE id = $1', [B]);
  for (const cityId of [UNKNOWN, B]) expect(await refusals(cityId)).toEqual([NOT_FOUND, NOT_FOUND]);
  for (const id of [UNKNOWN, hidden.id]) {
    const replies = [
      await pl.putDepartment(id, { name: GREEN, version: 1 }),
      await pl.deleteDepartment(id, 1),
    ];
    expect(replies.map(refusalOf)).toEqual([NOT_FOUND, NOT_FOUND]);
  }
  await h.rows('UPDATE city SET published = true, synced_at = NULL WHERE id = $1', [B]);
  const NOT_READY = [503, 'SERVICE_UNAVAILABLE'];
  expect(await refusals(B)).toEqual([NOT_READY, NOT_READY]);
  await h.rows('UPDATE city SET synced_at = now() WHERE id = $1', [B]);
  expect((await pl.departments(B)).status).toBe(200);
});
