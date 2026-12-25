import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, resident, staff, UNIT, UNIT_E, type Instance } from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

const pages = async (limit: number) => {
  const ex1 = staff();
  const found: string[][] = [];
  for (let cursor: string | null = ''; cursor !== null;) {
    const more = cursor ? `&cursor=${cursor}` : '';
    const { status, body } = await service.staffList(ex1, `?limit=${limit}${more}`);
    expect(status).toBe(200);
    found.push(body.items.map(({ id }) => id));
    cursor = body.nextCursor;
  }
  return found;
};

test('AC-07 PRT-02: priority first, then the oldest, each once', async () => {
  const ids: string[] = [];
  for (const minute of [0, 1, 2, 3, 4]) {
    h.clock.set(`2026-12-20T10:0${minute}:00Z`);
    ids.push(await h.complaint(service, resident()));
  }
  h.clock.set(null);
  const [first, second, third, fourth, fifth] = ids as [string, string, string, string, string];
  await h.rows('UPDATE complaint SET is_priority = true WHERE id = ANY ($1)', [[second, fourth]]);
  expect(await pages(2)).toEqual([[second, fourth], [first, third], [fifth]]);
  expect(await pages(5)).toEqual([[second, fourth, first, third, fifth]]);

  // The same moment for all: the ID decides, and paging still loses nothing.
  await h.rows(`UPDATE complaint SET is_priority = false, created_at = '2026-12-20T10:00:00.123Z'`);
  expect(await pages(2)).toEqual([
    [...ids].sort().slice(0, 2),
    [...ids].sort().slice(2, 4),
    [...ids].sort().slice(4),
  ]);
});

test('AC-09 spec 4.5: a cursor belongs to the person, the access and the filters', async () => {
  const ex1 = staff();
  const cursor = (await service.staffList(ex1, '?limit=2')).body.nextCursor ?? '';
  expect(cursor).not.toBe('');
  const status = async (actor: typeof ex1, query: string) =>
    (await service.staffList(actor, `?${query}`)).status;
  expect(await status(ex1, `cursor=${cursor}`)).toBe(200);
  expect(await status(ex1, `cursor=${cursor}&priority=true`)).toBe(400);
  expect(await status(ex1, `cursor=${cursor.slice(4)}`)).toBe(400);
  expect(await status(staff(), `cursor=${cursor}`)).toBe(400);
  expect(await status({ ...ex1, unitIds: [UNIT, UNIT_E] }, `cursor=${cursor}`)).toBe(400);
});
