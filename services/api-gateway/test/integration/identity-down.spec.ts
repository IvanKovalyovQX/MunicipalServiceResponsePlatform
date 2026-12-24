import { expect, test } from 'vitest';
import { closedAddress, RESIDENT, serve, startGateway } from './harness.ts';

test('AC-NFR-10 AUTH-01 MAP-01: maps work and sign-in reports a temporary error', async () => {
  const gateway = await startGateway(await closedAddress());
  // A visitor with a session must not lose the public map either.
  expect(await gateway.mapStatuses()).toEqual([200, 200]);
  expect((await gateway.get('/api/v1/cities', { cookie: RESIDENT })).status).toBe(200);

  for (const response of [
    await gateway.signIn(),
    await gateway.get('/api/v1/me', { cookie: RESIDENT }),
  ]) {
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    expect(response.headers.getSetCookie()).toEqual([]);
  }
});

test('AC-NFR-10: an identity-service that never answers does not hold up the map', async () => {
  const gateway = await startGateway(await serve(() => undefined));
  const signIn = gateway.signIn();
  const startedAt = performance.now();
  expect(await gateway.mapStatuses()).toEqual([200, 200]);
  expect(performance.now() - startedAt).toBeLessThan(2_000);
  expect((await signIn).status).toBe(502);
}, 15_000);
