// stage1-media AC-NFR-01, NFR-04: 95th percentile of an own file, facts, links and upload requests,
// 100 requests each, 10 at a time, with 1,000 records. It adds its records to the media database
// and deletes exactly those at the end. Needs a running stack and five signed-in residents without
// files (the first one owns the 30 unattached files):
// GATEWAY_URL=… MEDIA_SERVICE_URL=… MEDIA_DATABASE_URL=… WEB_ORIGIN=… MEDIA_COMPLAINT_TOKEN=… \
//   CITY_ID=<published city> RESIDENT_COOKIES='["<cookie header>", …]' \
//   pnpm --filter perf-tests exec tsx media-reads.mjs
// All three addresses have to be those of a disposable system: the shared one is refused.
import { randomUUID } from 'node:crypto';
import { connectOwn } from './complaint-data.mjs';
import { ownAddresses } from './own-address.mjs';

const { GATEWAY_URL: gateway, MEDIA_SERVICE_URL: media } = ownAddresses(
  ...['GATEWAY_URL', 'MEDIA_SERVICE_URL', 'MEDIA_DATABASE_URL'],
);
const { WEB_ORIGIN: ORIGIN } = process.env;
const { MEDIA_COMPLAINT_TOKEN: token, CITY_ID: cityId, RESIDENT_COOKIES } = process.env;
const cookies = JSON.parse(RESIDENT_COOKIES ?? '[]');
if (!ORIGIN || !token || !cityId || cookies.length < 5)
  throw new Error('Set the variables named above');
if (!/^[\da-f-]{36}$/.test(cityId)) throw new Error('Bad argument');
const LIMIT_MS = 500;
const REQUESTS = 100;
const PARALLEL = 10;

const db = await connectOwn('MEDIA_DATABASE_URL');

/** One request as the application sends it. */
async function call(cookie, method, path, body) {
  const response = await fetch(`${gateway}/api/v1${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, 'x-msrp-csrf': '1', 'content-type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
async function internal(path, body) {
  const response = await fetch(`${media}/internal/media/${path}`, {
    method: 'POST',
    headers: { 'x-msrp-service-token': token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

const owner = (await call(cookies[0], 'GET', '/me')).body.id;
const [{ used }] = (
  await db.query('SELECT count(*)::int AS used FROM media WHERE owner_id = $1', [owner])
).rows;
if (used !== 0) throw new Error('The first resident already has files');
const complaintId = randomUUID();
const ids = Array.from({ length: 1000 }, () => randomUUID());
const unattached = ids.slice(0, 30);
const attached = ids.slice(30, 50);
const records = ids.map((id, index) => {
  const isOwn = index < 50;
  const isAttached = index >= 30 && index < 50;
  const ownerId = isOwn ? owner : randomUUID();
  const link = isAttached ? `'${complaintId}', 'REPORT', NULL` : `NULL, NULL, now() + '1 day'`;
  return `('${id}', 'RESIDENT', '${ownerId}', '${cityId}', 'PHOTO', 'READY', 1000, 10485760,
    '${id}/1/file', '${id}/1/preview', now(), now() + '15 minutes', now(), now(), ${link})`;
});

let position = 0;
const groups = {
  'own file': () => call(cookies[0], 'GET', `/media/${unattached[position++ % 30]}`),
  facts: () => internal('query', { mediaIds: attached }),
  links: () => internal('links', { complaintId, mediaIds: attached }),
  'upload request': () => {
    // Four accounts with 25 each stay under the 30 places.
    const cookie = cookies[1 + (position++ % 4)];
    return call(cookie, 'POST', '/media/uploads', { kind: 'PHOTO', size: 1000, cityId });
  },
};

const created = [...ids];
let failed = false;
const report = {};
try {
  await db.query(`INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, size, limit_bytes,
    file_key, preview_key, created_at, upload_expires_at, completed_at, finished_at,
    complaint_id, purpose, expires_at) VALUES ${records.join(',')};`);
  for (const [name, request] of Object.entries(groups)) {
    const results = [];
    let left = REQUESTS;
    const worker = async () => {
      while (left-- > 0) {
        const started = performance.now();
        const { status, body } = await request();
        results.push({ ms: performance.now() - started, status });
        if (name === 'upload request' && status === 201) created.push(body.id);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    const times = results.map(({ ms }) => ms).sort((a, b) => a - b);
    const p95 = Math.round(times[Math.ceil(times.length * 0.95) - 1]);
    const errors = results.filter(({ status }) => status !== 200 && status !== 201).length;
    report[name] = { 'p50 ms': Math.round(times[times.length >> 1]), 'p95 ms': p95, errors };
    failed ||= p95 >= LIMIT_MS || errors > 0;
  }
} finally {
  await db.query('DELETE FROM media WHERE id = ANY($1)', [created]);
  await db.end();
}
console.table(report);
process.exitCode = failed ? 1 : 0;
