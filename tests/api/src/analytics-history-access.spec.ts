import { PORTS, stackEnv } from '../stack/env.ts';
import { submitted } from './fixtures/complaints.ts';
import { signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

const TOKEN = 'x-msrp-service-token';
const PATH = '/internal/events/complaints';

test('stage2-facts AC-07 ROLE-02: only analytics-service reads the history of complaints', async ({
  root,
}) => {
  const env = stackEnv();
  const { visitor } = await signedInResident();
  await submitted(visitor);
  const ask = (address: string, token?: string) =>
    fetch(`${address}?limit=500`, { headers: token ? { [TOKEN]: token } : {} });
  const direct = `http://localhost:${PORTS.complaint}${PATH}`;
  const own = env.COMPLAINT_ANALYTICS_TOKEN;

  const answer = await ask(direct, own);
  expect(answer.status).toBe(200);
  expect(answer.headers.get('cache-control')).toBe('no-store');
  const { events } = (await answer.json()) as { events: { type: string }[] };
  expect(events.length).toBeGreaterThan(0);
  expect(events.filter(({ type }) => !type.startsWith('complaint.'))).toEqual([]);

  for (const token of [
    ...[undefined, 'guess', env.COMPLAINT_GATEWAY_TOKEN, env.COMPLAINT_NOTIFICATION_TOKEN],
    ...[env.COMPLAINT_CATALOG_TOKEN, env.CATALOG_COMPLAINT_TOKEN, env.MEDIA_COMPLAINT_TOKEN],
  ]) {
    expect((await ask(direct, token)).status).toBe(401);
  }
  const gateway = `http://localhost:${PORTS.gateway}`;
  for (const outside of [`${gateway}${PATH}`, `${gateway}/api/v1${PATH}`]) {
    for (const token of [undefined, own]) expect((await ask(outside, token)).status).toBe(404);
    // Nor for people who are signed in.
    for (const person of [visitor, root]) {
      expect((await person.api.fetch(outside)).status()).toBe(404);
    }
  }
});
