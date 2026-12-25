import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  Harness,
  HOUR,
  MINUTE,
  problem,
  resident,
  send,
  type Instance,
} from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

/** Records of unattached files that were asked for an hour ago. */
async function files(ownerId: string, count: number, status = 'UPLOADING'): Promise<string[]> {
  const ids = Array.from({ length: count }, () => randomUUID());
  const asked = new Date(Date.now() - HOUR);
  for (const id of ids) {
    await h.rows(
      `INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, reason, size,
         limit_bytes, created_at, upload_expires_at, expires_at)
       VALUES ($1, 'RESIDENT', $2, $3, 'PHOTO', $4, $5, 1000, 1000, $6, $7, $8)`,
      [
        ...[id, ownerId, CITY_A, status, status === 'FAILED' ? 'DAMAGED' : null, asked],
        ...[new Date(asked.getTime() + 15 * MINUTE), new Date(asked.getTime() + 24 * HOUR)],
      ],
    );
  }
  return ids;
}
const waitOf = (answer: { headers: Headers }) => Number(answer.headers.get('retry-after'));

test('AC-11 DF-04 OI-07: 30 places for unattached files', async () => {
  const actor = resident();
  await files(actor.accountId, 15);
  await files(actor.accountId, 14, 'FAILED');
  const thirtieth = await service.request(actor, 'PHOTO', 1000);
  expect(thirtieth.status).toBe(201);

  const refused = await service.request(actor, 'PHOTO', 1000);
  expect([refused.status, problem(refused).code]).toEqual([429, 'RATE_LIMITED']);
  expect(waitOf(refused)).toBeGreaterThan(22 * 3600);
  expect(waitOf(refused)).toBeLessThanOrEqual(86_400);
  // Somebody else is not affected.
  expect((await service.request(resident(), 'PHOTO', 1000)).status).toBe(201);

  // A removed file keeps its place while its permission still works.
  expect((await service.remove(actor, thirtieth.body.id)).status).toBe(204);
  const still = await service.request(actor, 'PHOTO', 1000);
  expect(still.status).toBe(429);
  expect(waitOf(still)).toBeGreaterThanOrEqual(1);
  expect(waitOf(still)).toBeLessThanOrEqual(900);

  await h.set(thirtieth.body.id, 'upload_expires_at', new Date(Date.now() - 1000));
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(429);
});

test('AC-11: at least one second when the cleanup is overdue', async () => {
  const actor = resident();
  const [first = ''] = await files(actor.accountId, 30);
  await h.set(first, 'expires_at', new Date(Date.now() - HOUR));
  const refused = await service.request(actor, 'PHOTO', 1000);
  expect([refused.status, waitOf(refused)]).toEqual([429, 1]);
});

test('AC-11: attached files do not count', async () => {
  const actor = resident();
  const ids = await files(actor.accountId, 30, 'PROCESSING');
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(429);
  expect((await service.attach(actor, ids.slice(0, 1), randomUUID())).status).toBe(200);
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
});

test('AC-11: five requests for the last place at the same moment', async () => {
  const actor = resident();
  await files(actor.accountId, 29);
  const answers = await Promise.all(
    Array.from({ length: 5 }, () => service.request(actor, 'PHOTO', 1000)),
  );
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 429, 429, 429, 429]);
});

test('AC-12 OI-07: asking, sending and removing in a loop fills nothing', async () => {
  const actor = resident();
  const bytes = Buffer.alloc(1_000_000, 1);
  const statuses: number[] = [];
  const ids: string[] = [];
  for (let round = 0; round < 40; round++) {
    const answer = await service.request(actor, 'PHOTO', bytes.length);
    statuses.push(answer.status);
    if (answer.status !== 201) continue;
    ids.push(answer.body.id);
    expect((await send(answer.body, bytes)).status).toBe(204);
    expect((await service.remove(actor, answer.body.id)).status).toBe(204);
  }
  expect(statuses).toEqual([...Array<number>(30).fill(201), ...Array<number>(10).fill(429)]);
  await service.service.upkeep.sweep();
  const left = [...(await h.objects('upload')), ...(await h.objects('result'))];
  expect(left.filter((key) => ids.some((id) => key.startsWith(id)))).toEqual([]);
});
