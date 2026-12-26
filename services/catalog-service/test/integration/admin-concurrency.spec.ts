import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, ago, expectRefused, refusalOf, text, untilWaiting } from './admin-support.ts';
import { A, B, Harness } from './harness.ts';

let h: Harness;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  const service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const STALE = [409, 'VERSION_CONFLICT'];

test('AC-10 D-17: a stale version saves nothing, also with equal content', async () => {
  const seen = await pl.see('Repair works');
  const { id, ...content } = seen;
  const now = await pl.changed(seen, { name: text('Ремонт', 'Repairs') });
  const examples = text('Ліфт', 'Elevator');
  await expectRefused(h, () => pl.put(id, { ...content, examples }), STALE);
  await expectRefused(h, () => pl.put(id, { ...content, enabled: false }), STALE);
  await expectRefused(h, () => pl.put(id, { ...content, name: now.name }), STALE);
  await expectRefused(h, () => pl.delete(id, content.version), STALE);
  await expectRefused(h, () => pl.delete(id, 9), STALE);
  expect(await pl.see('Repairs')).toEqual(now);
});

test('AC-10 D-17: a change of a deleted category', async () => {
  const known = await pl.disabled(text('Лавки', 'Benches'), ago(10_500));
  expect((await pl.delete(known.id, 2)).status).toBe(204);
  const { id, ...content } = known;
  await expectRefused(h, () => pl.put(id, content), [404, 'NOT_FOUND']);
});

/** Holds the city, so that changes of it wait. */
async function holdCity() {
  const client = await h.sql.connect();
  await client.query('BEGIN');
  await client.query('SELECT 1 FROM city WHERE id = $1 FOR UPDATE', [A]);
  return async () => {
    await client.query('COMMIT');
    client.release();
  };
}

test('AC-10 spec 4.7: of two equal additions at once one succeeds', async () => {
  const departmentId = await pl.department('Road service');
  const body = { name: text('Сніг', 'Snow'), examples: text('Замет', 'Drift'), departmentId };
  const release = await holdCity();
  const both = [pl.post(body), pl.post(body)];
  try {
    await untilWaiting(h, 2);
  } finally {
    await release();
  }
  const replies = (await Promise.all(both)).sort((one, two) => one.status - two.status);
  expect(replies[0]?.status).toBe(201);
  expect(replies[1] && refusalOf(replies[1])).toEqual([
    ...[409, 'CONFLICT', 'name.uk REUSED', 'name.en REUSED'],
  ]);
  expect(await h.rows(`SELECT 1 FROM category WHERE name->>'en' = 'Snow'`)).toHaveLength(1);
});

test('AC-10 spec 5.3: a change that waits too long is a 503 and is not saved', async () => {
  const known = await pl.see('Road surfacing');
  const release = await holdCity();
  const { id, ...content } = known;
  const startedAt = performance.now();
  try {
    const reply = await pl.put(id, { ...content, enabled: false });
    expect(refusalOf(reply)).toEqual([503, 'SERVICE_UNAVAILABLE']);
    expect(performance.now() - startedAt).toBeLessThan(3_500);
    // Another city is not held up.
    expect((await pl.changed(await pl.see('Repair works', B), { enabled: false })).version).toBe(2);
  } finally {
    await release();
  }
  expect(await pl.see('Road surfacing')).toEqual(known);
  expect((await pl.changed(known, { enabled: false })).enabled).toBe(false);
});
