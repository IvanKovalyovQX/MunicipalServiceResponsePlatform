import type { AdminCategoryRouting, AdminRoutingRule, StaffAccount } from '@msrp/contracts';

/** The example answers of stage3-new-city-counts: C1, C2 and C3 in H1, H2 and the hidden H3. */
const names = (uk: string, en: string) => ({ uk, en });
const DISTRICTS = {
  H1: { id: 'H1', name: names('Західний район', 'West District'), active: true },
  H2: { id: 'H2', name: names('Східний район', 'East District'), active: true },
  H3: { id: 'H3', name: names('Північний район', 'North District'), active: false },
};
const department = names('Дорожня служба', 'Road Service');

export const ruleTo = (
  district: keyof typeof DISTRICTS,
  unit: string | null,
  active = true,
): AdminRoutingRule => ({
  district: DISTRICTS[district],
  unit: unit
    ? {
        ...{ id: unit, active, departmentId: 'works', departmentName: department },
        ...{ districtId: district, districtName: DISTRICTS[district].name },
      }
    : null,
});
export const categoryWith = (
  id: string,
  enabled: boolean,
  rules: AdminRoutingRule[],
): AdminCategoryRouting => ({
  ...{ id, enabled, rules, departmentId: 'works' },
  name: names(`Категорія ${id.slice(1)}`, `Category ${id.slice(1)}`),
});
export const exampleRouting = [
  categoryWith('C1', true, [ruleTo('H1', 'U1'), ruleTo('H2', 'U2'), ruleTo('H3', 'U5')]),
  categoryWith('C2', true, [ruleTo('H1', 'U1'), ruleTo('H2', 'U4', false), ruleTo('H3', null)]),
  categoryWith('C3', false, [ruleTo('H1', 'U3'), ruleTo('H2', null)]),
];

export const accountOf = (
  id: string,
  unitIds: readonly string[],
  over: Partial<StaffAccount> = {},
): StaffAccount => ({
  ...{ id, name: `Person ${id}`, email: `${id}@example.test`, role: 'EXECUTOR', status: 'ACTIVE' },
  city: null,
  units: unitIds.map((unit) => ({
    ...{ id: unit, departmentName: department, districtName: DISTRICTS.H1.name },
    state: 'ACTIVE',
  })),
  ...{ twoFactorEnabled: true, createdAt: '2027-01-01T08:00:00.000Z' },
  ...over,
});
export const exampleStaff = [
  accountOf('first', ['U1']),
  accountOf('blocked', ['U2'], { status: 'BLOCKED' }),
  accountOf('controller', [], { role: 'CONTROLLER' }),
  accountOf('portal', [], { role: 'PORTAL_ADMIN' }),
];
