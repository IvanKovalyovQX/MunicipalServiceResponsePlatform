import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  DISTRICT,
  DISTRICT_B,
  Harness,
  K,
  KB,
  KE,
  O1,
  problem,
  resident,
  staff,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-22 LIF-08 D-03: every refusal names its field, and nothing changes', async () => {
  const ex1 = staff();
  const id = await h.complaint(service, resident());
  const before = await h.trace(id);
  const ask = async (over: object = {}) => {
    const body = { categoryId: KE, districtId: DISTRICT, comment: 'x', ...over };
    const reply = await h.act(service, ex1, id, 'transfer', body);
    expect(await h.trace(id)).toEqual(before);
    const { code, errors } = problem(reply);
    return [reply.status, code, errors?.[0]?.field, errors?.[0]?.reason];
  };

  h.catalog.change(KE, { enabled: false });
  expect(await ask()).toEqual([422, 'CATEGORY_DISABLED', 'categoryId', 'INVALID']);
  h.catalog.change(KE, { enabled: true });

  const noUnit = [409, 'CONFLICT', 'districtId', 'NO_DEPARTMENT'];
  h.catalog.route(KE, DISTRICT, null);
  expect(await ask()).toEqual(noUnit);
  h.catalog.route(KE, DISTRICT, UNIT_E);
  const unit = h.catalog.units.get(UNIT_E);
  if (!unit) throw new Error('No unit');
  h.catalog.units.set(UNIT_E, { ...unit, active: false });
  expect(await ask()).toEqual(noUnit);
  h.catalog.units.set(UNIT_E, unit);

  const invalid = (field: string, reason = 'INVALID') => [400, 'VALIDATION_FAILED', field, reason];
  expect(await ask({ categoryId: K })).toEqual(invalid('categoryId'));
  expect(await ask({ districtId: O1 })).toEqual(invalid('districtId'));
  expect(await ask({ districtId: DISTRICT_B })).toEqual(invalid('districtId'));
  expect(await ask({ categoryId: KB })).toEqual(invalid('categoryId'));
  expect(await ask({ categoryId: undefined })).toEqual(invalid('categoryId', 'REQUIRED'));
  expect(await ask({ comment: '' })).toEqual(invalid('comment', 'REQUIRED'));
  expect(await ask({ comment: 'я'.repeat(1001) })).toEqual(invalid('comment', 'TOO_LONG'));
  expect((await ask({ unitId: UNIT_E }))[0]).toBe(400);

  h.catalog.mode = 'fails';
  expect(await ask()).toEqual([502, 'UPSTREAM_UNAVAILABLE', undefined, undefined]);
  h.catalog.mode = 'answers';
  // A setting of the city is missing.
  h.catalog.status = 503;
  expect((await ask())[0]).toBe(502);
  h.catalog.status = 200;
  expect(
    (
      await h.act(service, ex1, id, 'transfer', {
        ...{ categoryId: KE, districtId: DISTRICT, comment: 'x' },
      })
    ).status,
  ).toBe(200);
});
