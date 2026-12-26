import { randomBytes } from 'node:crypto';
import type {
  AdminCategory,
  AdminDepartment,
  CategoryPage,
  ChangeCategory,
  Unit,
} from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { contentOf, photoInCity, send, stateOf, submitted } from './fixtures/complaints.ts';
import { ownPage, reopened, resolved } from './fixtures/moderation.ts';
import { ownCity, unitCount, type OwnCity } from './fixtures/own-city.ts';
import { listAll, rootVisitor, unitsOf } from './fixtures/people.ts';
import {
  authors,
  card,
  done,
  member,
  note,
  send as act,
  stored,
  versionOf,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

let city: OwnCity;
let admin: Visitor;
let units: Unit[];
/** The stack synchronises every second. */
const SOON = { timeout: 20_000 };

test.beforeAll(async () => {
  [city, admin] = await Promise.all([ownCity(), rootVisitor('adminPanel')]);
  await expect.poll(() => unitCount(city.id), SOON).toBe(10);
  units = await unitsOf(city.id);
});
test.afterAll(() => city.close());

const categories = () => `/admin/cities/${city.id}/categories`;
const listed = async (name: string) => {
  const { items } = await admin.json<CategoryPage>(
    admin.get(`/cities/${city.id}/categories?limit=100`, 200),
  );
  return items.find((it) => it.name.en === name);
};
async function add(departmentName: string): Promise<AdminCategory> {
  const departments = await listAll<AdminDepartment>(admin, `/admin/cities/${city.id}/departments`);
  const department = departments.find((it) => it.name.en === departmentName);
  const mark = randomBytes(4).toString('hex');
  const content = {
    name: { uk: `Категорія ${mark}`, en: `Category ${mark}` },
    examples: { uk: 'Приклад', en: 'Example' },
    departmentId: department?.id,
  };
  const answer = await admin.post(categories(), content, 201);
  return expectSchema('AdminCategory', await answer.json());
}
/** With the version of now. */
async function change(id: string, over: Partial<ChangeCategory>): Promise<AdminCategory> {
  const now = (await listAll<AdminCategory>(admin, categories())).find((it) => it.id === id);
  if (!now) throw new Error('No such category');
  const { version, name, examples, departmentId, enabled } = now;
  const body = { version, name, examples, departmentId, enabled, ...over };
  const answer = await admin.call('PUT', `/admin/categories/${id}`, body, 200);
  return expectSchema('AdminCategory', await answer.json());
}
const remove = (id: string, version: number) =>
  admin.call('DELETE', `/admin/categories/${id}?version=${version}`);

/** Everything a complaint needs in this city. */
async function wish(author: Visitor, categoryId: string, index = 0) {
  const mediaIds = [await photoInCity(author, city.id, await photo('png', 80, 60))];
  return { categoryId, mediaIds, objectId: city.places[index]?.objectId ?? '' };
}
const unitOf = (name: string, index = 0) => {
  const districtId = city.places[index]?.districtId;
  const unit = units.find((it) => it.districtId === districtId && it.name.en.startsWith(name));
  if (!unit) throw new Error('No such unit');
  return unit;
};

test('stage1-admin-categories AC-07 ADM-07 API-14: a disabled category takes nothing new, and old complaints go on', async () => {
  test.setTimeout(120_000);
  const [road, repair] = [unitOf('Road'), unitOf('Repair')];
  const [category, other, executor, [r1, r2]] = await Promise.all([
    add('Road service'),
    listed('Repair works'),
    member(admin, 'EXECUTOR', { cityId: city.id, units: [road, repair] }),
    authors(2),
  ]);
  if (!r1 || !r2 || !other) throw new Error('Not prepared');
  const { id: w1 } = await submitted(r1, await wish(r1, category.id));
  const { id: w2 } = await submitted(r1, await wish(r1, category.id));
  const { id: v1 } = await submitted(r1, await wish(r1, other.id));
  await resolved(executor, w2);
  expect((await card(executor, w1)).unit?.id).toBe(road.id);
  // Written while the category could still be chosen.
  const draft = await contentOf(r2, await wish(r2, category.id));

  expect(await change(category.id, { enabled: false })).toMatchObject({ enabled: false });
  expect(await listed(category.name.en)).toMatchObject({ enabled: false });

  const before = await stateOf(r2);
  const refused = await send(r2, draft);
  expect(refused.status()).toBe(422);
  expect(await refused.json()).toMatchObject({ code: 'CATEGORY_DISABLED' });
  expect(await stateOf(r2)).toEqual(before);
  const untouched = await stored(v1);
  const into = {
    ...{ version: await versionOf(v1), categoryId: category.id, districtId: road.districtId },
    comment: note('For the road service'),
  };
  const transfer = await act(executor, v1, 'transfer', into);
  expect(transfer.status()).toBe(422);
  expect(await transfer.json()).toMatchObject({ code: 'CATEGORY_DISABLED' });
  expect(await stored(v1)).toEqual(untouched);

  await done(executor, w1, 'take');
  await reopened(r1, w2);
  for (const id of [w1, w2]) {
    expect((await card(executor, id)).unit?.id).toBe(road.id);
    expect((await ownPage(r1, id)).category.name).toEqual(category.name);
  }

  expect(await change(category.id, { enabled: true })).toMatchObject({ enabled: true });
  const accepted = await send(r2, draft);
  expect(accepted.status()).toBe(201);
  const { id: w3 } = (await accepted.json()) as { id: string };
  expect((await card(executor, w3)).unit?.id).toBe(road.id);
  // The transfer that was refused is possible again.
  await done(executor, v1, 'transfer', into);
});

test('stage1-admin-categories AC-08 AC-09 ADM-07: only a disabled category without complaints is deleted', async () => {
  test.setTimeout(120_000);
  const [[author], empty, used] = await Promise.all([
    authors(1),
    add('Road service'),
    add('Repair service'),
  ]);
  if (!author) throw new Error('No resident');
  await submitted(author, await wish(author, used.id, 1));
  const refusal = async (id: string, version: number) => {
    const answer = await remove(id, version);
    if (answer.status() === 204) return 'deleted';
    const { code, errors = [] } = (await answer.json()) as {
      code: string;
      errors?: { field: string }[];
    };
    return [answer.status(), code, ...errors.map(({ field }) => field)].join(' ');
  };
  expect(await refusal(empty.id, empty.version)).toBe('409 CONFLICT status');
  const [first, second] = [
    await change(empty.id, { enabled: false }),
    await change(used.id, { enabled: false }),
  ];
  expect(await refusal(empty.id, first.version)).toBe('409 CONFLICT disabledAt');
  expect(await refusal(empty.id, empty.version)).toBe('409 VERSION_CONFLICT');

  // Ten seconds after it was disabled.
  await expect.poll(() => refusal(empty.id, first.version), SOON).toBe('deleted');
  await expect.poll(() => refusal(used.id, second.version), SOON).toBe('409 CONFLICT complaints');
  expect(await refusal(empty.id, first.version)).toBe('404 NOT_FOUND');
  expect(await listed(empty.name.en)).toBeUndefined();
  expect(await listed(used.name.en)).toMatchObject({ enabled: false });
});
