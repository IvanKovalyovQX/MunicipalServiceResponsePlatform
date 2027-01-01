import type pg from 'pg';
import { expect, test, vi } from 'vitest';
import { PostgresComplaintStore } from './postgres-complaint-store.ts';

const clock = { now: () => new Date('2027-01-01T10:00:00Z') };

test('stage3-disabled-city AC-06 (the statements only) G-2: each city is saved with its own state, and a missing one is hidden', async () => {
  const query = vi.fn<(text: string, values?: unknown[]) => Promise<object>>(() =>
    Promise.resolve({ rows: [] }),
  );
  const client = { query, release: () => undefined };
  const pool = { connect: () => Promise.resolve(client) } as unknown as pg.Pool;
  await new PostgresComplaintStore(pool, clock).saveCities([
    { id: 'd', timezone: 'Pacific/Pago_Pago', published: false },
    { id: 'o', timezone: 'Europe/Kyiv', published: true },
  ]);
  const [begin, save, hide, commit] = query.mock.calls;
  expect([begin?.[0], commit?.[0]]).toEqual(['BEGIN', 'COMMIT']);
  expect(save?.[1]).toEqual([
    ['d', 'o'],
    [false, true],
    ['Pacific/Pago_Pago', 'Europe/Kyiv'],
  ]);
  expect(save?.[0]).toContain('SET published = excluded.published, timezone = excluded.timezone');
  expect(save?.[0]).not.toMatch(/\btrue\b/);
  expect(hide?.[0]).toMatch(/SET published = false.* WHERE id <> ALL/);
  expect(hide?.[1]).toEqual([['d', 'o']]);
});
