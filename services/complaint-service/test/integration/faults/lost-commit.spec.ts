import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, resident, staff, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

/** The database commits the transaction with this statement, and its answer gets lost. */
function loseNextCommitAnswer(statement: string): void {
  const { pool } = service.service;
  const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>;
  Object.assign(pool, {
    connect: async (...callback: unknown[]) => {
      // `pool.query` asks for a connection in this way, and saving does not.
      if (callback.length > 0) return (connect as (...args: unknown[]) => unknown)(...callback);
      const client = await connect();
      const query = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>;
      let isSaving = false;
      const release = client.release.bind(client);
      Object.assign(client, {
        query: async (...args: unknown[]) => {
          const result = await query(...args);
          if (String(args[0]).startsWith(statement)) isSaving = true;
          if (isSaving && args[0] === 'COMMIT') {
            Object.assign(pool, { connect });
            throw new Error('Connection terminated unexpectedly');
          }
          return result;
        },
        release: (isBroken?: boolean) => {
          Object.assign(client, { query, release });
          release(isBroken);
        },
      });
      return client;
    },
  });
}

test('AC-21 CMP-09: a commit without an answer is never undone', async () => {
  const r1 = resident();
  const photo = await h.photo(r1);
  const [key, body] = [randomUUID(), content([photo])];
  loseNextCommitAnswer('INSERT INTO complaint (');
  const lost = await service.submit(r1, body, key);
  expect(lost.status).toBe(503);
  const [saved] = await h.rows<{ id: string; number: number }>('SELECT id, number FROM complaint');
  expect(saved).toBeDefined();

  // An old attempt of nobody shows that recovery has gone over everything.
  await h.rows(
    `INSERT INTO submission (id, complaint_id, city_id, state, updated_at)
     SELECT gen_random_uuid(), gen_random_uuid(), city_id, 'RELEASED', now() FROM complaint`,
  );
  await h.rows(
    `INSERT INTO complaint_media (complaint_id, media_id, position, media_type, kind, status)
     SELECT complaint_id, gen_random_uuid(), 1, 'PHOTO', 'REPORT', 'PROCESSING'
     FROM submission WHERE state = 'RELEASED'`,
  );
  await h.rows(`UPDATE submission SET updated_at = updated_at - interval '1 day'`);
  await service.service.recover();
  expect(await h.unfinished()).toEqual([]);
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: saved?.id, expires_at: null });

  expect(await service.submit(r1, body, key)).toMatchObject({ status: 200, body: saved });
  expect(await h.count('complaint')).toBe(1);
  expect(await h.events()).toHaveLength(1);
});

test('S2 LIF-05 CMP-09: a closing whose commit has no answer is told as unknown, not as failed', async () => {
  const ex1 = staff();
  const id = await h.taken(service, ex1);
  const photo = await h.photo(ex1);
  const body = { version: 2, evidenceMediaIds: [photo] };
  loseNextCommitAnswer('UPDATE complaint SET');
  expect((await service.act(ex1, id, 'close', body)).status).toBe(503);
  const saved = await h.trace(id);
  expect(saved.complaint.status).toBe('CLOSED');
  await service.service.releaseEvidence();
  const again = await service.act(ex1, id, 'close', body);
  expect(again).toMatchObject({ status: 200, body: { id, status: 'CLOSED', version: 3 } });
  expect(await h.trace(id)).toEqual(saved);
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: id, purpose: 'EVIDENCE' });
});
