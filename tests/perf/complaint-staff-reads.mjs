// stage1-queue AC-NFR-01, NFR-04: 95th percentile of every staff read, 200 requests each, 10 at a
// time, with 100,000 complaints of one city. The data stays, so the database must be disposable.
// Needs a running stack, a signed-in executor, portal admin and platform admin, and a resident:
// GATEWAY_URL=… WEB_ORIGIN=… PORTAL_ORIGIN=… COMPLAINT_DATABASE_URL=… MEDIA_DATABASE_URL=… \
//   STAFF_COOKIES='{"executor":"…","portalAdmin":"…","platformAdmin":"…"}' \
//   RESIDENT_COOKIES='["…"]' pnpm --filter api-tests exec tsx ../perf/complaint-staff-reads.mjs
// OBJECT_ID is an active object in the district of the executor's first unit, and CATEGORY_ID the
// category that leads there. Search the logs of the services for refused connections afterwards.
import { randomUUID } from 'node:crypto';
import { build, call, connect, env, measure, readyFiles, save } from './complaint-data.mjs';

const LIMIT_MS = 500;
const REQUESTS = 200;
const TOTAL = Number(process.env.TOTAL ?? 100_000);
const UNROUTED = 500;
const PRIORITY = 500;
const RARE = 5;
const DAY = 86_400_000;
/** In every ten: 4 waiting, 1 in progress, 4 resolved, 1 rejected. */
const STATUSES = [
  ...['OPEN', 'CLOSED', 'OPEN', 'CLOSED', 'IN_PROGRESS', 'OPEN', 'CLOSED', 'REJECTED'],
  ...['CLOSED', 'OPEN'],
];

const cookies = JSON.parse(env('STAFF_COOKIES'));
const [resident] = JSON.parse(env('RESIDENT_COOKIES'));
const portal = { origin: env('PORTAL_ORIGIN') };
const asStaff = (cookie, method, path, body) => call(cookie, method, path, body, portal);
const read = async (cookie, path) => {
  const { status, body } = await asStaff(cookie, 'GET', path);
  if (status !== 200) throw new Error(`${status} for ${path}`);
  return body;
};
const executor = await read(cookies.executor, '/staff/me');
const own = executor.units[0];
const object = await read(null, `/objects/${env('OBJECT_ID')}`);
const { cityId, districtId } = object;
const city = (await read(null, '/cities')).items.find((it) => it.id === cityId);
const categories = (await read(null, `/cities/${cityId}/categories`)).items;
const category = categories.find((it) => it.id === env('CATEGORY_ID'));
const units = (await read(cookies.portalAdmin, '/staff/complaints/units')).items;
if (!category || units.find((it) => it.id === own.id)?.districtId !== districtId) {
  throw new Error('OBJECT_ID and CATEGORY_ID must lead to the first unit of the executor');
}
const otherUnits = units.filter((unit) => !executor.units.some(({ id }) => id === unit.id));

const complaints = await connect('COMPLAINT_DATABASE_URL');
const media = await connect('MEDIA_DATABASE_URL');
try {
  const { type, title, detail, districtName } = object;
  const placeIn = (district) => ({
    ...{ city: { id: cityId, timezone: city.timezone }, districtId: district },
    ...{ objectId: randomUUID(), snapshot: { type, title, detail, districtName } },
  });
  const authors = Array.from({ length: 20_000 }, () => randomUUID());
  const started = performance.now();
  const { rows } = await complaints.query(
    "SELECT nextval('complaint_number')::int AS number FROM generate_series(1, $1)",
    [TOTAL],
  );
  const rareDay = Date.now() - 900 * DAY;
  let active = 0;
  let unrouted = 0;
  let rare = 0;
  for (let from = 0; from < TOTAL; from += 5000) {
    const built = rows.slice(from, from + 5000).map(({ number }, offset) => {
      const index = from + offset;
      const status = STATUSES[index % STATUSES.length];
      const isActive = status === 'OPEN' || status === 'IN_PROGRESS';
      // Every fifth active one is in the unit of the executor, waiting or in progress.
      const isOwn = isActive && (active++ + Math.floor(index / 10)) % 5 === 0;
      const isUnrouted = status === 'OPEN' && !isOwn && index % 7 === 0 && unrouted < UNROUTED;
      const isRare = isOwn && status === 'OPEN' && rare < RARE;
      if (isUnrouted) unrouted++;
      if (isRare) rare++;
      const unit = isOwn ? own : otherUnits[index % otherUnits.length];
      const isPriority = isActive && index % 100 === 0 && index / 100 < PRIORITY;
      const item = build({
        ...{ number, status, isOverdue: isPriority, staffId: isOwn ? executor.id : undefined },
        ...{ authorId: authors[index % authors.length], unitId: isUnrouted ? null : unit.id },
        place: placeIn(isOwn ? districtId : unit.districtId),
        category: isOwn ? category : categories[index % categories.length],
        createdAt: isRare ? rareDay : Date.now() - 3 * DAY - (index % 700) * DAY - index,
      });
      return isPriority ? { ...item, complaint: { ...item.complaint, isPriority } } : item;
    });
    await save(complaints, built);
  }
  if (unrouted !== UNROUTED || rare !== RARE) throw new Error('The data is not as planned');
  const [counted] = (
    await complaints.query(
      `SELECT count(*)::int AS "all", count(*) FILTER (WHERE status = 'OPEN')::int AS open,
         count(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS "in progress",
         count(*) FILTER (WHERE status = 'CLOSED')::int AS closed,
         count(*) FILTER (WHERE status = 'REJECTED')::int AS rejected,
         count(*) FILTER (WHERE unit_id = $1 AND status IN ('OPEN', 'IN_PROGRESS'))::int AS own,
         count(*) FILTER (WHERE unit_id IS NULL)::int AS unrouted,
         count(*) FILTER (WHERE is_priority)::int AS priority FROM complaint`,
      [own.id],
    )
  ).rows;
  console.table([counted]);
  await complaints.query('ANALYZE');
  console.log(`${TOTAL} complaints made in ${Math.round((performance.now() - started) / 1000)} s`);

  const id = await busyComplaint();
  const day = new Date(rareDay).toISOString().slice(0, 10);
  const around = (days) => new Date(rareDay + days * DAY).toISOString().slice(0, 10);
  const recent = new Date(Date.now() - 100 * DAY).toISOString().slice(0, 10);
  const list = '/staff/complaints';
  const { executor: ex, portalAdmin: pa, platformAdmin: pl } = cookies;
  const reads = {
    'EX list, page 1': [ex, list],
    'EX list, page 10': [ex, await tenth(ex, list)],
    'PA list, page 1': [pa, list],
    'PA list, page 10': [pa, await tenth(pa, list)],
    'PL list, page 1': [pl, list],
    'PL list, page 10': [pl, await tenth(pl, list)],
    ...Object.fromEntries(
      ['OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED'].map((it) => [it, [pa, `${list}?status=${it}`]]),
    ),
    category: [pa, `${list}?categoryId=${category.id}`],
    district: [pa, `${list}?districtId=${districtId}`],
    from: [pa, `${list}?from=${recent}`],
    to: [pa, `${list}?to=${recent}`],
    'priority only': [pa, `${list}?priority=true`],
    'no priority': [pa, `${list}?priority=false`],
    unit: [pa, `${list}?unitId=${own.id}`],
    mine: [ex, `${list}?mine=true`],
    city: [pl, `${list}?cityId=${cityId}`],
    'five match': [
      pa,
      `${list}?status=OPEN&categoryId=${category.id}&districtId=${districtId}` +
        `&from=${around(-1)}&to=${around(1)}`,
    ],
    unrouted: [pa, `${list}?unrouted=true`],
    card: [ex, `${list}/${id}`],
  };
  // Proves that every measured answer has in it what it should.
  const sizes = {};
  for (const [name, [cookie, path]] of Object.entries(reads)) {
    const body = await read(cookie, path);
    sizes[name] = body.items?.length ?? body.log.length;
    if (sizes[name] === 0) throw new Error(`${name} is empty`);
  }
  if (sizes['five match'] !== RARE) throw new Error(`${sizes['five match']} match on ${day}`);
  const card = await read(ex, `${list}/${id}`);
  if (card.files.length !== 6 || card.subscriberCount !== 100 || card.log.length !== 50) {
    throw new Error('The card is not as planned');
  }
  if (card.filesUnavailable || card.namesUnavailable || card.unitsUnavailable) {
    throw new Error('A part of the card is missing');
  }
  const result = {};
  for (const [name, [cookie, path]] of Object.entries(reads)) {
    const request = () => asStaff(cookie, 'GET', path);
    result[name] = { items: sizes[name], ...(await measure(REQUESTS, 200, request)) };
  }
  console.table(result);
  const isSlow = Object.values(result).some((it) => it['p95 ms'] >= LIMIT_MS || it.errors > 0);
  process.exitCode = isSlow ? 1 : 0;
} finally {
  await Promise.all([complaints.end(), media.end()]);
}

async function tenth(cookie, path) {
  let page = await read(cookie, path);
  let next = path;
  for (let number = 2; number <= 10; number++) {
    next = `${path}?cursor=${encodeURIComponent(page.nextCursor)}`;
    page = await read(cookie, next);
  }
  return next;
}

/** Six files, a hundred subscribers and fifty entries. Sent and handled as people do it. */
async function busyComplaint() {
  const author = (await read(resident, '/me')).id;
  const kinds = ['PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'VIDEO'];
  const files = (await readyFiles(media, cityId, [author], kinds)).get(author);
  const sent = await call(
    resident,
    'POST',
    '/complaints',
    {
      ...{
        objectId: env('OBJECT_ID'),
        categoryId: category.id,
        description: 'For the measurement',
      },
      mediaIds: files.map((file) => file.id),
    },
    { 'idempotency-key': randomUUID() },
  );
  if (sent.status !== 201) throw new Error(`Not sent: ${sent.status}`);
  const { id } = sent.body;
  await complaints.query(
    `INSERT INTO complaint_subscriber (complaint_id, citizen_id, created_at)
     SELECT $1, gen_random_uuid(), now() FROM generate_series(1, 100)`,
    [id],
  );
  for (let version = 1; version < 50; version++) {
    const action = version % 2 === 1 ? 'take' : 'release';
    const { status } = await asStaff(
      ...[cookies.executor, 'POST', `/staff/complaints/${id}/${action}`],
      { version },
    );
    if (status !== 200) throw new Error(`Not done: ${status}`);
  }
  return id;
}
