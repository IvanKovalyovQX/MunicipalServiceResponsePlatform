import { afterAll, beforeAll, expect, test } from 'vitest';
import { CITY_A, Harness, unitOf } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

test('AC-09 ADM-04: a new district name is on the staff page at once', async () => {
  const browser = await h.signedIn(await h.staff('EXECUTOR'));
  const unit = unitOf(CITY_A);
  expect((await browser.get('/staff/me', 200)).body.units).toEqual([unit]);
  const name = { uk: 'Служба благоустрою, Лівий район', en: 'Public amenities, Left District' };
  h.catalog.names.set(unit.id, name);
  expect((await browser.get('/staff/me', 200)).body.units).toEqual([{ ...unit, name }]);
});
