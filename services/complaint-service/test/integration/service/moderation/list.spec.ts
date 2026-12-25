import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_B,
  content,
  DISTRICT,
  Harness,
  K,
  KB,
  OB,
  portalAdmin,
  problem,
  resident,
  staff,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const pa = portalAdmin();
beforeAll(async () => {
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: 1 } } });
  service = await h.instance();
});
afterAll(() => h.end());

const ids = async (query = '') =>
  (await service.waitingList(pa, query)).body.items.map(({ id }) => id);

test('AC-02 PRV-04: every active or resolved complaint that waits, oldest first', async () => {
  const ex1 = staff();
  let minute = 0;
  const submit = async (over: Parameters<typeof content>[1] = {}, photo?: string) => {
    h.clock.set(new Date(Date.parse('2026-12-20T10:00:00Z') + minute++ * 60_000));
    const r1 = resident();
    if (photo === undefined) return h.complaint(service, r1, over);
    const file = await h.photo(r1, { status: 'PROCESSING' });
    return service.submitted(r1, content([await h.photo(r1), file], over));
  };
  const open = await submit();
  const closed = await submit();
  h.catalog.route(K, DISTRICT, null);
  const unrouted = await submit();
  h.catalog.route(K, DISTRICT, (await h.trace(open)).complaint.unit_id as string);
  const inProgress = await submit({}, 'processing');
  const rejected = await submit();
  const decided = await submit();
  const elsewhere = await submit({ objectId: OB, categoryId: KB });
  h.clock.set(null);
  await h.closed(service, ex1, closed);
  await h.done(service, ex1, inProgress, 'take');
  await h.done(service, ex1, rejected, 'reject', { reason: 'SPAM', comment: 'x' });
  expect(await ids()).toEqual([open, closed, unrouted, inProgress, decided]);
  await h.decided(service, pa, decided, await h.showAll(decided));

  const { items, nextCursor } = (await service.waitingList(pa)).body;
  expect([items.map(({ id }) => id), nextCursor]).toEqual([
    [open, closed, unrouted, inProgress],
    null,
  ]);
  expect(items.map(({ filesProcessing }) => filesProcessing)).toEqual([false, false, false, true]);
  expect(items.map(({ status }) => status)).toEqual(['OPEN', 'CLOSED', 'OPEN', 'IN_PROGRESS']);
  const card = (await service.card(pa, open)).body;
  const { number, status, category, object, districtId, createdAt, timeZone } = card;
  expect(items[0]).toEqual({
    ...{ id: open, number, status, category, object, districtId, createdAt, timeZone },
    filesProcessing: false,
  });
  const other = portalAdmin({ cityId: CITY_B });
  expect((await service.waitingList(other)).body.items.map(({ id }) => id)).toEqual([elsewhere]);
});

test('AC-03: pages follow each other, and anything unknown is refused', async () => {
  const all = await ids();
  expect(all.length).toBeGreaterThanOrEqual(3);
  const pages: string[][] = [];
  let cursor: string | null = null;
  do {
    const query: string = `?limit=1${cursor ? `&cursor=${cursor}` : ''}`;
    const { body } = await service.waitingList(pa, query);
    pages.push(body.items.map(({ id }) => id));
    cursor = body.nextCursor;
  } while (cursor);
  expect(pages).toEqual(all.map((id) => [id]));

  const first = (await service.waitingList(pa, '?limit=1')).body.nextCursor ?? '';
  const garbled = `${first.slice(0, -4)}AAAA`;
  for (const query of ['limit=0', 'limit=101', 'limit=x', 'status=OPEN', `cursor=${garbled}`]) {
    const reply = await service.waitingList(pa, `?${query}`);
    expect([reply.status, problem(reply).code], query).toEqual([400, 'VALIDATION_FAILED']);
  }
  const stranger = portalAdmin({ cityId: CITY_B });
  expect((await service.waitingList(stranger, `?cursor=${first}`)).status).toBe(400);
  expect((await service.waitingList(pa, `?cursor=${first}`)).status).toBe(200);
});
