import { photo } from 'media-service/test-files';
import {
  categoryIn,
  closeAs,
  complaintRows,
  contentOf,
  newPhoto,
  objectNo,
  photoInCity,
  reject,
  send,
  submitted,
} from './fixtures/complaints.ts';
import { accountId, processed, rows } from './fixtures/media.ts';
import { activeStaff, CITY_A, CITY_B, signedInResident } from './fixtures/people.ts';
import { remember } from './fixtures/secrets.ts';
import {
  authors,
  done,
  evidence,
  member,
  placeOf,
  send as act,
  unitNamed,
  waiting,
} from './fixtures/staff-work.ts';
import { reasonNote, reopen, resolved } from './fixtures/moderation.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

const PLACES = ['complaint', 'complaint_subscriber', 'submission', 'complaint_log', 'outbox'];
/** Rows that still hold one of these IDs, anywhere. */
async function placesOf(ids: readonly string[]): Promise<string[]> {
  const found = await Promise.all(
    PLACES.map((table) =>
      complaintRows(`SELECT 1 FROM ${table} t WHERE t::text ~ $1 LIMIT 1`, [ids.join('|')]),
    ),
  );
  return PLACES.filter((_, index) => (found[index]?.length ?? 0) > 0);
}

test('AC-50 PRV-07, LIF-10: a deleted account loses the link to its complaints only', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const [{ visitor: r1 }, { visitor: r2 }, { visitor: executor }, guest] = await Promise.all([
    signedInResident(),
    signedInResident(),
    activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A }),
    Visitor.open(),
  ]);
  const owner = await accountId(r1, 'resident');
  remember('resident ID', owner);
  const object = await objectNo(5);
  const ready = (await processed(r1, 'resident', 'PHOTO')).id;
  const closed = await submitted(r1, { objectId: object.id, mediaIds: [ready] });
  await closeAs(executor, closed.id);
  const inB = await submitted(r1, {
    objectId: (await objectNo(5, CITY_B)).id,
    categoryId: await categoryIn(r1, CITY_B),
    mediaIds: [await photoInCity(r1, CITY_B, await photo('png', 80, 60))],
  });
  await reject(inB.id);
  const open = await submitted(r1, { objectId: object.id });
  const others = await submitted(r2, { objectId: object.id });
  await r1.call('PUT', `/complaints/${others.id}/subscription`, undefined, 204);
  await r2.call('PUT', `/complaints/${open.id}/subscription`, undefined, 204);
  expect(await placesOf([owner])).toEqual(['complaint', 'complaint_subscriber', 'submission']);

  const ids = [closed.id, inB.id, open.id];
  await expect
    .poll(
      () =>
        complaintRows(
          `SELECT 1 FROM complaint_media WHERE complaint_id = ANY ($1) AND status = 'PROCESSING'`,
          [ids],
        ),
      { timeout: 60_000 },
    )
    .toEqual([]);
  const kept = () =>
    complaintRows(
      `SELECT to_jsonb(c) - 'author_id' AS complaint,
         (SELECT jsonb_agg(l ORDER BY id) FROM complaint_log l WHERE l.complaint_id = c.id) AS log,
         (SELECT jsonb_agg(f ORDER BY media_id) FROM complaint_media f
          WHERE f.complaint_id = c.id) AS files
       FROM complaint c WHERE id = ANY ($1) ORDER BY id`,
      [ids],
    );
  /** Links are new each time, so only their number is compared. */
  const page = async (path: string) =>
    (await (await guest.get(path)).text()).replaceAll(
      /"(url|expiresAt|correlationId)":"[^"]+"/g,
      '"$1"',
    );
  const pages = () =>
    Promise.all(
      [...ids.map((id) => `/complaints/${id}`), `/objects/${object.id}/complaints`].map(page),
    );
  const [before, shown] = [await kept(), await pages()];
  await r1.call('DELETE', '/me', undefined, 204);
  await expect.poll(() => placesOf([owner]), { timeout: 60_000 }).toEqual([]);
  expect(await kept()).toEqual(before);
  expect(await pages()).toEqual(shown);
  const relation = await r2.get(`/complaints/${open.id}/subscription`, 200);
  expect(await relation.json()).toEqual({ own: false, subscribed: true });
  const files = await rows('SELECT complaint_id FROM media WHERE id = $1', [ready]);
  expect(files).toEqual([{ complaint_id: closed.id }]);
});

test('AC-52 PRV-07: twenty residents submit, join and delete their accounts at once', async () => {
  test.setTimeout(300_000);
  const { visitor: other } = await signedInResident();
  const target = await submitted(other, { objectId: (await objectNo(6)).id });
  const people = await Promise.all(
    Array.from({ length: 20 }, async () => {
      const { visitor } = await signedInResident();
      const mediaIds = [await newPhoto(visitor)];
      const body = await contentOf(visitor, { mediaIds });
      const owner = await accountId(visitor, 'resident');
      remember('resident ID', owner);
      return { visitor, body, owner };
    }),
  );
  const [owners, photos] = [
    people.map(({ owner }) => owner),
    people.flatMap(({ body }) => body.mediaIds),
  ];
  await expect
    .poll(() => rows(`SELECT 1 FROM media WHERE id = ANY ($1) AND status <> 'READY'`, [photos]), {
      timeout: 120_000,
    })
    .toEqual([]);

  const statuses = await Promise.all(
    people.map(async ({ visitor, body }) => {
      const sent = await Promise.all([
        send(visitor, body),
        visitor.call('PUT', `/complaints/${target.id}/subscription`),
        visitor.call('DELETE', '/me'),
      ]);
      return sent.map((response) => response.status());
    }),
  );
  for (const [submission, joining, deletion] of statuses) {
    expect([201, 401, 404]).toContain(submission);
    expect([204, 401]).toContain(joining);
    expect(deletion).toBe(204);
  }
  const attachedToNothing = async () => {
    const attached = await rows(
      'SELECT DISTINCT complaint_id::text AS id FROM media WHERE id = ANY ($1) AND complaint_id IS NOT NULL',
      [photos],
    );
    const ids = attached.map(({ id }) => id as string);
    const saved = await complaintRows<{ id: string }>(
      'SELECT id::text FROM complaint WHERE id = ANY ($1)',
      [ids],
    );
    return ids.filter((id) => !saved.some((row) => row.id === id));
  };
  const left = async () => ({ places: await placesOf(owners), files: await attachedToNothing() });
  await expect.poll(left, { timeout: 120_000 }).toEqual({ places: [], files: [] });
  // Nothing comes back when recovery and the queues have gone round again.
  await new Promise((resolve) => setTimeout(resolve, 15_000));
  expect(await left()).toEqual({ places: [], files: [] });
});

test('stage1-queue AC-64 PRV-07: accounts are deleted while staff work on their complaints', async ({
  root,
}) => {
  test.setTimeout(300_000);
  const [road, electrical] = await Promise.all([unitNamed('Road'), unitNamed('Electrical')]);
  const [ex1, residents, target] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    authors(20),
    placeOf(electrical),
  ]);
  const file = await evidence(ex1);
  const work = await Promise.all(
    residents.map(async (visitor) => {
      const owner = await accountId(visitor, 'resident');
      remember('resident ID', owner);
      return { visitor, owner, id: await waiting(visitor, road) };
    }),
  );
  const owners = work.map(({ owner }) => owner);
  expect(await placesOf(owners)).toContain('complaint');
  const wishes = [
    ['take', {}],
    [
      'transfer',
      { categoryId: target.categoryId, districtId: electrical.districtId, comment: 'x' },
    ],
    ['reject', { reason: 'SPAM', comment: 'x' }],
  ] as const;
  const statuses = await Promise.all(
    work.flatMap(({ visitor, id }, index) => {
      const [action, body] = wishes[index % wishes.length] ?? wishes[0];
      return [
        act(ex1, id, action, { version: 1, ...body }).then((answer) => answer.status()),
        visitor.call('DELETE', '/me').then((answer) => (answer.status() === 204 ? 200 : 0)),
      ];
    }),
  );
  expect(new Set(statuses)).toEqual(new Set([200]));
  await done(ex1, work[0]?.id ?? '', 'close', { evidenceMediaIds: [file] });
  await expect.poll(() => placesOf(owners), { timeout: 30_000 }).toEqual([]);
  const kept = await complaintRows<Record<string, number | boolean | null>>(
    `SELECT author_id IS NULL AS free, length(description) > 0 AS text,
       (SELECT count(*)::int FROM complaint_log l WHERE l.complaint_id = c.id) AS entries,
       (SELECT count(*)::int FROM complaint_media m
        WHERE m.complaint_id = c.id AND m.kind = 'REPORT') AS files
     FROM complaint c WHERE id = ANY ($1) ORDER BY id = $2 DESC`,
    [work.map(({ id }) => id), work[0]?.id],
  );
  const common = { free: true, text: true, files: 1 };
  expect(kept).toEqual([
    { ...common, entries: 3 },
    ...Array.from({ length: 19 }, () => ({ ...common, entries: 2 })),
  ]);
});

test('stage1-moderation AC-27 PRV-07: accounts are deleted while their owners reopen', async ({
  root,
}) => {
  test.setTimeout(300_000);
  const road = await unitNamed('Road');
  const [ex1, residents] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    authors(20),
  ]);
  const work = [];
  for (const visitor of residents) {
    const owner = await accountId(visitor, 'resident');
    remember('resident ID', owner);
    const id = await waiting(visitor, road);
    await resolved(ex1, id);
    work.push({ visitor, owner, id });
  }
  const owners = work.map(({ owner }) => owner);
  expect(await placesOf(owners)).toContain('complaint');
  const statuses = await Promise.all(
    work.map(async ({ visitor, id }) => {
      const [answer, deletion] = await Promise.all([
        // Directly: looking the version up first would give the deletion a head start.
        visitor.post(`/complaints/${id}/reopen`, { version: 3, reason: reasonNote() }),
        visitor.call('DELETE', '/me'),
      ]);
      expect(deletion.status()).toBe(204);
      return answer.status();
    }),
  );
  await expect.poll(() => placesOf(owners), { timeout: 60_000 }).toEqual([]);
  const rows = await complaintRows<{ id: string; status: string; free: boolean }>(
    'SELECT id, status, author_id IS NULL AS free FROM complaint WHERE id = ANY ($1)',
    [work.map(({ id }) => id)],
  );
  for (const [index, { visitor, id }] of work.entries()) {
    expect([200, 401, 404]).toContain(statuses[index]);
    const status = statuses[index] === 200 ? 'OPEN' : 'CLOSED';
    expect(rows.find((row) => row.id === id)).toEqual({ id, status, free: true });
    await reopen(visitor, id, {}, 401);
  }
});
