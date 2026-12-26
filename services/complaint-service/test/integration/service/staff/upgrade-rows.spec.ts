import { afterAll, beforeAll, expect, test } from 'vitest';
import { migrateComplaintDatabase } from '../../../../src/infrastructure/migrate.ts';
import {
  DISTRICT,
  Harness,
  K,
  portalAdmin,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-46 DOC-05: complaints of the previous version are in the queue after the upgrade', async () => {
  const [r1, ex1, pa] = [resident(), staff(), portalAdmin()];
  const waiting = await h.complaint(service, r1);
  h.catalog.route(K, DISTRICT, null);
  const unrouted = await h.complaint(service, resident());
  h.catalog.route(K, DISTRICT, UNIT);
  const pages = async () => [
    (await service.ownPage(r1, waiting)).body.description,
    (await service.page(waiting)).body.status,
  ];
  const before = await pages();

  // The database as the previous version left it.
  const dropped = ['active_city', 'active_unit', 'active_all', 'unrouted'];
  const indexes = [
    ...dropped,
    'assignee',
    'done_city',
    'done_unit',
    'moderation',
    'overdue',
    'category',
  ];
  await h.rows(`DROP INDEX ${indexes.map((name) => `complaint_${name}`).join(', ')}`);
  await h.rows('DROP TABLE closing_attempt, staff_access');
  const added = ['assignee_revision', 'moderation_version', 'reopen_until'];
  await h.rows(`ALTER TABLE complaint ${added.map((it) => `DROP COLUMN ${it}`).join(', ')}`);
  await h.rows(`DELETE FROM drizzle.__drizzle_migrations
    WHERE created_at > (SELECT min(created_at) FROM drizzle.__drizzle_migrations)`);
  const old = await h.rows('SELECT * FROM complaint ORDER BY id');

  await migrateComplaintDatabase(h.settings.databaseUrl);
  const now = await h.rows('SELECT * FROM complaint ORDER BY id');
  const values = { assignee_revision: null, moderation_version: 0, reopen_until: null };
  expect(now).toEqual(old.map((row) => ({ ...row, ...values })));
  expect(await pages()).toEqual(before);
  const listed = async (query: string) =>
    (await service.staffList(pa, query)).body.items.map(({ id }) => id);
  expect((await listed('')).sort()).toEqual([waiting, unrouted].sort());
  expect(await listed('?unrouted=true')).toEqual([unrouted]);
  await h.done(service, ex1, waiting, 'take');
  await h.done(service, ex1, waiting, 'close', { evidenceMediaIds: [await h.photo(ex1)] });
  expect((await service.page(waiting)).body.status).toBe('CLOSED');
});
