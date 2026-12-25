import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, O1, O2, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

const at = (hour: number) => new Date(Date.UTC(2026, 11, 20, hour));
async function submittedAt(hour: number): Promise<string> {
  h.clock.set(at(hour));
  const id = await h.complaint(service, resident());
  h.clock.set(null);
  return id;
}
async function walk(objectId: string, limit: number): Promise<string[]> {
  const found: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 20; page++) {
    const from: string = cursor === null ? '' : `&cursor=${cursor}`;
    const { body } = await service.history(objectId, `?limit=${limit}${from}`);
    expect(body.items.length).toBeLessThanOrEqual(limit);
    found.push(...body.items.map(({ id }) => id));
    cursor = body.nextCursor;
    if (cursor === null) return found;
  }
  throw new Error('The walk does not end');
}

test('AC-32 HIS-02, HIS-03, HIS-04: closed ones first, each group from new to old', async () => {
  const [c1, c2, c3] = [await submittedAt(1), await submittedAt(2), await submittedAt(3)];
  const [open1, taken, open2, rejected] = [
    ...[await submittedAt(4), await submittedAt(5), await submittedAt(6), await submittedAt(7)],
  ];
  // Closed in another order than submitted, and all of them before the newest open one.
  await h.close(c2, at(10));
  await h.close(c3, at(11));
  await h.close(c1, at(12));
  await h.fixture.take(taken ?? '', { staffId: randomUUID(), at: at(13) });
  await h.reject(rejected ?? '', at(14));

  const expected = [c1, c3, c2, open2, taken, open1];
  const calls = media.calls.length;
  const { body } = await service.history(O1);
  expect(body.items.map(({ id }) => id)).toEqual(expected);
  expect(body.nextCursor).toBeNull();
  for (const limit of [1, 2, 3, 4, 6]) expect(await walk(O1, limit), `${limit}`).toEqual(expected);
  expect(body.items.map(({ evidenceCount }) => evidenceCount)).toEqual([
    ...[1, 1, 1, undefined, undefined, undefined],
  ]);
  expect(body.items.map(({ status }) => status)).toEqual([
    ...['CLOSED', 'CLOSED', 'CLOSED', 'OPEN', 'IN_PROGRESS', 'OPEN'],
  ]);
  expect(body.items[0]?.closedAt).toBe(at(12).toISOString());
  expect(JSON.stringify(body)).not.toMatch(/https?:|MARKER|number|unit|due|author/i);
  // Risk E2: a list never asks for links.
  expect(media.calls).toHaveLength(calls);
});

test('AC-32: complaints of the same millisecond are neither lost nor repeated', async () => {
  const objectId = h.geo.addObject();
  h.clock.set(at(9));
  const author = resident();
  const ids = [];
  for (let count = 0; count < 4; count++) {
    ids.push(await service.submitted(author, content([await h.photo(author)], { objectId })));
  }
  h.clock.set(null);
  expect((await walk(objectId, 1)).sort()).toEqual(ids.sort());
});

test('AC-33 HIS-01: parameters that are not understood', async () => {
  const objectId = h.geo.addObject();
  for (let count = 0; count < 2; count++) await h.complaint(service, resident(), { objectId });
  const { nextCursor } = (await service.history(objectId, '?limit=1')).body;
  expect(nextCursor).not.toBeNull();
  expect((await service.history(objectId, `?cursor=${nextCursor}`)).status).toBe(200);
  for (const [object, query] of [
    ...['limit=0', 'limit=101', 'limit=abc', 'limit=', 'cursor=%25%25', 'cursor='].map((it) => [
      ...[objectId, it],
    ]),
    [O2, `cursor=${nextCursor}`],
    ...['page=2', 'limit=1&limit=1', `cursor=${nextCursor}&cursor=x`].map((it) => [objectId, it]),
    ['abc', ''],
  ]) {
    expect((await service.history(object ?? '', `?${query}`)).status, query).toBe(400);
  }
  const unknown = await service.history(randomUUID());
  expect(unknown).toMatchObject({ status: 200, body: { items: [], nextCursor: null } });
});
