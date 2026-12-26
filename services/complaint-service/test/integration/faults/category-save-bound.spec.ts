import { randomUUID } from 'node:crypto';
import type { CategoryUse } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import {
  CATEGORY_TOKEN,
  content,
  DISTRICT,
  Harness,
  K,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../harness.ts';

/**
 * catalog-service deletes a category 10 seconds after it was disabled, once complaint-service says
 * that it has no complaints. That is safe only while nothing is saved into a category later than
 * the answer budget after the check (spec 5.4). `scripts/deletion-timing.spec.mjs` compares the
 * constants of the two services.
 */
let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  // Every write of a complaint and of its log waits as long as the test says, one after another.
  await h.rows(`CREATE TABLE delay (complaint real NOT NULL, log real NOT NULL)`);
  await h.rows('INSERT INTO delay VALUES (0, 0)');
  await h.rows(`
    CREATE FUNCTION slow() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      PERFORM pg_sleep(CASE TG_TABLE_NAME WHEN 'complaint' THEN d.complaint ELSE d.log END)
        FROM delay d;
      RETURN NEW; END $$;
    CREATE TRIGGER slow_complaint BEFORE INSERT OR UPDATE ON complaint
      FOR EACH ROW EXECUTE FUNCTION slow();
    CREATE TRIGGER slow_log BEFORE INSERT ON complaint_log
      FOR EACH ROW EXECUTE FUNCTION slow()`);
});
afterAll(() => h.end());

let category: string;
beforeEach(() => {
  category = randomUUID();
  const known = h.catalog.categories.get(K);
  if (known) h.catalog.categories.set(category, known);
  h.catalog.route(category, DISTRICT, UNIT);
});
const delay = (complaint: number, log: number) =>
  h.rows('UPDATE delay SET complaint = $1, log = $2', [complaint, log]);
afterEach(() => delay(0, 0));

const hasComplaints = async () => {
  const headers = { [SERVICE_TOKEN_HEADER]: CATEGORY_TOKEN };
  const path = `/internal/categories/${category}/complaints`;
  return (await service.call<CategoryUse>('GET', path, headers)).body.hasComplaints;
};
/** The admin disables it as soon as the request has read that it is enabled. */
async function disableAfterCheck(known: number) {
  const checks = () => h.catalog.calls.filter((path) => path.endsWith('/submission-rules')).length;
  await vi.waitUntil(() => checks() > known, { timeout: 3_000, interval: 5 });
  h.catalog.change(category, { enabled: false });
}

const requests: [
  string,
  (prepared: { id: string; photo: string }) => Promise<{ status: number }>,
][] = [
  [
    'a submission',
    ({ photo }) => service.submit(author, content([photo], { categoryId: category })),
  ],
  [
    'a transfer',
    ({ id }) =>
      h.act(service, worker, id, 'transfer', {
        ...{ categoryId: category, districtId: DISTRICT, comment: 'Roads' },
      }),
  ],
];
let author = resident();
const worker = staff();
async function prepare() {
  author = resident();
  const id = await h.complaint(service, resident(), { categoryId: K });
  return { id, photo: await h.photo(author) };
}

test.each(requests)('AC-09 ADM-07 D-02: %s held for 3 s is saved and counted', async (_, send) => {
  const prepared = await prepare();
  await delay(3, 0);
  const known = h.catalog.calls.filter((path) => path.endsWith('/submission-rules')).length;
  const startedAt = performance.now();
  const [{ status }] = await Promise.all([send(prepared), disableAfterCheck(known)]);
  expect(status).toBeLessThan(300);
  expect(performance.now() - startedAt).toBeGreaterThan(2_900);
  expect(await hasComplaints()).toBe(true);
});

test.each(requests)('AC-09 ADM-07 D-02: %s held too long is never saved', async (_, send) => {
  const prepared = await prepare();
  // Each is shorter than the 5 s that one statement may take, so only the limit of the whole
  // transaction can stop them.
  await delay(2.7, 2.7);
  const known = h.catalog.calls.filter((path) => path.endsWith('/submission-rules')).length;
  const startedAt = performance.now();
  const [{ status }] = await Promise.all([send(prepared), disableAfterCheck(known)]);
  expect(status).toBeGreaterThanOrEqual(500);
  expect(performance.now() - startedAt).toBeLessThan(5_000);
  await vi.waitUntil(
    async () =>
      (
        await h.rows(`SELECT 1 FROM pg_stat_activity
          WHERE datname = current_database() AND state <> 'idle' AND pid <> pg_backend_pid()`)
      ).length === 0,
    { timeout: 6_000, interval: 50 },
  );
  expect(await hasComplaints()).toBe(false);
});
