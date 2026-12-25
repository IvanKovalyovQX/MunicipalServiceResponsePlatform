import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

/** The database commits the transaction that saves a complaint, and its answer gets lost. */
function loseNextCommitAnswer(): void {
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
          if (String(args[0]).startsWith('INSERT INTO complaint (')) isSaving = true;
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
  loseNextCommitAnswer();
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
