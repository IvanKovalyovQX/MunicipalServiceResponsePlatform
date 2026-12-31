import { randomUUID } from 'node:crypto';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ControllerClient, UnitClient } from './threshold-clients.ts';

/**
 * Only a 410 for one person means "do not send". Every other answer must be asked again: an alert
 * that is taken for finished is lost without a trace.
 */
const PREFIX = 'stage2-threshold-email';
const [cityId, unitId, staffId] = [randomUUID(), randomUUID(), randomUUID()];
const notice = {
  ...{ eventId: randomUUID(), correlationId: randomUUID(), cityId, unitId },
  ...{ active: 4, overdue: 1, thresholdPercent: 20, attempts: 0 },
  createdAt: new Date('2027-01-01T10:00:00Z'),
};
const delivery = { ...notice, id: randomUUID(), staffId };
const api = { baseUrl: 'http://service.test', token: 'own-token' };
const controllers = new ControllerClient(api);
const units = new UnitClient(api);

const http = vi.fn<typeof fetch>();
const answers = (status: number, body: unknown = {}) =>
  http.mockImplementation(() => Promise.resolve(Response.json(body, { status })));
beforeEach(() => {
  http.mockReset();
  vi.stubGlobal('fetch', http);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const READS = [
  { read: 'list', service: 'IDENTITY', ask: () => controllers.recipients(notice) },
  { read: 'contact', service: 'IDENTITY', ask: () => controllers.contact(delivery) },
  { read: 'units', service: 'CATALOG', ask: () => units.name(notice) },
];

test.each(READS.flatMap((it) => [400, 401, 404, 500, 503].map((status) => ({ ...it, status }))))(
  `${PREFIX} AC-04 AC-06 NOT-07: $status to the $read is a failed attempt`,
  async ({ service, ask, status }) => {
    answers(status);
    await expect(ask()).rejects.toMatchObject({ code: `${service}_${status}` });
    expect(http).toHaveBeenCalledOnce();
  },
);

test.each(READS)(
  `${PREFIX} AC-04 AC-06 NOT-07: no answer to the $read is a failed attempt`,
  async ({ service, ask }) => {
    http.mockRejectedValue(new TypeError('fetch failed'));
    await expect(ask()).rejects.toMatchObject({ code: `${service}_UNAVAILABLE` });
  },
);

test(`${PREFIX} AC-04 D-01: only 410 to the contact means that nothing is sent`, async () => {
  answers(200, { email: 'c1@example.test', locale: 'en' });
  expect(await controllers.contact(delivery)).toEqual({ email: 'c1@example.test', locale: 'en' });
  answers(410);
  expect(await controllers.contact(delivery)).toBeNull();
  const [url, options] = http.mock.calls.at(-1) ?? [];
  expect(url).toEqual(
    new URL(`http://service.test/internal/cities/${cityId}/controllers/${staffId}/contact`),
  );
  expect(new Headers(options?.headers).get(SERVICE_TOKEN_HEADER)).toBe('own-token');
  expect(options?.redirect).toBe('error');
});

test.each([
  { read: 'list', ask: () => controllers.recipients(notice) },
  { read: 'units', ask: () => units.name(notice) },
])(`${PREFIX} AC-04 AC-06 D-05: 410 to the $read is a wrong answer, not "nobody"`, async (it) => {
  answers(410);
  await expect(it.ask()).rejects.toThrow();
});

test(`${PREFIX} AC-06 (a) D-05: only an empty list means that a city has no controller`, async () => {
  answers(200, { staffIds: [] });
  expect(await controllers.recipients(notice)).toEqual([]);
  answers(200, {});
  await expect(controllers.recipients(notice)).rejects.toThrow();
});
