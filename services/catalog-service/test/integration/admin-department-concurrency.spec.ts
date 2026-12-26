import { afterEach, beforeEach, expect, test } from 'vitest';
import {
  Admin,
  closeGate,
  expectRefused,
  GREEN,
  refusalOf,
  text,
  waitingOr,
  type AdminReply,
} from './admin-support.ts';
import { Harness, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const STALE = [409, 'VERSION_CONFLICT'];
const GONE = [404, 'NOT_FOUND'];
const NAMES = [409, 'CONFLICT', 'name.uk REUSED', 'name.en REUSED'];

test('stage1-admin-departments AC-10 D-15: a stale version saves nothing, also with equal content', async () => {
  const { id } = await pl.addedDepartment();
  const name = text('Служба парків', 'Parks service');
  expect((await pl.putDepartment(id, { name, version: 1 })).status).toBe(200);
  await expectRefused(h, () => pl.putDepartment(id, { name: GREEN, version: 1 }), STALE);
  await expectRefused(h, () => pl.putDepartment(id, { name, version: 1 }), STALE);
  await expectRefused(h, () => pl.deleteDepartment(id, 1), STALE);
  await expectRefused(h, () => pl.deleteDepartment(id, 3), STALE);
  expect((await pl.deleteDepartment(id, 2)).status).toBe(204);
  await expectRefused(h, () => pl.putDepartment(id, { name: GREEN, version: 2 }), GONE);
});

/** The first has written everything when the second arrives, and is saved before it goes on. */
async function together(first: () => Promise<AdminReply>, second: () => Promise<AdminReply>) {
  const open = await closeGate(h, 'catalog_audit_log');
  const one = first();
  await waitingOr(h, 1, open);
  const two = second();
  await waitingOr(h, 2, open);
  await open();
  return [refusalOf(await one), refusalOf(await two)];
}

test('stage1-admin-departments AC-10 spec 4.2: of two equal additions, renames or deletions one succeeds', async () => {
  const add = () => pl.postDepartment({ name: GREEN });
  expect(await together(add, add)).toEqual([[201, undefined], NAMES]);
  const { id } = await pl.seeDepartment('Green spaces service');
  const [road, repair] = [
    await pl.seeDepartment('Road service'),
    await pl.seeDepartment('Repair service'),
  ];
  const name = text('Служба парків', 'Parks service');
  const renames = [road, repair].map(
    (it) => () => pl.putDepartment(it.id, { name, version: it.version }),
  );
  expect(await together(renames[0] ?? add, renames[1] ?? add)).toEqual([[200, undefined], NAMES]);
  const remove = () => pl.deleteDepartment(id, 1);
  expect(await together(remove, remove)).toEqual([[204, undefined], GONE]);
});

const chooses = {
  'a new category': async (departmentId: string) => {
    const examples = text('Приклад', 'Example');
    const body = { name: text('Дерева', 'Trees'), examples, departmentId };
    return Promise.resolve(() => pl.post(body));
  },
  'a change of a category': async (departmentId: string) => {
    const { id, ...content } = await pl.see('Road surfacing');
    return () => pl.put(id, { ...content, departmentId });
  },
};
test.each(Object.entries(chooses))(
  'stage1-admin-departments AC-10 D-15: %s and a deletion of its department: exactly one succeeds',
  async (_, prepare) => {
    const green = await pl.addedDepartment();
    const other = await pl.addedDepartment(text('Служба парків', 'Parks service'));
    const first = await prepare(green.id);
    const [saved, refused] = await together(first, () => pl.deleteDepartment(green.id, 1));
    expect(saved?.[1]).toBeUndefined();
    expect(refused).toEqual([409, 'CONFLICT', 'categories INVALID']);

    const second = await prepare(other.id);
    expect(await together(() => pl.deleteDepartment(other.id, 1), second)).toEqual([
      [204, undefined],
      [400, 'VALIDATION_FAILED', 'departmentId INVALID'],
    ]);
    const lost = `SELECT 1 FROM category k JOIN department p ON p.id = k.department_id
      WHERE p.deleted_at IS NOT NULL`;
    expect(await h.rows(lost)).toEqual([]);
  },
);
