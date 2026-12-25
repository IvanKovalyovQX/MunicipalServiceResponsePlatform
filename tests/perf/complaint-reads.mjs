// stage1-complaints AC-NFR-03, NFR-04: 95th percentile of every read about complaints, 200 requests
// each, 10 at a time, with 100,000 complaints: 500 about one object, 200 of one resident, and 30
// files of that resident that belong to no complaint. The data stays, so the databases must be
// disposable. Needs a running stack and a signed-in resident without files:
// GATEWAY_URL=… WEB_ORIGIN=… COMPLAINT_DATABASE_URL=… MEDIA_DATABASE_URL=… OBJECT_ID=<active object> \
//   RESIDENT_COOKIES='["<cookie header>"]' pnpm --filter api-tests exec tsx ../perf/complaint-reads.mjs
import { randomUUID } from 'node:crypto';
import { build, call, connect, env, measure, readyFiles, save } from './complaint-data.mjs';

const LIMIT_MS = 500;
const REQUESTS = 200;
const TOTAL = Number(process.env.TOTAL ?? 100_000);
const ABOUT_OBJECT = 500;
const OF_RESIDENT = 200;
const DAY = 86_400_000;

const objectId = env('OBJECT_ID');
const [cookie] = JSON.parse(env('RESIDENT_COOKIES'));
const read = async (/** @type {string} */ path) => {
  const { status, body } = await call(cookie, 'GET', path);
  if (status !== 200) throw new Error(`${status} for ${path}`);
  return body;
};
const resident = (await read('/me')).id;
const object = await read(`/objects/${objectId}`);
const cityId = object.cityId;
const categories = (await read(`/cities/${cityId}/categories`)).items.filter((it) => it.enabled);
const city = (await read('/cities')).items.find((it) => it.id === cityId);

const complaints = await connect('COMPLAINT_DATABASE_URL');
const media = await connect('MEDIA_DATABASE_URL');
try {
  const { type, title, detail, districtName, districtId } = object;
  const place = {
    ...{ city: { id: cityId, timezone: city.timezone }, districtId, objectId },
    snapshot: { type, title, detail, districtName },
  };
  const otherObjects = Array.from({ length: 5000 }, () => randomUUID());
  const others = Array.from({ length: 20_000 }, () => randomUUID());
  const statuses = ['CLOSED', 'OPEN', 'CLOSED', 'IN_PROGRESS', 'CLOSED', 'OPEN', 'CLOSED'];
  const started = performance.now();
  const { rows } = await complaints.query(
    "SELECT nextval('complaint_number')::int AS number FROM generate_series(1, $1)",
    [TOTAL],
  );
  for (let from = 0; from < TOTAL; from += 5000) {
    const built = rows.slice(from, from + 5000).map(({ number }, offset) => {
      const index = from + offset;
      const isAboutObject = index < ABOUT_OBJECT;
      const isOwn = index >= ABOUT_OBJECT && index < ABOUT_OBJECT + OF_RESIDENT;
      const isRejected = !isAboutObject && index % 10 === 0;
      return build({
        number,
        authorId: isOwn ? resident : others[index % others.length],
        place: isAboutObject
          ? place
          : { ...place, objectId: otherObjects[index % otherObjects.length] },
        category: categories[isAboutObject ? 0 : index % categories.length],
        status: isRejected ? 'REJECTED' : statuses[index % statuses.length],
        createdAt: Date.now() - 3 * DAY - (index % 700) * DAY - index * 1000,
      });
    });
    await save(complaints, built);
  }
  await complaints.query('ANALYZE');
  console.log(`${TOTAL} complaints made in ${Math.round((performance.now() - started) / 1000)} s`);

  // One more, sent as a resident does, because its files must be known to media-service.
  const report = ['PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'VIDEO'];
  const files = (await readyFiles(media, cityId, [resident], report)).get(resident);
  const sent = await call(
    cookie,
    'POST',
    '/complaints',
    {
      ...{ objectId, categoryId: categories[0].id, description: 'Sent for the measurement' },
      mediaIds: files.map(({ id }) => id),
    },
    { 'idempotency-key': randomUUID() },
  );
  if (sent.status !== 201) throw new Error(`Not sent: ${sent.status}`);
  const { id } = sent.body;
  await complaints.query("UPDATE complaint SET moderation_status = 'APPROVED' WHERE id = $1", [id]);
  await readyFiles(media, cityId, [resident], Array(30).fill('PHOTO'));

  const history = `/objects/${objectId}/complaints`;
  let page = await read(history);
  for (let number = 2; number < 10; number++) {
    page = await read(`${history}?cursor=${encodeURIComponent(page.nextCursor)}`);
  }
  const paths = {
    'history, page 1': history,
    'history, page 10': `${history}?cursor=${encodeURIComponent(page.nextCursor)}`,
    similar: `/me/similar-complaints?objectId=${objectId}&categoryId=${categories[0].id}`,
    'public page': `/complaints/${id}`,
    'own list': '/me/complaints',
    'own page': `/me/complaints/${id}`,
    limits: `/cities/${cityId}/limits`,
    'unused files': '/media',
  };
  // Proves that every measured answer has something in it.
  const sizes = {};
  for (const [name, path] of Object.entries(paths)) {
    const body = await read(path);
    sizes[name] = body.items?.length ?? body.files?.length ?? 1;
    if (sizes[name] === 0) throw new Error(`${name} is empty`);
  }
  const result = {};
  for (const [name, path] of Object.entries(paths)) {
    const request = () => call(cookie, 'GET', path);
    result[name] = { items: sizes[name], ...(await measure(REQUESTS, 200, request)) };
  }
  console.table(result);
  const isSlow = Object.values(result).some((it) => it['p95 ms'] >= LIMIT_MS || it.errors > 0);
  process.exitCode = isSlow ? 1 : 0;
} finally {
  await Promise.all([complaints.end(), media.end()]);
}
