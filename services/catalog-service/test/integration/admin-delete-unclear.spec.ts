import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { Admin, ago, expectRefused, logged, refusalOf, routesOf, text } from './admin-support.ts';
import { says } from './complaint-stand-in.ts';
import { Harness } from './harness.ts';

let h: Harness;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  const service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

let number = 0;
beforeEach(() => {
  number += 1;
  h.complaints.fault = null;
  h.complaints.beforeAnswer = () => Promise.resolve();
});
const old = () => pl.disabled(text(`Стара ${number}`, `Old ${number}`), ago(10_500));

const UNAVAILABLE = [503, 'SERVICE_UNAVAILABLE'];
const unclear: [string, () => void][] = [
  ['404', () => (h.complaints.fault = says(404, '{}'))],
  ['401', () => (h.complaints.fault = says(401, '{}'))],
  ['500', () => (h.complaints.fault = says(500, '{"hasComplaints":false}'))],
  ['no JSON', () => (h.complaints.fault = says(200, '<html>'))],
  ['null', () => (h.complaints.fault = says(200, 'null'))],
  ['an empty object', () => (h.complaints.fault = says(200, '{}'))],
  ['a text', () => (h.complaints.fault = says(200, '{"hasComplaints":"false"}'))],
  ['a redirect', () => (h.complaints.fault = (res) => res.writeHead(302, { location: '/' }).end())],
  ['nothing in time', () => (h.complaints.fault = () => undefined)],
];
test.each(unclear)('AC-09 ADM-07 D-16: with %s nothing is deleted', async (_, arrange) => {
  const known = await old();
  arrange();
  const startedAt = performance.now();
  const [, lines] = await logged(() => expectRefused(h, () => pl.delete(known.id, 2), UNAVAILABLE));
  expect(performance.now() - startedAt).toBeLessThan(2_500);
  expect(lines).toMatchObject([{ level: 'error', categoryId: known.id }]);
  expect(lines[0]?.correlationId).toEqual(expect.any(String));
  h.complaints.fault = null;
  expect((await pl.delete(known.id, 2)).status).toBe(204);
});

test('AC-09 D-16: while complaint-service is stopped only deletion waits', async () => {
  const known = await old();
  await h.complaints.stop();
  await logged(() => expectRefused(h, () => pl.delete(known.id, 2), UNAVAILABLE));
  const other = await pl.added(text('Інша', 'Other'));
  expect(await pl.changed(other, { enabled: false })).toMatchObject({ enabled: false });
  await h.complaints.start();
  expect((await pl.delete(known.id, 2)).status).toBe(204);
});

/** Holds the answer of complaint-service, which says that there are no complaints. */
function held() {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  const asked = h.complaints.asked.length;
  h.complaints.beforeAnswer = () => released;
  const isAsked = () =>
    vi.waitUntil(() => h.complaints.asked.length > asked, { timeout: 1_000, interval: 5 });
  return { isAsked, release };
}

test.each([
  ['enabled', [true]],
  ['enabled and disabled again', [true, false]],
])('AC-09 ADM-07 (d): one that is %s meanwhile stays', async (_, states) => {
  const known = await old();
  const routes = await routesOf(h, known.id);
  const { isAsked, release } = held();
  const deletion = pl.delete(known.id, 2);
  await isAsked();
  let now = known;
  for (const enabled of states) now = await pl.changed(now, { enabled });
  release();
  expect(refusalOf(await deletion)).toEqual([409, 'VERSION_CONFLICT']);
  expect(await pl.see(known.name.en)).toEqual(now);
  expect(await routesOf(h, known.id)).toEqual(routes);
});

test('AC-09 spec 5.4: of two deletions at once one succeeds', async () => {
  const known = await old();
  const asked = h.complaints.asked.length;
  const { release } = held();
  const both = [pl.delete(known.id, 2), pl.delete(known.id, 2)];
  await vi.waitUntil(() => h.complaints.asked.length === asked + 2, { timeout: 1_000 });
  release();
  expect((await Promise.all(both)).map(({ status }) => status).sort()).toEqual([204, 404]);
  const records = await h.rows(
    `SELECT 1 FROM catalog_audit_log WHERE entity_id = $1 AND action = 'deleted'`,
    [known.id],
  );
  expect(records).toHaveLength(1);
});
