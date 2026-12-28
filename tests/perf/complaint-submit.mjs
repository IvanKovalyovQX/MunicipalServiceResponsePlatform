// stage1-complaints AC-NFR-04, CMP-09: 100 submissions with 6 ready files each, 10 at a time, by
// 100 residents. Needs a running system of its own, GATEWAY_URL, WEB_ORIGIN, PORTAL_ORIGIN, OBJECT_ID,
// COMPLAINT_DATABASE_URL and MEDIA_DATABASE_URL (names ending in _api or _test), and 100 signed-in
// residents without files in RESIDENT_COOKIES:
//   pnpm --filter api-tests exec tsx ../perf/complaint-submit.mjs
import { randomUUID } from 'node:crypto';
import { call, connect, env, measure, readyFiles } from './complaint-data.mjs';

const P95_MS = 2_000;
const MOST_MS = 5_000;
const REQUESTS = 100;
const objectId = env('OBJECT_ID');
const cookies = JSON.parse(env('RESIDENT_COOKIES'));
if (cookies.length < REQUESTS) throw new Error(`${REQUESTS} residents are needed`);

const complaints = await connect('COMPLAINT_DATABASE_URL');
const media = await connect('MEDIA_DATABASE_URL');
try {
  const { cityId } = (await call(null, 'GET', `/objects/${objectId}`)).body;
  const { items } = (await call(null, 'GET', `/cities/${cityId}/categories`)).body;
  const category = items.find((it) => it.enabled);
  const residents = await Promise.all(
    cookies.slice(0, REQUESTS).map(async (cookie) => (await call(cookie, 'GET', '/me')).body.id),
  );
  const kinds = ['PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'VIDEO'];
  const files = await readyFiles(media, cityId, residents, kinds);
  const count = async () =>
    (await complaints.query('SELECT count(*)::int AS count FROM complaint')).rows[0].count;
  const before = await count();
  const result = await measure(REQUESTS, 201, (index) =>
    call(
      cookies[index],
      'POST',
      '/complaints',
      {
        ...{ objectId, categoryId: category.id, description: `Measured submission ${index}` },
        mediaIds: files.get(residents[index]).map(({ id }) => id),
      },
      { 'idempotency-key': randomUUID() },
    ),
  );
  const saved = (await count()) - before;
  console.table({ submission: { ...result, before, saved } });
  const isGood =
    result['p95 ms'] < P95_MS &&
    result['max ms'] <= MOST_MS &&
    result.errors === 0 &&
    saved === REQUESTS;
  process.exitCode = isGood ? 0 : 1;
} finally {
  await Promise.all([complaints.end(), media.end()]);
}
