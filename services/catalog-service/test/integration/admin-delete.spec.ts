import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, ago, expectRefused, refusalOf, routesOf, text } from './admin-support.ts';
import { Harness, names, USAGE_TOKEN, type Instance } from './harness.ts';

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

const TOO_EARLY = [409, 'CONFLICT', 'disabledAt INVALID'];
const START = new Date('2026-12-26T10:00:00.000Z');
const at = (ms: number) => h.clock.set(new Date(START.getTime() + ms));

test('AC-08 ADM-07 D-02: refused at 9.999 s and deleted at 10.000 s', async () => {
  const known = await pl.disabled(text('Лавки', 'Benches'), START);
  expect(Object.keys(await routesOf(h, known.id))).toHaveLength(2);
  h.complaints.asked.length = 0;
  at(9_999);
  await expectRefused(h, () => pl.delete(known.id, 2), TOO_EARLY);
  expect(h.complaints.asked).toEqual([]);
  at(10_000);
  const { status, body } = await pl.delete(known.id, 2);
  h.clock.set(null);
  expect([status, body]).toEqual([204, {}]);
  expect([h.complaints.asked, h.complaints.lastToken]).toEqual([[known.id], USAGE_TOKEN]);
  expect(await routesOf(h, known.id)).toEqual({});
  expect(names(await service.categories())).not.toContain('Лавки');
  expect(refusalOf(await pl.delete(known.id, 2))).toEqual([404, 'NOT_FOUND']);
});

test('AC-08 D-02: enabling and disabling again starts the time again', async () => {
  const first = await pl.disabled(text('Паркани', 'Fences'), START);
  at(60_000);
  const enabled = await pl.changed(first, { enabled: true });
  const again = await pl.changed(enabled, { enabled: false });
  at(69_999);
  await expectRefused(h, () => pl.delete(again.id, again.version), TOO_EARLY);
  // An edit does not.
  const edited = await pl.changed(again, { examples: text('Паркан', 'Fence') });
  at(70_000);
  expect((await pl.delete(edited.id, edited.version)).status).toBe(204);
  h.clock.set(null);
});

test('AC-08 ADM-07 D-01: an enabled one and one with complaints are refused', async () => {
  const enabled = await pl.added(text('Дерева', 'Trees'));
  const refusal = [409, 'CONFLICT', 'status INVALID'];
  await expectRefused(h, () => pl.delete(enabled.id, 1), refusal);
  const used = await pl.disabled(text('Сніг', 'Snow'), ago(10_500));
  h.complaints.used.add(used.id);
  await expectRefused(h, () => pl.delete(used.id, 2), [409, 'CONFLICT', 'complaints INVALID']);
  h.complaints.used.clear();
  expect((await pl.delete(used.id, 2)).status).toBe(204);
});

test('AC-08 spec 5.3: one that was disabled by hand waits for an admin', async () => {
  const known = await pl.added(text('Лід', 'Ice'));
  await h.rows(`UPDATE category SET status = 'DISABLED' WHERE id = $1`, [known.id]);
  await expectRefused(h, () => pl.delete(known.id, 1), TOO_EARLY);
});

test('AC-08 DF-01: a deleted initial category does not come back', async () => {
  const known = await pl.see('Plumbing problems');
  h.clock.set(ago(10_500));
  await pl.changed(known, { enabled: false });
  h.clock.set(null);
  expect((await pl.delete(known.id, 2)).status).toBe(204);
  expect((await h.sync(service)).outcome).toBe('APPLIED');
  expect(names(await service.categories())).not.toContain('Проблеми з водопостачанням і трубами');
  // Its department and units stay: staff and other categories refer to them.
  expect(await pl.department('Plumbing service')).toEqual(expect.any(String));
});
