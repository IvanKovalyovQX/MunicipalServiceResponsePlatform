import { expect, test } from 'vitest';
import { answer, RESIDENT, startGateway } from './harness.ts';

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
