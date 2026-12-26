import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { migrateComplaintDatabase } from '../../../../src/infrastructure/migrate.ts';
import { Harness, resident, staff } from '../../harness.ts';
import { marks, NEVER, ONCE, overdue } from '../../overdue-support.ts';

let h: Harness;
beforeAll(async () => {
  h = await Harness.create();
});
afterAll(() => h.end());

test('AC-02 SLA-02 SLA-03 D-05 D-07: after the upgrade the service marks them by itself', async () => {
  // Does no regular work, as the previous version did none for deadlines.
  const old = await h.instance();
  const w1 = await overdue(h, old);
  const w2 = await h.complaint(old, resident());
  await h.rows('DROP INDEX complaint_overdue, complaint_category');
  // That of the deadline and every later one.
  await h.rows('DELETE FROM drizzle.__drizzle_migrations WHERE created_at >= 1798210800000');
  const rows = () => h.rows('SELECT * FROM complaint ORDER BY id');
  const before = await rows();

  await migrateComplaintDatabase(h.settings.databaseUrl);
  const indexes = () =>
    h.rows(`SELECT indexname FROM pg_indexes
      WHERE indexname IN ('complaint_overdue', 'complaint_category')`);
  expect(await indexes()).toHaveLength(2);
  // Once more changes nothing.
  await migrateComplaintDatabase(h.settings.databaseUrl);
  expect(await indexes()).toHaveLength(2);
  expect(await rows()).toEqual(before);
  expect([await marks(h, w1), await marks(h, w2)]).toEqual([NEVER, NEVER]);

  const startedAt = Date.now();
  const service = await h.running({ overdueSeconds: 1 });
  const marked = (id: string) =>
    vi.waitUntil(async () => (await marks(h, id)).flag, { timeout: 15_000, interval: 50 });
  await marked(w1);
  // Later than the first run: only a repeated one can mark it.
  h.catalog.settings = { ...h.catalog.settings, resolutionHours: 0 };
  const w3 = await h.complaint(service, resident());
  h.catalog.settings = { ...h.catalog.settings, resolutionHours: 336 };
  await marked(w3);

  expect([await marks(h, w1), await marks(h, w3)]).toEqual([ONCE, ONCE]);
  expect(await marks(h, w2)).toEqual(NEVER);
  const card = (await service.card(staff(), w1)).body;
  const entry = card.log.find(({ action }) => action === 'overdue');
  expect(Date.parse(entry?.at ?? '')).toBeGreaterThanOrEqual(startedAt);
  const listed = (await service.staffList(staff())).body.items;
  expect(listed.map(({ id, isPriority }) => [id, isPriority])).toEqual([
    [w1, true],
    [w3, true],
    [w2, false],
  ]);
});
