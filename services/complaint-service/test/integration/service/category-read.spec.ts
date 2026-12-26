import { randomUUID } from 'node:crypto';
import type { CategoryUse } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  CATEGORY_TOKEN,
  DISTRICT,
  GATEWAY_TOKEN,
  Harness,
  K,
  KE,
  NOTIFICATION_TOKEN,
  platformAdmin,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

let category: string;
beforeEach(() => {
  category = randomUUID();
  const known = h.catalog.categories.get(K);
  if (known) h.catalog.categories.set(category, known);
  h.catalog.route(category, DISTRICT, UNIT);
});

const ask = (id: string, token: string | null = CATEGORY_TOKEN) =>
  service.call<CategoryUse>(
    'GET',
    `/internal/categories/${id}/complaints`,
    token === null ? {} : { [SERVICE_TOKEN_HEADER]: token },
  );
const isUsed = async (id: string) => {
  const { status, body } = await ask(id);
  expect(status).toBe(200);
  expect(Object.keys(body)).toEqual(['hasComplaints']);
  return body.hasComplaints;
};
const make = () => h.complaint(service, resident(), { categoryId: category });

test('stage1-admin-categories AC-08 ADM-07: a complaint counts in every status', async () => {
  const other = await h.complaint(service, resident(), { categoryId: KE });
  expect(await isUsed(category)).toBe(false);

  const id = await make();
  const seen = async () => [(await h.trace(id)).complaint.status, await isUsed(category)];
  expect(await seen()).toEqual(['OPEN', true]);
  const person = staff();
  await h.done(service, person, id, 'take');
  expect(await seen()).toEqual(['IN_PROGRESS', true]);
  await h.done(service, person, id, 'close', { evidenceMediaIds: [await h.photo(person)] });
  expect(await seen()).toEqual(['CLOSED', true]);
  expect((await h.trace(other)).complaint.category_id).toBe(KE);
});

test('stage1-admin-categories AC-08 ADM-07: a rejected one that is not public counts too', async () => {
  const id = await make();
  await h.reject(id);
  const { status, moderation_status: moderation } = (await h.trace(id)).complaint;
  expect([status, moderation]).toEqual(['REJECTED', 'PENDING']);
  expect(await isUsed(category)).toBe(true);
});

test('stage1-admin-categories AC-08 D-01: one that was transferred away does not count', async () => {
  const id = await make();
  expect(await isUsed(category)).toBe(true);
  await h.done(service, staff(), id, 'transfer', {
    ...{ categoryId: KE, districtId: DISTRICT, comment: 'Electricity' },
  });
  expect(await isUsed(category)).toBe(false);
  expect(await isUsed(KE)).toBe(true);
});

test('stage1-admin-categories AC-02: only catalog-service may ask, and may ask nothing else', async () => {
  for (const token of [null, 'guess', GATEWAY_TOKEN, NOTIFICATION_TOKEN]) {
    expect((await ask(category, token)).status, String(token)).toBe(401);
  }
  expect((await ask('abc')).status).toBe(400);

  const id = await make();
  const headers = { [SERVICE_TOKEN_HEADER]: CATEGORY_TOKEN };
  expect((await service.call('GET', `/api/v1/complaints/${id}`, headers)).status).toBe(401);
  expect((await service.as(platformAdmin(), 'GET', '/staff/complaints', { headers })).status).toBe(
    401,
  );
  const recipients = `/internal/complaints/${id}/recipients?event=received`;
  expect((await service.call('GET', recipients, headers)).status).toBe(401);
  const own = { [SERVICE_TOKEN_HEADER]: NOTIFICATION_TOKEN };
  expect((await service.call('GET', recipients, own)).status).toBe(200);
});

test('stage1-admin-categories spec 5.6: the question uses its index', async () => {
  const client = await h.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL enable_seqscan = off');
    const { rows } = await client.query<Record<string, string>>(
      'EXPLAIN SELECT EXISTS (SELECT 1 FROM complaint WHERE category_id = $1)',
      [category],
    );
    expect(rows.map((row) => row['QUERY PLAN']).join()).toContain('complaint_category');
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
