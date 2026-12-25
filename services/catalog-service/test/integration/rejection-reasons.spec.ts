import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, B, cities, Harness, TOKENS, type Instance } from './harness.ts';

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterEach(() => h.close());

const reasons = (cityId = A) => service.get(`/api/v1/cities/${cityId}/rejection-reasons`);

test('AC-26 LIF-07: only enabled reasons, in their order, with a code and a name', async () => {
  await h.sync(service);
  await h.rows(
    `UPDATE rejection_reason SET status = 'DISABLED' WHERE city_id = $1 AND code = 'DUPLICATE'`,
    [A],
  );
  expect(await reasons()).toEqual({
    status: 200,
    body: {
      items: [
        { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } },
        {
          code: 'NOT_MUNICIPAL',
          name: { uk: 'Проблема не належить до міських служб', en: 'Not a municipal problem' },
        },
        {
          code: 'INSUFFICIENT_INFORMATION',
          name: { uk: 'Недостатньо інформації', en: 'Insufficient information' },
        },
      ],
    },
  });
  expect((await reasons(B)).body.items).toHaveLength(4);
});

test('AC-45 B-21: a switched-off city keeps its reasons', async () => {
  await h.sync(service);
  h.geo.cities = cities().slice(1);
  await h.sync(service);
  const { status, body } = await reasons();
  expect([status, body.items?.length]).toEqual([200, 4]);
});

test('AC-26: an unknown city, one not read yet and a malformed ID', async () => {
  expect((await reasons()).status).toBe(503);
  await h.sync(service);
  expect((await reasons(UNKNOWN)).status).toBe(404);
  expect((await reasons('abc')).status).toBe(400);
});

test('ROLE-02: the reasons open for the gateway only', async () => {
  await h.sync(service);
  const path = `/api/v1/cities/${A}/rejection-reasons`;
  for (const token of [null, 'guess', TOKENS.identity, TOKENS.media, TOKENS.complaint]) {
    expect((await service.get(path, token)).status).toBe(401);
  }
});
