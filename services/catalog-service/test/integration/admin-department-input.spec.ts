import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, expectRefused, GREEN, refusalOf, text } from './admin-support.ts';
import { Harness, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const long = (length: number) => 'Ї'.repeat(length);
const wrong = (...errors: string[]) => [400, 'VALIDATION_FAILED', ...errors];
const REUSED = [409, 'CONFLICT'];

test.each([
  [text('Парки', ''), wrong('name.en REQUIRED')],
  [text('\u200b\u200b', 'Parks'), wrong('name.uk REQUIRED')],
  [text('П', 'P'), wrong('name.uk TOO_SHORT', 'name.en TOO_SHORT')],
  [text(long(81), 'Parks'), wrong('name.uk TOO_LONG')],
  [text('Па\u0007рки', 'Parks'), wrong('name.uk INVALID')],
  [text('  дорожня   СЛУЖБА ', 'Curbs'), [...REUSED, 'name.uk REUSED']],
  ['Parks', wrong('name.uk INVALID', 'name.en INVALID')],
  [{ uk: 'Парки', en: 'Parks', pl: 'Parki' }, wrong('name INVALID')],
  [undefined, wrong('name.uk REQUIRED', 'name.en REQUIRED')],
])('stage1-admin-departments AC-05 D-07 D-08: adding %j is refused', async (name, refusal) => {
  await expectRefused(h, () => pl.postDepartment({ name }), refusal);
});

test('stage1-admin-departments AC-05 D-08: an edit with a used name, an unknown field or no version', async () => {
  const { id, version, name } = await pl.seeDepartment('Repair service');
  const put = (body: object) => () => pl.putDepartment(id, body);
  const used = { version, name: { ...name, en: 'road SERVICE' } };
  await expectRefused(h, put(used), [...REUSED, 'name.en REUSED']);
  await expectRefused(h, put({ name }), wrong('version REQUIRED'));
  await expectRefused(h, put({ name: text('П', 'Parks'), version: 0 }), [
    ...wrong('version INVALID', 'name.uk TOO_SHORT'),
  ]);
  await expectRefused(h, put({ name, version, enabled: false }), wrong());
  await expectRefused(h, () => pl.postDepartment({ name: GREEN, version: 1 }), wrong());
  await expectRefused(h, () => pl.deleteDepartment(id, 'x'), wrong('version INVALID'));
  await expectRefused(h, () => pl.call('DELETE', `/departments/${id}`), wrong('version REQUIRED'));
  await expectRefused(h, () => pl.deleteDepartment('1', 1), wrong());
});

test('stage1-admin-departments AC-05 D-07 D-08: the limits, tidied spaces and the name of a category', async () => {
  for (const name of [
    text('Їж', 'Їж'),
    text(long(80), long(80)),
    text('Дорожнє покриття', 'Road surfacing'),
  ]) {
    expect((await pl.postDepartment({ name })).body).toMatchObject({ name });
  }
  const spaced = await pl.postDepartment({ name: text('  Зелені \t зони ', 'Green\n areas') });
  expect(spaced.body.name).toEqual(text('Зелені зони', 'Green areas'));
  // The name of a deleted one is free again.
  const green = await pl.addedDepartment();
  expect(refusalOf(await pl.postDepartment({ name: GREEN }))[0]).toBe(409);
  expect((await pl.deleteDepartment(green.id, 1)).status).toBe(204);
  expect((await pl.postDepartment({ name: GREEN })).status).toBe(201);
});
