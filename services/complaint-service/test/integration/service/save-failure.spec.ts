import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'test'; END $$`);
});
afterAll(() => h.end());

test.each(['outbox', 'complaint_log', 'complaint'])(
  'AC-20 CMP-09, invariant 6: a failed insert into %s saves nothing at all',
  async (table) => {
    const r1 = resident();
    const photo = await h.photo(r1);
    const [key, body] = [randomUUID(), content([photo])];
    const count = () => Promise.all(['complaint', 'complaint_log', 'outbox'].map(h.count));
    const before = await count();
    await h.rows(
      `CREATE TRIGGER fails BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION fail()`,
    );
    const failed = await service.submit(r1, body, key);
    await h.rows(`DROP TRIGGER fails ON ${table}`);
    expect(failed.status).toBe(503);
    expect(await count()).toEqual(before);
    const { complaint_id } = await h.mediaRow(photo);
    expect(complaint_id).not.toBeNull();

    // At once: the failure has ended the lease.
    const again = await service.submit(r1, body, key);
    expect([again.status, again.body.id]).toEqual([201, complaint_id]);
    expect(await count()).toEqual(before.map((rows) => rows + 1));
  },
);
