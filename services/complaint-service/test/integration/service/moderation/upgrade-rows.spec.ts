import { afterAll, beforeAll, expect, test } from 'vitest';
import { migrateComplaintDatabase } from '../../../../src/infrastructure/migrate.ts';
import { Harness, resident, type Instance } from '../../harness.ts';
import { Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-41 DOC-05 DF-10: complaints of the previous version keep everything, and wait', async () => {
  const { pa, ex1 } = given;
  const r2 = resident();
  const [waiting, closed, rejected] = [await given.w(), await given.c(), await given.w()];
  await service.subscribe(r2, closed.id);
  await h.done(service, ex1, rejected.id, 'reject', { reason: 'SPAM', comment: 'x' });
  const made = [waiting, closed, rejected];
  /** Without the links, which are new each time, and the end that the old version did not fix. */
  const pages = async () => {
    const answers = [];
    for (const { id, author } of made) {
      answers.push((await service.page(id)).body, (await service.ownPage(author, id)).body);
    }
    const volatile = ['url', 'expiresAt', 'reopenUntil', 'correlationId'];
    return JSON.parse(
      JSON.stringify(answers, (key, value: unknown) => (volatile.includes(key) ? null : value)),
    ) as Record<string, unknown>[];
  };
  const withoutEnd = (all: Record<string, unknown>[]) =>
    all.map((page) => ({ ...page, reopenUntil: undefined }));
  const before = await pages();
  const rowsOf = (table: string) =>
    h.rows<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY id`);

  // The database as the previous version left it.
  await h.rows('DROP INDEX complaint_moderation');
  await h.rows('ALTER TABLE complaint DROP COLUMN moderation_version, DROP COLUMN reopen_until');
  await h.rows(`DELETE FROM drizzle.__drizzle_migrations
    WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)`);
  const [old, log] = [await rowsOf('complaint'), await rowsOf('complaint_log')];

  await migrateComplaintDatabase(h.settings.databaseUrl);
  const added = { moderation_version: 0, reopen_until: null };
  expect(await rowsOf('complaint')).toEqual(old.map((row) => ({ ...row, ...added })));
  expect(await rowsOf('complaint_log')).toEqual(log);
  expect(
    await h.rows(`SELECT 1 AS found FROM pg_indexes WHERE indexname = 'complaint_moderation'`),
  ).toEqual([{ found: 1 }]);
  expect(withoutEnd(await pages())).toEqual(withoutEnd(before));
  // Once more changes nothing.
  await migrateComplaintDatabase(h.settings.databaseUrl);
  expect(await rowsOf('complaint')).toEqual(old.map((row) => ({ ...row, ...added })));

  const listed = (await service.waitingList(pa)).body.items.map(({ id }) => id);
  expect(listed).toEqual([waiting.id, closed.id]);
  const own = (await service.ownPage(closed.author, closed.id)).body;
  expect(own.canReopen).toBe(true);
  expect(own).not.toHaveProperty('reopenUntil');
  await h.reopened(service, closed.author, closed.id);
  await h.decided(service, pa, waiting.id, await h.showAll(waiting.id));
});
