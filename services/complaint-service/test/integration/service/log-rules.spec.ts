import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, resident, TEXT, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-54 invariant 7, LIF-10: the log only grows, and never names a resident', async () => {
  const r1 = resident();
  const id = await h.complaint(service, r1);
  await h.close(id);
  const read = () => h.rows('SELECT * FROM complaint_log ORDER BY id');
  const before = await read();
  expect(before.map(({ action, actor_type }) => [action, actor_type])).toEqual([
    ['submit', 'RESIDENT'],
    ['take', 'STAFF'],
    ['close', 'STAFF'],
  ]);
  // The connection of the service itself.
  const { pool } = service.service;
  const insert = `INSERT INTO complaint_log
    (complaint_id, actor_type, actor_id, action, to_status, payload, created_at)
    VALUES ($1, $2, $3, 'reopen', 'OPEN', '{}', now())`;
  await expect(pool.query(`UPDATE complaint_log SET action = 'x'`)).rejects.toThrow('append-only');
  await expect(pool.query('DELETE FROM complaint_log')).rejects.toThrow('append-only');
  await expect(pool.query('TRUNCATE complaint_log')).rejects.toThrow('append-only');
  await expect(pool.query('TRUNCATE complaint CASCADE')).rejects.toThrow('append-only');
  await expect(pool.query(insert, [id, 'RESIDENT', r1.accountId])).rejects.toThrow('check');
  await expect(pool.query(insert, [id, 'STAFF', null])).rejects.toThrow('check');
  expect(await read()).toEqual(before);
  const stored = JSON.stringify([before, await h.events()]);
  expect(stored).not.toContain(r1.accountId);
  expect(stored).not.toContain(TEXT);
  await pool.query(insert, [id, 'STAFF', randomUUID()]);
  expect(await read()).toHaveLength(4);
});
