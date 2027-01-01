import type {
  AdminCategory,
  AdminCategoryRouting,
  AdminDepartment,
  AdminRejectionReason,
  AdminUnit,
  CitySettings,
} from '@msrp/contracts';
import { mark } from './new-city.ts';
import { listAll } from './people.ts';
import { inCatalog } from './staff-work.ts';
import { expect } from './test.ts';
import type { Method, Visitor } from './visitor.ts';

export const names = (what: string) => {
  const own = mark();
  return { uk: `${what} ${own}`, en: `${what} ${own}` };
};

const PAGES = ['categories', 'departments', 'routing-rules', 'units', 'settings'] as const;
export const READS = [...PAGES, 'rejection-reasons'];
export const inCity = (id: string, page: string) => `/admin/cities/${id}/${page}`;
export const listAdminUnits = (admin: Visitor, id: string) =>
  listAll<AdminUnit>(admin, inCity(id, 'units'));
export interface Pages {
  readonly settings: CitySettings;
  readonly categories: readonly AdminCategory[];
  readonly departments: readonly AdminDepartment[];
  readonly routes: readonly AdminCategoryRouting[];
  readonly units: readonly AdminUnit[];
  readonly reasons: readonly AdminRejectionReason[];
}

export const logOf = (id: string) =>
  inCatalog(async (catalog) => {
    const { rows } = await catalog.query<{ entity_type: string; action: string; actor_id: string }>(
      `SELECT entity_type, action, actor_id FROM catalog_audit_log WHERE city_id = $1
       ORDER BY created_at, id`,
      [id],
    );
    return rows;
  });
export const categoryAt = (it: { readonly id: string }) => `/admin/categories/${it.id}`;
export const departmentAt = (it: { readonly id: string }) => `/admin/departments/${it.id}`;
export const reasonAt = (it: { readonly id: string }) => `/admin/rejection-reasons/${it.id}`;
export const thresholdAt = (it: { readonly id: string }) =>
  `/admin/units/${it.id}/overdue-threshold`;
/** As the panel sends it: the ID is in the address. */
export const withoutId = <T extends { readonly id: string }>(it: T) =>
  Object.fromEntries(Object.entries(it).filter(([key]) => key !== 'id')) as Omit<T, 'id'>;
export const routeAt = (categoryId: string, districtId: string) =>
  `/admin/categories/${categoryId}/routing-rules/${districtId}`;
export const ruleOf = ({ routes }: Pages, categoryId: string, districtId: string) =>
  routes
    .find(({ id }) => id === categoryId)!
    .rules.find(({ district }) => district.id === districtId)!;
export const unitIn = ({ units }: Pages, departmentId: string, districtId: string) =>
  units.find((it) => it.departmentId === departmentId && it.districtId === districtId)!;
export interface Write {
  readonly method: Method;
  readonly path: string;
  readonly body?: object;
}
/** One change of each of the six pages, as the panel would send it now. */
export function writesOf(id: string, pages: Pages): Write[] {
  const [category, department] = [pages.categories[0]!, pages.departments[0]!];
  const [reason, unit] = [pages.reasons[0]!, pages.units[0]!];
  const rule = pages.routes[0]!.rules[0]!;
  const { settings } = pages;
  const change = { version: 1, name: names('Назва') };
  return [
    {
      ...{ method: 'PUT', path: categoryAt(category) },
      body: { ...withoutId(category), name: names('Категорія') },
    },
    { method: 'PUT', path: departmentAt(department), body: change },
    {
      ...{ method: 'PUT', path: routeAt(pages.routes[0]!.id, rule.district.id) },
      body: { seenUnitId: rule.unit?.id ?? null, unitId: null },
    },
    {
      ...{ method: 'PUT', path: inCity(id, 'settings') },
      body: { seen: settings, wanted: { ...settings, complaintsPerDay: 9 } },
    },
    { method: 'PUT', path: reasonAt(reason), body: { ...change, enabled: true } },
    {
      ...{ method: 'PUT', path: thresholdAt(unit) },
      body: { seenPercent: unit.overdueThresholdPercent, percent: 31 },
    },
    { method: 'POST', path: inCity(id, 'categories'), body: {} },
    { method: 'POST', path: inCity(id, 'departments'), body: { name: names('Служба') } },
    { method: 'POST', path: inCity(id, 'rejection-reasons'), body: { name: names('Причина') } },
  ];
}
/** The six pages of the panel, as this admin reads and changes them. */
export function cityPages(admin: Visitor) {
  /** What the six pages of the panel show. */
  async function pagesOf(id: string): Promise<Pages> {
    const settings = await admin.json<CitySettings>(admin.get(inCity(id, 'settings'), 200));
    const [categories, departments, routes, units, reasons] = await Promise.all([
      listAll<AdminCategory>(admin, inCity(id, 'categories')),
      listAll<AdminDepartment>(admin, inCity(id, 'departments')),
      listAll<AdminCategoryRouting>(admin, inCity(id, 'routing-rules')),
      listAdminUnits(admin, id),
      listAll<AdminRejectionReason>(admin, inCity(id, 'rejection-reasons')),
    ]);
    return { settings, categories, departments, routes, units, reasons };
  }
  /** With exactly one new row of the log, of this kind. */
  async function logged<T>(id: string, kind: string, work: () => Promise<T>): Promise<T> {
    const before = await logOf(id);
    const result = await work();
    const added = (await logOf(id)).slice(before.length);
    expect(added.map(({ entity_type, action }) => `${entity_type} ${action}`)).toEqual([kind]);
    return result;
  }
  const put = async <T>(path: string, body: object) =>
    admin.json<T>(admin.call('PUT', path, body, 200));
  const create = async <T>(path: string, body: object) =>
    admin.json<T>(admin.post(path, body, 201));

  const setRoute = async (
    pages: Pages,
    categoryId: string,
    districtId: string,
    unitId: string | null,
  ) =>
    put(routeAt(categoryId, districtId), {
      seenUnitId: ruleOf(pages, categoryId, districtId).unit?.id ?? null,
      unitId,
    });
  /** A category that was disabled a moment ago is kept for 10 s. */
  async function removeCategory(category: AdminCategory): Promise<void> {
    const { version } = await put<AdminCategory>(categoryAt(category), {
      ...withoutId(category),
      enabled: false,
    });
    const path = `${categoryAt(category)}?version=${version}`;
    await expect
      .poll(async () => (await admin.call('DELETE', path)).status(), { timeout: 20_000 })
      .toBe(204);
  }

  return { pagesOf, logged, put, create, setRoute, removeCategory };
}
