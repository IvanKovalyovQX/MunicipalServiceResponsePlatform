import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, type Instance } from '../../harness.ts';
import { linked, Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-16 D-09 DF-7: a link ends within 10 minutes, and no new one is made', async () => {
  const { id, author, f1, f2 } = await given.shown(given.w());
  const old = (await publicView(service, id)).page.files[0];
  for (const link of [old?.file, old?.preview]) {
    const url = new URL(link?.url ?? '');
    expect(Number(url.searchParams.get('X-Amz-Expires'))).toBeLessThanOrEqual(600);
    expect(Date.parse(link?.expiresAt ?? '') - Date.now()).toBeLessThanOrEqual(600_000);
    expect((await fetch(url)).status).toBe(200);
  }
  await h.decided(service, given.pa, id, { files: [{ id: f1, hidden: true }] });
  for (let round = 0; round < 3; round++) {
    const { files, all } = await publicView(service, id);
    expect(files).toEqual([f2]);
    expect(all).not.toContain(f1);
  }
  const readers = [await service.ownPage(author, id), await service.card(given.ex1, id)];
  for (const { body } of readers) {
    expect(linked(body.files)).toEqual([f1, f2]);
    expect((await fetch(body.files[0]?.file?.url ?? '')).status).toBe(200);
  }
});
