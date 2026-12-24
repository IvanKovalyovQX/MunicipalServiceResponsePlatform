import { expect, test } from 'vitest';
import { answer, CITY, closedAddress, RESIDENT, serve, startGateway } from './harness.ts';

test('AC-NFR-11 AUTH-01 MAP-01: without Redis the map and a signed-in resident still work', async () => {
  // What identity-service answers then is proved in its own `outages.spec.ts`.
  const identity = await answer((path) => {
    if (path === '/internal/sessions/introspect') return { status: 200, body: { assertion: 'a' } };
    if (path === '/api/v1/me') return { status: 200, body: { emailConfirmed: true } };
    return {
      status: 503,
      type: 'application/problem+json',
      body: { code: 'SERVICE_UNAVAILABLE' },
      headers: { 'retry-after': '5' },
    };
  });
  const gateway = await startGateway(identity);
  expect(await gateway.mapStatuses()).toEqual([200, 200]);
  expect((await gateway.get('/api/v1/me', { cookie: RESIDENT })).status).toBe(200);

  const refused = await gateway.signIn();
  expect(refused.status).toBe(503);
  expect(refused.headers.get('retry-after')).toBe('5');
  expect(await refused.json()).toEqual({ code: 'SERVICE_UNAVAILABLE' });
});

const working = () => answer(() => ({ status: 200, body: { assertion: 'a' } }));
const UNITS = `/api/v1/cities/${CITY}/units`;

test.each([
  ['stopped', closedAddress],
  ['hanging', () => serve(() => undefined)],
])(
  'AC-27 DF-09: while catalog-service is %s, sign-in and the map work',
  async (_state, catalog) => {
    const gateway = await startGateway(await working(), 0, await catalog());
    const units = gateway.get(UNITS);
    const startedAt = performance.now();
    expect(await gateway.mapStatuses()).toEqual([200, 200]);
    expect((await gateway.signIn()).status).toBe(200);
    expect(performance.now() - startedAt).toBeLessThan(2_000);
    const refused = await units;
    expect([refused.status, await refused.json()]).toMatchObject([
      502,
      { code: 'UPSTREAM_UNAVAILABLE' },
    ]);
  },
  15_000,
);

test('AC-13 DF-03: a catalog that is not ready says so itself', async () => {
  const catalog = await answer(() => ({
    status: 503,
    type: 'application/problem+json',
    body: { code: 'SERVICE_UNAVAILABLE' },
  }));
  const gateway = await startGateway(await working(), 0, catalog);
  const refused = await gateway.get(UNITS);
  expect([refused.status, await refused.json()]).toEqual([503, { code: 'SERVICE_UNAVAILABLE' }]);
});
