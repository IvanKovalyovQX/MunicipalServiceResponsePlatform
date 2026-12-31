import type { AnalyticsAlert, AnalyticsPart } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { alertsInOrder } from './alert-order.ts';

const part = (id: string, uk: string, en: string, isActive = true): AnalyticsPart => ({
  ...{ id, name: { uk, en }, isActive, overdueNow: { active: 0, overdue: 0 } },
  current: {
    ...{ submitted: 0, closed: 0, rejected: 0, onTime: 0, reopened: 0, resolutionSeconds: 0 },
  },
});
const districts = [
  ...[part('d1', 'Північний', 'North'), part('d2', 'Південний', 'South')],
  ...[part('d0', 'Північний', 'North', false), part('d3', 'Північний', 'North')],
];
const departments = [
  ...[part('p1', 'Освітлення', 'Lighting'), part('p2', 'Дороги', 'Roads')],
  ...[part('p0', 'Дороги', 'Roads', false), part('p3', 'Дороги', 'Roads')],
];
const alert = (name: string, overdue = 1): AnalyticsAlert => {
  const [departmentId = '', districtId = ''] = name.split(' ');
  return { departmentId, districtId, overdue, active: 10, thresholdPercent: 5 };
};
const orderOf = (alerts: AnalyticsAlert[], locale: 'uk' | 'en') =>
  alertsInOrder({ districts, departments, alerts }, locale).map(
    ({ department, district }) => `${department.id} ${district.id}`,
  );

test('stage2-overdue-alert AC-08 (order only) D-05: more overdue first, then department and district', () => {
  // Not the larger share: the active complaints do not count here.
  const few = { ...alert('p1 d1', 2), active: 2 };
  expect(orderOf([few, alert('p3 d2', 3)], 'en')).toEqual(['p3 d2', 'p1 d1']);

  const equal = ['p0 d1', 'p3 d1', 'p2 d0', 'p2 d3', 'p1 d2', 'p2 d2', 'p2 d1'].map((it) =>
    alert(it),
  );
  expect(orderOf(equal, 'en')).toEqual([
    ...['p1 d2', 'p2 d1', 'p2 d3', 'p2 d0', 'p2 d2', 'p3 d1', 'p0 d1'],
  ]);
  expect(orderOf(equal, 'uk')).toEqual([
    ...['p2 d2', 'p2 d1', 'p2 d3', 'p2 d0', 'p3 d1', 'p0 d1', 'p1 d2'],
  ]);
  expect(orderOf(equal.toReversed(), 'uk')).toEqual(orderOf(equal, 'uk'));
});
