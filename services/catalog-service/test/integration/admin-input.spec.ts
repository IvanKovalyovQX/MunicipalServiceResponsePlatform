import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, expectRefused, text } from './admin-support.ts';
import { B, Harness } from './harness.ts';

let h: Harness;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  const service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

const content = async (over: object = {}) => ({
  ...{ name: text('Бордюри', 'Curbs'), examples: text('Бордюр', 'Curb') },
  departmentId: await pl.department('Road service'),
  ...over,
});
const long = (length: number) => 'x'.repeat(length);
const wrong: [string, object, string[]][] = [
  ['an empty name', { name: text('Бордюри', '') }, ['name.en REQUIRED']],
  ['spaces only', { name: text(' \n ', 'Curbs') }, ['name.uk REQUIRED']],
  ['a name of 1 character', { name: text('Бордюри', 'C') }, ['name.en TOO_SHORT']],
  ['a name of 81', { name: text(long(81), 'Curbs') }, ['name.uk TOO_LONG']],
  ['examples of 201', { examples: text('Бордюр', long(201)) }, ['examples.en TOO_LONG']],
  ['a control character', { name: text('Бор\u0000дюри', 'Curbs') }, ['name.uk INVALID']],
  ['half a character', { name: text('Бордюри', 'Curbs \ud83c') }, ['name.en INVALID']],
  ['a number as a name', { name: { uk: 1, en: 'Curbs' } }, ['name.uk INVALID']],
  ['a text as a name', { name: 'Curbs' }, ['name.uk INVALID', 'name.en INVALID']],
  ['no department', { departmentId: undefined }, ['departmentId REQUIRED']],
  ['a department that is no ID', { departmentId: 'road' }, ['departmentId INVALID']],
  ['another language', { name: { uk: 'Бордюри', en: 'Curbs', de: 'x' } }, ['name INVALID']],
  ['an unknown field', { enabled: false }, []],
  [
    'everything at once',
    { name: undefined, examples: text('', 'C'), departmentId: null },
    [
      ...['name.uk REQUIRED', 'name.en REQUIRED', 'examples.uk REQUIRED'],
      ...['examples.en TOO_SHORT', 'departmentId INVALID'],
    ],
  ],
];
test.each(wrong)('AC-05 CMP-02 D-09: %s is refused', async (_, over, errors) => {
  const body = await content(over);
  await expectRefused(h, () => pl.post(body), [400, 'VALIDATION_FAILED', ...errors]);
});

test.each(['null', '[]', '"x"', undefined])('AC-05: a body of %s is refused', async (body) => {
  const parsed: unknown = body === undefined ? undefined : JSON.parse(body);
  await expectRefused(h, () => pl.post(parsed), [400, 'VALIDATION_FAILED']);
});

test('AC-05 D-12: a name of the city is refused in any case and with any spaces', async () => {
  const road = await pl.see('Road surfacing');
  await pl.changed(road, { enabled: false });
  const add = async (uk: string, en: string) => pl.post(await content({ name: text(uk, en) }));
  const reused = (...fields: string[]) => [409, 'CONFLICT', ...fields.map((it) => `${it} REUSED`)];
  await expectRefused(h, () => add('  дорожнє   ПОКРИТТЯ ', 'Curbs'), reused('name.uk'));
  await expectRefused(h, () => add('Бордюри', 'ROAD surfacing'), reused('name.en'));
  await expectRefused(
    h,
    () => add('Дорожнє покриття', 'Road surfacing'),
    reused('name.uk', 'name.en'),
  );
  const { id, ...repair } = await pl.see('Repair works');
  const renamed = { ...repair, name: { ...repair.name, en: 'road SURFACING' } };
  await expectRefused(h, () => pl.put(id, renamed), reused('name.en'));
  // Its own name is not another one, and another city has its own names.
  const own = { ...repair, name: { ...repair.name, en: 'REPAIR works' } };
  expect((await pl.put(id, own)).status).toBe(200);
  const department = await pl.department('Road service', B);
  const elsewhere = await content({ name: text('Лавки', 'Curbs'), departmentId: department });
  expect((await pl.post(elsewhere, B)).status).toBe(201);
});

test('AC-05 spec 5.3: two equal names from before do not stop another change', async () => {
  const [one, two] = [await pl.see('Plumbing problems'), await pl.see('Electrical problems')];
  await h.rows('UPDATE category SET name = $2 WHERE id = $1', [two.id, one.name]);
  expect(await pl.changed({ ...two, name: one.name }, { enabled: false })).toMatchObject({
    ...{ enabled: false, name: one.name },
  });
});

test('AC-05 D-09: the exact limits are accepted, and spaces are tidied', async () => {
  const limits = await content({ name: text('Їж', long(80)), examples: text(long(200), 'ab') });
  expect((await pl.post(limits)).body).toMatchObject(limits);
  const spaced = await content({ name: text('  Зелені \t зони ', 'Green\n areas') });
  expect((await pl.post(spaced)).body.name).toEqual(text('Зелені зони', 'Green areas'));
  // B-09: neither a blank name nor the same one again.
  const blank = await pl.post(await content({ name: text('\u200b\u200b', 'Blank') }));
  expect(blank).toMatchObject({
    status: 400,
    body: { errors: [{ field: 'name.uk', reason: 'REQUIRED' }] },
  });
  const again = await pl.post(await content({ name: text('Зеле\u00adні зони\u202e', 'Other') }));
  expect(again).toMatchObject({
    status: 409,
    body: { errors: [{ field: 'name.uk', reason: 'REUSED' }] },
  });
});

test('AC-05 spec 4.5: the department is of this city, and enabled when it is chosen', async () => {
  const refusal = [400, 'VALIDATION_FAILED', 'departmentId INVALID'];
  const foreign = await content({ departmentId: await pl.department('Road service', B) });
  await expectRefused(h, () => pl.post(foreign), refusal);

  const plumbing = await pl.department('Plumbing service');
  await h.rows(`UPDATE department SET status = 'DISABLED' WHERE id = $1`, [plumbing]);
  const { items } = (await pl.departments()).body as { items: { id: string; enabled: boolean }[] };
  expect(items.filter((it) => !it.enabled).map((it) => it.id)).toEqual([plumbing]);
  const wanted = await content({ departmentId: plumbing });
  await expectRefused(h, () => pl.post(wanted), refusal);
  const { id, ...repair } = await pl.see('REPAIR works');
  await expectRefused(h, () => pl.put(id, { ...repair, departmentId: plumbing }), refusal);
  // One that has it already keeps it.
  const known = await pl.see('Plumbing problems');
  const examples = text('Протікання', 'Leak');
  expect(await pl.changed(known, { examples })).toMatchObject({ examples, departmentId: plumbing });
});

test('AC-05 spec 5.2: a change and a deletion need a version, whatever the ID', async () => {
  const unknown = '00000000-0000-4000-8000-000000000000';
  const all = [
    ...['version REQUIRED', 'enabled REQUIRED', 'name.uk REQUIRED', 'name.en REQUIRED'],
    ...['examples.uk REQUIRED', 'examples.en REQUIRED', 'departmentId REQUIRED'],
  ];
  await expectRefused(h, () => pl.put(unknown, {}), [400, 'VALIDATION_FAILED', ...all]);
  const { id, ...repair } = await pl.see('REPAIR works');
  for (const version of [0, 1.5, '1', null, 2 ** 31]) {
    const body = { ...repair, version };
    await expectRefused(h, () => pl.put(id, body), [400, 'VALIDATION_FAILED', 'version INVALID']);
  }
  for (const version of ['', 'x', '0', '1.5', '-1', '99999999999', '1&version=2']) {
    const refusal = [400, 'VALIDATION_FAILED', 'version INVALID'];
    await expectRefused(h, () => pl.delete(id, version), refusal);
  }
  await expectRefused(h, () => pl.call('DELETE', `/categories/${unknown}`), [
    ...[400, 'VALIDATION_FAILED', 'version REQUIRED'],
  ]);
  await expectRefused(h, () => pl.delete('abc', 1), [400, 'VALIDATION_FAILED']);
});
