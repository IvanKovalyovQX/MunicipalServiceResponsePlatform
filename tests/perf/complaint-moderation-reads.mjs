// stage1-moderation AC-NFR-01, NFR-04: 95th percentile of the first and the tenth page of the
// waiting list, 200 requests each, 10 at a time, with 100,000 waiting complaints of one city. The
// data stays, so the database must be disposable. Then, without a limit: the same with almost
// everything decided, decisions beside reads, and pages of a complaint with many closings.
// `pnpm test:speed` runs the first part: JUDGED_ONLY=1 stops after it, and RESULT_FILE gets its
// figures. Needs a running disposable system, never the shared one, and a signed-in portal admin:
// GATEWAY_URL=… WEB_ORIGIN=… PORTAL_ORIGIN=… COMPLAINT_DATABASE_URL=… OBJECT_ID=… \
//   STAFF_COOKIES='{"portalAdmin":"…"}' \
//   pnpm --filter perf-tests exec tsx complaint-moderation-reads.mjs
// OBJECT_ID is any active object of the city. Search the logs for refused connections afterwards.
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { SETTINGS } from '../../services/complaint-service/src/domain/fixtures.ts';
import { moderate } from '../../services/complaint-service/src/domain/moderation.ts';
import { transition } from '../../services/complaint-service/src/domain/transitions.ts';
import { build, call, connectOwn, env, measure, save } from './complaint-data.mjs';
import { ownAddresses } from './own-address.mjs';
import { judgeCount, judgeReads } from './speed/judge.ts';
import { alone, timed } from './speed/measure.ts';

const { GATEWAY_URL: gateway } = ownAddresses('GATEWAY_URL', 'COMPLAINT_DATABASE_URL');
const REQUESTS = 200;
const TOTAL = 100_000;
const DAY = 86_400_000;
const PATH = '/staff/moderation';
/** In every ten: 5 waiting, 1 in progress, 4 resolved, none rejected. */
const STATUSES = [
  ...['OPEN', 'CLOSED', 'OPEN', 'CLOSED', 'IN_PROGRESS', 'OPEN', 'CLOSED', 'OPEN'],
  ...['CLOSED', 'OPEN'],
];
const PLANNED = { all: TOTAL, open: 50_000, 'in progress': 10_000, closed: 40_000, rejected: 0 };

const { portalAdmin: cookie } = JSON.parse(env('STAFF_COOKIES'));
const portal = { origin: env('PORTAL_ORIGIN') };
const asAdmin = (method, path, body) => call(cookie, method, path, body, portal);
const read = async (path) => {
  const { status, body } = await asAdmin('GET', path);
  if (status !== 200) throw new Error(`${status} for ${path}`);
  return body;
};
const object = await read(`/objects/${env('OBJECT_ID')}`);
const { cityId, districtId } = object;
const city = (await read('/cities')).items.find((it) => it.id === cityId);
const categories = (await read(`/cities/${cityId}/categories`)).items;
const { type, title, detail, districtName } = object;
const place = () => ({
  ...{ city: { id: cityId, timezone: city.timezone }, districtId, objectId: randomUUID() },
  snapshot: { type, title, detail, districtName },
});

const db = await connectOwn('COMPLAINT_DATABASE_URL');
try {
  const [{ found }] = (await db.query('SELECT count(*)::int AS found FROM complaint')).rows;
  if (found > 0) throw new Error('The database must hold no complaint yet');
  const started = performance.now();
  const numbers = await nextNumbers(TOTAL);
  for (let from = 0; from < TOTAL; from += 5000) {
    const built = numbers.slice(from, from + 5000).map((number, offset) => {
      const index = from + offset;
      const item = build({
        ...{ number, status: STATUSES[index % STATUSES.length], authorId: randomUUID() },
        ...{ place: place(), category: categories[index % categories.length] },
        // Every hundredth of them has no unit.
        unitId: index % 100 === 0 ? null : randomUUID(),
        createdAt: Date.now() - 3 * DAY - (index % 700) * DAY - index,
      });
      // 13 shares no factor with the 700 days, so such files are on every page.
      if (index % 13 === 0) item.files[0] = { ...item.files[0], status: 'PROCESSING' };
      return item;
    });
    await save(db, built);
  }
  const [counted] = (
    await db.query(
      `SELECT count(*)::int AS "all", count(*) FILTER (WHERE status = 'OPEN')::int AS open,
         count(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS "in progress",
         count(*) FILTER (WHERE status = 'CLOSED')::int AS closed,
         count(*) FILTER (WHERE status = 'REJECTED')::int AS rejected FROM complaint
       WHERE moderation_status = 'PENDING' AND city_id = $1`,
      [cityId],
    )
  ).rows;
  console.table([counted]);
  if (JSON.stringify(counted) !== JSON.stringify(PLANNED)) throw new Error('Not as planned');
  await db.query('VACUUM ANALYZE');
  console.log(`${TOTAL} complaints made in ${Math.round((performance.now() - started) / 1000)} s`);

  const waiting = await judgedPages();
  await explain('all waiting');
  const names = waiting.map(({ name }) => name);
  const reasons = [...judgeCount('waiting list', counted.all), ...judgeReads(names, waiting)];
  for (const reason of reasons) console.error(reason);
  if (process.env.RESULT_FILE) {
    const result = { complaints: counted.all, figures: waiting };
    await writeFile(process.env.RESULT_FILE, JSON.stringify(result));
  }
  process.exitCode = reasons.length > 0 ? 1 : 0;

  if (process.env.JUDGED_ONLY !== '1') {
    // From here on measured and written down, not judged (test plan 4.3 of stage1-moderation).
    await decideAlmostAll();
    await pages('99% decided');
    await explain('99% decided');
    await besideDecisions();
    await cityIsPublic();
    await manyRounds();
  }
} finally {
  await db.end();
}

async function nextNumbers(count) {
  const { rows } = await db.query(
    "SELECT nextval('complaint_number')::int AS number FROM generate_series(1, $1)",
    [count],
  );
  return rows.map(({ number }) => number);
}

/** Proves that both pages hold what they should before they are measured. */
async function tenthPage(isAllWaiting) {
  let path = PATH;
  let page = await read(path);
  const marks = new Set();
  const first = page.items.length;
  for (let number = 2; number <= 10; number++) {
    for (const item of page.items) marks.add(item.filesProcessing);
    path = `${PATH}?cursor=${encodeURIComponent(page.nextCursor)}`;
    page = await read(path);
  }
  if (first !== 50 || page.items.length !== 50) throw new Error('A page is not full');
  if (isAllWaiting && marks.size !== 2) throw new Error('No file is processing');
  return path;
}

/** Every answer has to be a full page. */
async function judgedPages() {
  const all = { 'page 1': PATH, 'page 10': await tenthPage(true) };
  const figures = [];
  for (const [page, path] of Object.entries(all)) {
    const headers = { cookie, ...portal };
    const send = () =>
      timed(`${gateway}/api/v1${path}`, { headers }, ({ items }) => items.length === 50);
    figures.push({ name: `GET /staff/moderation, ${page}`, ...(await alone(send)) });
  }
  return figures;
}

async function pages(name) {
  const path = await tenthPage(false);
  const result = {
    'page 1': await measure(REQUESTS, 200, () => asAdmin('GET', PATH)),
    'page 10': await measure(REQUESTS, 200, () => asAdmin('GET', path)),
  };
  console.log(name);
  console.table(result);
  return result;
}

/** The query of `postgres-moderation.ts`, for its plan only. */
async function explain(name) {
  const { rows } = await db.query(
    `EXPLAIN (ANALYZE, BUFFERS) SELECT c.*, EXISTS (
       SELECT 1 FROM complaint_media m
       WHERE m.complaint_id = c.id AND m.kind = 'REPORT' AND m.status = 'PROCESSING')
     FROM complaint c WHERE c.city_id = $1 AND c.moderation_status = 'PENDING'
       AND c.status <> 'REJECTED' ORDER BY c.created_at, c.id LIMIT 51`,
    [cityId],
  );
  const plan = rows.map((row) => row['QUERY PLAN']).join('\n');
  console.log(`${name}\n${plan}`);
  if (!plan.includes('complaint_moderation')) throw new Error('The index is not used');
}

/**
 * The domain decides about one, and its result is copied to the others: only what the list reads,
 * without log entries. Nobody could decide so many one by one.
 */
async function decideAlmostAll() {
  const item = build({
    ...{ number: 100_001, status: 'OPEN', authorId: randomUUID(), unitId: randomUUID() },
    ...{ place: place(), category: categories[0], createdAt: Date.now() - DAY },
  });
  const { complaint } = decide(item.complaint, item.files, Date.now());
  const { rowCount } = await db.query(
    `UPDATE complaint SET moderation_version = $1, moderation_status = $2 WHERE number % 100 <> 0`,
    [complaint.moderationVersion, complaint.moderationStatus],
  );
  await db.query('ANALYZE complaint');
  console.log(`${rowCount} complaints decided`);
}

/** Everything of the resident is shown. */
function decide(complaint, files, time) {
  const all = files.map((file) => ({ reason: null, isHidden: false, ...file }));
  const choices = all
    .filter(({ kind }) => kind === 'REPORT')
    .map(({ id }) => ({ id, hidden: false }));
  return moderate(
    complaint,
    all,
    { moderationVersion: 0, text: 'SHOW', files: choices },
    {
      actor: { type: 'STAFF', id: randomUUID(), role: 'PORTAL_ADMIN', revision: 1 },
      clock: { now: () => new Date(time) },
    },
  );
}

/** Ten decisions at a time while the list is being read. */
async function besideDecisions() {
  const { rows } = await db.query(
    `SELECT c.id, array_agg(m.media_id) AS files FROM complaint c
     JOIN complaint_media m ON m.complaint_id = c.id AND m.kind = 'REPORT'
     WHERE c.moderation_status = 'PENDING' GROUP BY c.id
     HAVING bool_and(m.status = 'READY') LIMIT $1`,
    [REQUESTS],
  );
  const send = (index) =>
    asAdmin('POST', `/staff/complaints/${rows[index].id}/moderation`, {
      ...{ moderationVersion: 0, text: 'SHOW' },
      files: rows[index].files.map((id) => ({ id, hidden: false })),
    });
  const [decisions, reads] = await Promise.all([
    measure(rows.length, 200, send),
    measure(REQUESTS, 200, () => asAdmin('GET', PATH)),
  ]);
  console.log('decisions beside the list');
  console.table({ decisions, reads });
}

/** complaint-service reads the published cities now and then. Before that no page is public. */
async function cityIsPublic() {
  const query = 'SELECT 1 FROM city WHERE id = $1 AND published';
  for (let second = 0; second < 90; second++) {
    if ((await db.query(query, [cityId])).rowCount > 0) return;
    await new Promise((done) => setTimeout(done, 1000));
  }
  throw new Error('The city is still not published in complaint-service');
}

/** The public page and the card after 1, 3 and 20 closings, all decided by the domain. */
async function manyRounds() {
  const result = {};
  for (const rounds of [1, 3, 20]) {
    const [number] = await nextNumbers(1);
    const item = build({
      ...{ number, status: 'CLOSED', authorId: randomUUID(), unitId: randomUUID() },
      ...{ place: place(), category: categories[0], createdAt: Date.now() - 90 * DAY },
    });
    const staffId = randomUUID();
    let { complaint } = item;
    let time = complaint.closedAt.getTime();
    const act = (command, actor) => {
      time += 3_600_000;
      const clock = { now: () => new Date(time) };
      const context = { actor, expectedVersion: complaint.version, settings: SETTINGS, clock };
      const change = transition(complaint, command, context);
      ({ complaint } = change);
      item.log.push(change.log);
    };
    const staff = { type: 'STAFF', id: staffId, role: 'EXECUTOR', revision: 1 };
    for (let round = 2; round <= rounds; round++) {
      const proof = { id: randomUUID(), ownerId: staffId, type: 'PHOTO', status: 'READY' };
      act({ action: 'reopen', reason: 'Again' }, { type: 'RESIDENT', id: complaint.authorId });
      act({ action: 'take' }, staff);
      act({ action: 'close', evidence: [proof] }, staff);
      item.files.push({ ...proof, kind: 'EVIDENCE', resolutionNo: round });
    }
    const decision = decide(complaint, item.files, time);
    item.log.push(decision.log);
    await save(db, [{ ...item, complaint: decision.complaint }]);
    const { id, objectId } = complaint;
    const paths = {
      page: `/complaints/${id}`,
      card: `/staff/complaints/${id}`,
      history: `/objects/${objectId}/complaints`,
    };
    const { earlierEvidence = [] } = await read(paths.page);
    if (earlierEvidence.length !== rounds - 1) throw new Error('Not every closing is shown');
    for (const [name, path] of Object.entries(paths)) {
      const measured = await measure(REQUESTS, 200, () => asAdmin('GET', path));
      result[`${name}, ${rounds} closings`] = measured;
    }
  }
  console.table(result);
}
