import { afterAll, beforeAll, expect, test } from 'vitest';
import { controller, Harness, platformAdmin, type Instance } from '../../harness.ts';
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

test('AC-39 PRT-03 DF-5: files have IDs, and only the portal admin may decide', async () => {
  const { pa, ex1 } = given;
  const [w, c, r] = [await given.w(), await given.c(), await given.w()];
  await h.done(service, ex1, r.id, 'reject', { reason: 'SPAM', comment: 'x' });
  await h.decided(service, pa, w.id, {
    ...{ text: 'SHOW' },
    files: [
      { id: w.f1, hidden: true },
      { id: w.f2, hidden: false },
    ],
  });
  const all = ['take', 'transfer', 'reject'];
  const readers = [
    [ex1, all],
    [controller(), []],
    [pa, ['transfer', 'reject']],
    [platformAdmin(), []],
  ] as const;
  for (const [reader, actions] of readers) {
    const read = async (id: string) => (await service.card(reader, id)).body;
    const isAdmin = reader.role === 'PORTAL_ADMIN';
    const [open, closed, rejected] = [await read(w.id), await read(c.id), await read(r.id)];
    expect(open).toMatchObject({ canModerate: isAdmin, moderationVersion: 1, actions });
    expect(closed).toMatchObject({ canModerate: isAdmin, moderationVersion: 0, actions: [] });
    expect(rejected).toMatchObject({ canModerate: false, moderationVersion: 0, actions: [] });
    const facts = (files: typeof open.files) => files.map(({ id, isHidden }) => [id, isHidden]);
    expect(facts(open.files)).toEqual([
      [w.f1, true],
      [w.f2, false],
    ]);
    expect(facts([...closed.files, ...closed.evidence])).toEqual([
      ...[c.f1, c.f2, c.e1].map((id) => [id, false]),
    ]);
    expect(facts(rejected.files)).toEqual([r.f1, r.f2].map((id) => [id, false]));
  }
});
