import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, O1, O2, resident, TEXT, UNIT, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-35 HIS-05, HIS-06, ROLE-02: only the own ones, newest first', async () => {
  const [r1, r2] = [resident(), resident()];
  const first = await h.complaint(service, r1);
  const second = await h.complaint(service, r1, { objectId: O2 });
  await h.complaint(service, r2);
  const third = await h.complaint(service, r1);
  const ids = async (query = '') => (await service.own(r1, query)).body.items.map(({ id }) => id);
  expect(await ids()).toEqual([third, second, first]);
  expect(await ids(`?objectId=${O1}`)).toEqual([third, first]);

  const one = (await service.own(r1, '?limit=1')).body;
  const two = (await service.own(r1, `?limit=1&cursor=${one.nextCursor}`)).body;
  const three = (await service.own(r1, `?limit=1&cursor=${two.nextCursor}`)).body;
  expect([one, two, three].map(({ items }) => items[0]?.id)).toEqual([third, second, first]);
  expect(three.nextCursor).toBeNull();
  const numbers = (await service.own(r1)).body.items.map(({ number }) => number);
  expect([...numbers].sort((a, b) => b - a)).toEqual(numbers);

  for (const query of ['objectId=abc', 'status=OPEN', `objectId=${O1}&objectId=${O2}`]) {
    expect((await service.own(r1, `?${query}`)).status, query).toBe(400);
  }
  // A cursor belongs to one filter.
  expect((await service.own(r1, `?objectId=${O1}&cursor=${one.nextCursor}`)).status).toBe(400);
  // It holds nothing about the person.
  const cursor = Buffer.from(one.nextCursor ?? '', 'base64url').toString();
  expect(cursor).not.toContain(r1.accountId);
});

test('AC-37 HIS-06, LIF-07, OI-03: why it was rejected, and how it was closed', async () => {
  const r1 = resident();
  const closed = await h.complaint(service, r1);
  await h.close(closed, undefined, 'Fixed');
  const rejected = await h.complaint(service, r1);
  await h.reject(rejected);
  const rejection = {
    reason: { code: 'DUPLICATE', name: { uk: 'Дублікат', en: 'Duplicate' } },
    comment: 'Same as another',
  };
  const { items } = (await service.own(r1)).body;
  expect(items).toMatchObject([
    { id: rejected, status: 'REJECTED', rejection },
    { id: closed, status: 'CLOSED' },
  ]);
  expect(items[1]).not.toHaveProperty('rejection');

  expect((await service.ownPage(r1, rejected)).body).toMatchObject({ rejection, evidence: [] });
  const page = (await service.ownPage(r1, closed)).body;
  expect(page).toMatchObject({
    ...{ status: 'CLOSED', closingComment: 'Fixed', description: TEXT, filesUnavailable: false },
    files: [{ kind: 'PHOTO', status: 'READY', file: {}, preview: {} }],
    evidence: [{ kind: 'PHOTO', file: {}, preview: {} }],
  });
  for (const link of [page.evidence[0]?.file, page.files[0]?.preview]) {
    expect((await fetch(link?.url ?? '')).status).toBe(200);
  }
  expect(JSON.stringify(page)).not.toContain(UNIT);
  expect((await service.page(closed)).body).not.toHaveProperty('closingComment');
});
