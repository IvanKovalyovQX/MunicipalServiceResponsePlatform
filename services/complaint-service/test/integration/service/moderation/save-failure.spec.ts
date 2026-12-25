import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, type Instance } from '../../harness.ts';
import { expectUndecided, Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-15 LIF-10 invariant 6: a decision without its log entry is not saved', async () => {
  // The sequence keeps its value after a rollback, which shows that the trigger was reached.
  await h.rows('CREATE SEQUENCE reached');
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN PERFORM nextval('reached'); RAISE EXCEPTION 'test'; END $$`);
  const { id, f1, f2 } = await given.w();
  const body = { moderationVersion: 0, ...(await h.showAll(id)) };
  const before = await h.trace(id);
  await h.rows(`CREATE TRIGGER fails BEFORE INSERT ON complaint_log
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const failed = await service.moderate(given.pa, id, body);
  await h.rows('DROP TRIGGER fails ON complaint_log');
  expect(failed.status).toBe(503);
  expect(await h.rows('SELECT is_called FROM reached')).toEqual([{ is_called: true }]);
  expect(await h.trace(id)).toEqual(before);
  await expectUndecided(service, id, f1, f2);

  const reply = await service.moderate(given.pa, id, body);
  expect([reply.status, reply.body]).toEqual([200, { id, moderationVersion: 1 }]);
  expect((await h.trace(id)).log.map(({ action }) => action)).toEqual(['submit', 'moderate']);
  expect((await publicView(service, id)).files).toEqual([f1, f2]);
});
