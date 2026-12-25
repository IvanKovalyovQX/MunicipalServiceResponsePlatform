import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, resident, TEXT, type Instance } from '../harness.ts';
import { Prepared } from '../prepared.ts';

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

test('AC-40 invariant 7: a decision and a reopening stay in the log as they are', async () => {
  const given = new Prepared(h, service);
  const { id, author } = await given.shown(given.c());
  await h.reopened(service, author, id);
  const { log } = await h.trace(id);
  const { pool } = service.service;
  for (const action of ['moderate', 'reopen']) {
    expect(log.filter((entry) => entry.action === action)).toHaveLength(1);
    const where = 'WHERE complaint_id = $1 AND action = $2';
    const update = `UPDATE complaint_log SET payload = '{}' ${where}`;
    await expect(pool.query(update, [id, action])).rejects.toThrow('append-only');
    const remove = `DELETE FROM complaint_log ${where}`;
    await expect(pool.query(remove, [id, action])).rejects.toThrow('append-only');
  }
  expect((await h.trace(id)).log).toEqual(log);
  expect(JSON.stringify(log)).not.toContain(author.accountId);
});
