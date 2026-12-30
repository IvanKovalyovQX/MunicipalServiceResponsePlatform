import type { AnalyticsSummary } from '@msrp/contracts';
import type { Upstream, UpstreamResponse } from '../../src/upstream.ts';

const figures = {
  ...{ submitted: 3, closed: 3, rejected: 1, onTime: 1, reopened: 0, resolutionSeconds: 6652829 },
};
const summary: AnalyticsSummary = {
  ...{ cityId: '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01', timezone: 'Europe/Kyiv' },
  ...{ today: '2026-03-30', firstDay: '2024-02-29' },
  period: { id: '2026-01', from: '2026-01-01', to: '2026-01-31', isUnfinished: false },
  previousPeriod: { id: '2025-12', from: '2025-12-01', to: '2025-12-31' },
  ...{ current: figures, previous: figures, overdueNow: { active: 10, overdue: 3 } },
  ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
};
const preparing: AnalyticsSummary = {
  ...summary,
  ...{ firstDay: null, current: null, previous: null, overdueNow: null, history: 'PREPARING' },
  ...{ upToDateAt: null, isLate: true },
};
const ok = (body: AnalyticsSummary): UpstreamResponse => ({
  ...{ status: 200, contentType: 'application/json', body: JSON.stringify(body) },
});
const ANSWERS: Record<string, UpstreamResponse> = {
  'statistics of the city exist': ok(summary),
  'statistics are being prepared': ok(preparing),
  'the period has not begun': {
    ...{ status: 400, contentType: 'application/problem+json' },
    body: JSON.stringify({
      ...{ type: 'about:blank', title: 'Invalid request', status: 400, code: 'VALIDATION_FAILED' },
    }),
  },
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
