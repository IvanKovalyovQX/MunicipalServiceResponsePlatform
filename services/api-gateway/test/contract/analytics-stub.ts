import type { AnalyticsSummary } from '@msrp/contracts';
import type { Upstream, UpstreamResponse } from '../../src/upstream.ts';

const figures = {
  ...{ submitted: 3, closed: 3, rejected: 1, onTime: 1, reopened: 0, resolutionSeconds: 6652829 },
};
const DISTRICT = 'd0000000-0000-4000-8000-000000000001';
const summary: AnalyticsSummary = {
  ...{ cityId: '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01', timezone: 'Europe/Kyiv' },
  ...{ today: '2026-03-30', firstDay: '2024-02-29' },
  period: { id: '2026-01', from: '2026-01-01', to: '2026-01-31', isUnfinished: false },
  previousPeriod: { id: '2025-12', from: '2025-12-01', to: '2025-12-31' },
  ...{ current: figures, previous: figures, overdueNow: { active: 10, overdue: 3 } },
  breakdown: {
    districts: [
      {
        ...{ id: DISTRICT, name: { uk: 'Північний', en: 'North' }, isActive: true },
        ...{ current: figures, overdueNow: { active: 4, overdue: 2 } },
      },
    ],
    departments: [
      {
        ...{ id: 'none', name: null, isActive: null },
        ...{ current: figures, overdueNow: { active: 1, overdue: 1 } },
      },
    ],
    alerts: [],
  },
  ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
};
const DEPARTMENT = 'e0000000-0000-4000-8000-000000000001';
const above: AnalyticsSummary = {
  ...summary,
  breakdown: {
    districts: summary.breakdown?.districts ?? [],
    departments: [
      {
        ...{ id: DEPARTMENT, name: { uk: 'Дороги', en: 'Roads' }, isActive: true },
        ...{ current: figures, overdueNow: { active: 4, overdue: 1 } },
      },
    ],
    alerts: [
      {
        ...{ districtId: DISTRICT, departmentId: DEPARTMENT },
        ...{ active: 4, overdue: 1, thresholdPercent: 24 },
      },
    ],
  },
};
const preparing: AnalyticsSummary = {
  ...summary,
  ...{ firstDay: null, current: null, previous: null, overdueNow: null, history: 'PREPARING' },
  breakdown: null,
  ...{ upToDateAt: null, isLate: true },
};
const ok = (body: AnalyticsSummary): UpstreamResponse => ({
  ...{ status: 200, contentType: 'application/json', body: JSON.stringify(body) },
});
const refused = (field: string): UpstreamResponse => ({
  ...{ status: 400, contentType: 'application/problem+json' },
  body: JSON.stringify({
    ...{ type: 'about:blank', title: 'Invalid request', status: 400, code: 'VALIDATION_FAILED' },
    errors: [{ field, reason: 'INVALID' }],
  }),
});
const ANSWERS: Record<string, UpstreamResponse> = {
  'statistics of the city exist': ok(summary),
  'a unit of the city is above its threshold': ok(above),
  'statistics are being prepared': ok(preparing),
  'the period has not begun': refused('period'),
  'the district is of another city': refused('districtId'),
};
export const ANALYTICS_STATES = Object.keys(ANSWERS);

/** What analytics-service answers. Its own contract proves that it really does. */
export function createAnalyticsStub() {
  let answer = ok(summary);
  const send = () => Promise.resolve(answer);
  const upstream: Upstream = { send, get: send };
  const setState = (name: string) => () => {
    answer = ANSWERS[name] ?? answer;
    return Promise.resolve();
  };
  return { options: { upstream, serviceToken: 'contract' }, setState };
}
