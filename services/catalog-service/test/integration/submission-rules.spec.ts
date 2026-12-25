import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, B, cities, EAST, Harness, TOKENS, WEST, west, type Instance } from './harness.ts';

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
let h: Harness;
let service: Instance;
let road: string;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  road = await categoryOf(A);
});
afterEach(() => h.close());

async function categoryOf(cityId: string): Promise<string> {
  const [row] = await h.rows<{ id: string }>(
    `SELECT id FROM category WHERE city_id = $1 AND code = 'road'`,
    [cityId],
  );
  return row?.id ?? '';
}
const routeTo = async (districtId: string) => {
  const [row] = await h.rows<{ id: string }>(
    `SELECT u.id FROM unit u JOIN department d ON d.id = u.department_id
     WHERE d.code = 'road' AND u.district_id = $1`,
    [districtId],
  );
  return row?.id ?? '';
};

test('AC-10 LIF-02, ADM-08: the category, the unit of the district and the settings', async () => {
  const { status, body } = await service.rules(road, WEST);
  expect(status).toBe(200);
  expect(body).toEqual({
    category: { id: road, name: { uk: 'Дорожнє покриття', en: 'Road surfacing' }, enabled: true },
    district: { id: WEST, name: { uk: 'Західний район', en: 'West District' } },
    unitId: await routeTo(WEST),
    resolutionHours: 336,
    reopenWindowHours: 168,
    complaintsPerDay: 10,
    maxPhotos: 5,
    maxVideos: 1,
    rejectionReasons: [
      { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } },
      {
        code: 'NOT_MUNICIPAL',
        name: { uk: 'Проблема не належить до міських служб', en: 'Not a municipal problem' },
      },
      { code: 'DUPLICATE', name: { uk: 'Дублікат', en: 'Duplicate' } },
      {
        code: 'INSUFFICIENT_INFORMATION',
        name: { uk: 'Недостатньо інформації', en: 'Insufficient information' },
      },
    ],
  });
  expect((await service.rules(road, EAST)).body.unitId).toBe(await routeTo(EAST));
});

test('AC-08 ADM-07: a disabled category says so; a foreign and an unknown one are null', async () => {
  await h.rows(`UPDATE category SET status = 'DISABLED' WHERE id = $1`, [road]);
  expect((await service.rules(road, WEST)).body.category).toMatchObject({ enabled: false });
  for (const id of [await categoryOf(B), UNKNOWN]) {
    const { status, body } = await service.rules(id, WEST);
    expect([status, body.category, body.unitId]).toEqual([200, null, null]);
  }
});

test('AC-10 LIF-02 OI-06: no route, an unknown district and an inactive unit give no unit', async () => {
  // Another district of the same city, whose unit then stops working.
  await h.rows('UPDATE routing_rule SET unit_id = $1 WHERE category_id = $2 AND district_id = $3', [
    ...[await routeTo(EAST), road, WEST],
  ]);
  expect((await service.rules(road, WEST)).body.unitId).toBe(await routeTo(EAST));
  h.geo.cities = [{ id: A, districts: [west()] }, ...cities().slice(1)];
  await h.sync(service);
  expect((await service.rules(road, WEST)).body.unitId).toBeNull();

  await h.rows('DELETE FROM routing_rule WHERE category_id = $1', [road]);
  const without = await service.rules(road, WEST);
  expect([without.status, without.body.unitId]).toEqual([200, null]);
  expect((await service.rules(road, UNKNOWN)).body).toMatchObject({
    category: { id: road },
    unitId: null,
  });
});

test('stage1-queue AC-22 T-9: a district that is unknown, foreign or gone differs from a missing route', async () => {
  await h.rows('DELETE FROM routing_rule WHERE category_id = $1', [road]);
  expect((await service.rules(road, WEST)).body).toMatchObject({
    district: { id: WEST },
    unitId: null,
  });
  const foreign = cities()[1]?.districts[0]?.id ?? '';
  for (const id of [UNKNOWN, foreign]) {
    expect((await service.rules(road, id)).body.district).toBeNull();
  }
  h.geo.cities = [{ id: A, districts: [west()] }, ...cities().slice(1)];
  await h.sync(service);
  expect((await service.rules(road, EAST)).body.district).toBeNull();
});

test('stage1-queue AC-45 AC-22: a switched-off city keeps its district and rules, but no unit', async () => {
  h.geo.cities = cities().slice(1);
  await h.sync(service);
  const { status, body } = await service.rules(road, WEST);
  expect([status, body.unitId]).toEqual([200, null]);
  expect(body).toMatchObject({ category: { enabled: true }, district: { id: WEST } });
  expect(body.rejectionReasons).toHaveLength(4);
});

test('ADM-08: only enabled rejection reasons are offered', async () => {
  await h.rows(`UPDATE rejection_reason SET status = 'DISABLED' WHERE code <> 'SPAM'`);
  const { rejectionReasons } = (await service.rules(road, WEST)).body;
  expect(rejectionReasons).toEqual([{ code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } }]);
});

test.each([
  ...['resolution_hours', 'reopen_window_hours', 'complaints_per_day'],
  ...['max_photos', 'max_videos'],
])('AC-12 invariant 9: without %s there is no built-in value', async (key) => {
  await h.rows('DELETE FROM setting WHERE city_id = $1 AND key = $2', [A, key]);
  const { status, body } = await service.rules(road, WEST);
  expect([status, body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
});

test('AC-12: an unknown city, one not read yet, a closed database and bad input', async () => {
  expect((await service.rules(road, WEST, UNKNOWN)).status).toBe(404);
  const path = `/internal/cities/${A}/submission-rules`;
  for (const query of [
    '',
    `?categoryId=${road}`,
    `?categoryId=${road}&districtId=abc`,
    `?categoryId=${road}&categoryId=${road}&districtId=${WEST}`,
  ]) {
    expect((await service.get(path + query, TOKENS.complaint)).status, query).toBe(400);
  }
  await h.rows('UPDATE city SET synced_at = NULL WHERE id = $1', [A]);
  expect((await service.rules(road, WEST)).status).toBe(503);

  const nowhere = await h.instance('postgres://nobody:nothing@127.0.0.1:1/none');
  expect((await nowhere.rules(road, WEST)).status).toBe(503);
});

test('AC-55 ROLE-02: the credential of complaint-service opens this route, the units and no other', async () => {
  const path = `/internal/cities/${A}/submission-rules?categoryId=${road}&districtId=${WEST}`;
  for (const token of [null, 'guess', TOKENS.gateway, TOKENS.identity, TOKENS.media]) {
    expect((await service.get(path, token)).status).toBe(401);
  }
  const units = `/internal/cities/${A}/units`;
  for (const token of [TOKENS.complaint, TOKENS.identity]) {
    expect((await service.get(units, token)).status).toBe(200);
  }
  for (const token of [null, 'guess', TOKENS.gateway, TOKENS.media]) {
    expect((await service.get(units, token)).status).toBe(401);
  }
  for (const other of [
    `/internal/cities/${A}/file-limits`,
    ...['units', 'categories', 'limits', 'rejection-reasons'].map(
      (list) => `/api/v1/cities/${A}/${list}`,
    ),
  ]) {
    expect((await service.get(other, TOKENS.complaint)).status, other).toBe(401);
  }
});
