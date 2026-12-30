import { randomUUID } from 'node:crypto';
import { video } from 'media-service/test-files';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { DATABASES } from '../../src/domain/databases.ts';
import { PASSWORD, People, type Person, type StaffPerson } from '../support/client.ts';
import { rowsOf } from '../support/compare.ts';
import { until } from '../support/containers.ts';
import { CITY, Scenario, sqlOf } from '../support/scenario.ts';
import type { Result } from '../support/run.ts';
import type { Side } from '../support/system.ts';

const HOUR = 3_600_000;
let it: Scenario;
let target: Side;
let people: People;
let set: string;
let result: Result;
let [early, late]: Result[] = [];
let a: Person;
let b: Person;
let executor: StaffPerson;
let blocked: StaffPerson;
let sentBefore = 0;
/** Complaints by what happens to them. */
const id = { young: '', old: '', missed: '', ofA: '', held: '', video: '', photo: '' };
const file = { video: '', photo: '' };
let untouched: unknown;

const facts = (side: Side, ids: readonly string[]) =>
  sqlOf(side)(
    'complaint',
    `SELECT c.id, c.status, c.version,
       (SELECT count(*)::int FROM complaint_log l WHERE l.complaint_id = c.id) AS entries,
       (SELECT json_agg(json_build_array(m.media_id, m.status) ORDER BY m.media_id)
        FROM complaint_media m WHERE m.complaint_id = c.id) AS files
     FROM complaint c WHERE c.id = ANY($1) ORDER BY c.id`,
    [ids],
  );
const mediaStatus = async (side: Side, mediaId: string) =>
  (
    await sqlOf(side)<{ status: string }>('media', 'SELECT status FROM media WHERE id = $1', [
      mediaId,
    ])
  )[0]?.status;

beforeAll(async () => {
  it = await Scenario.build();
  const { processes } = it.source;
  const { scanner } = it.world.parts;
  a = await it.people.resident('leaves');
  b = await it.people.resident('stays');
  for (const name of ['young', 'old', 'missed', 'held'] as const) {
    id[name] = (await it.complaint(b, `A complaint that is ${name}`)).id;
  }
  id.ofA = (await it.complaint(a, 'A complaint of somebody who leaves')).id;
  await it.approve(it.portal, id.ofA);
  await a.visitor.do(204, 'PUT', `/complaints/${id.missed}/subscription`);
  const unitIds = [await it.unitOf(id.held)];
  executor = await it.people.staff(it.root, 'EXECUTOR', { cityId: CITY, unitIds });
  blocked = await it.people.staff(it.root, 'EXECUTOR', { cityId: CITY, unitIds });
  const evidence: string[] = [];
  for (let index = 0; index < 3; index++)
    evidence.push(await it.people.file(executor, await it.photo(), {}));
  for (const name of ['young', 'old', 'missed'] as const)
    await it.people.act(executor, id[name], 'take');
  await it.people.act(blocked, id.held, 'take');

  // (c) A photo whose original is lost with the uploads.
  await scanner.suspend();
  file.photo = await it.people.upload(b, await it.photo(), { cityId: CITY });
  id.photo = (await it.complaint(b, 'With a photo that is lost', [file.photo])).id;
  await processes.stop('media');
  const later = (time: string) =>
    it.sql(
      'media',
      `UPDATE media SET next_attempt_at = ${time}, lease_token = NULL, lease_until = NULL, attempts = 0 WHERE id = $1`,
      [file.photo],
    );
  await later(`now() + interval '1 day'`);
  await processes.start('media');
  // (a) A video that is ready only for media-service.
  file.video = await it.people.upload(b, await video({ name: 'work.mp4' }), {
    kind: 'VIDEO',
    cityId: CITY,
  });
  id.video = (await it.complaint(b, 'With a video that gets ready', [file.video])).id;
  await until(
    'seven received emails',
    async () => {
      const sent = await it.sql(
        'notification',
        `SELECT 1 FROM complaint_delivery WHERE status = 'SENT'`,
      );
      return sent.length === 7;
    },
    60_000,
  );

  // Emails that wait, and one that notification-service never hears of.
  await it.cutMail();
  const [young = '', old = '', missed = ''] = evidence;
  await it.people.act(executor, id.young, 'close', { evidenceMediaIds: [young] });
  await it.people.act(executor, id.old, 'close', { evidenceMediaIds: [old] });
  await until(
    'two emails that wait',
    async () => {
      const rows = await it.sql(
        'notification',
        `SELECT 1 FROM complaint_delivery WHERE status = 'PENDING' AND attempts > 0`,
      );
      return rows.length === 2;
    },
    60_000,
  );
  await processes.stop('notification');
  for (const [name, hours] of [
    ['young', 23],
    ['old', 25],
  ] as const) {
    await it.sql(
      'notification',
      `UPDATE complaint_notice SET created_at = $2 WHERE complaint_id = $1 AND kind = 'closed'`,
      [id[name], new Date(Date.now() - hours * HOUR)],
    );
  }
  await it.sql(
    'notification',
    `UPDATE complaint_delivery SET next_attempt_at = now() WHERE status = 'PENDING'`,
  );
  await it.people.act(executor, id.missed, 'close', { evidenceMediaIds: [missed] });
  await it.published('complaint');

  await processes.stop('complaint');
  await scanner.resume();
  await until(
    'the video is ready',
    async () => (await mediaStatus(it.source, file.video)) === 'READY',
    120_000,
  );
  await it.published('media');
  await it.root.visitor.do(200, 'POST', `/staff/accounts/${blocked.id}/block`, {});
  await processes.stop('media');
  await later('now()');
  await a.visitor.do(204, 'DELETE', '/me');
  await it.published('identity');
  // Both are two hours old and marked as sent. One is 30 hours old and was never sent.
  await it.sql(
    'complaint',
    `UPDATE outbox SET occurred_at = now() - interval '2 hours' WHERE payload ->> 'complaintId' = ANY($1)`,
    [[id.missed, id.held]],
  );
  await it.sql(
    'complaint',
    `INSERT INTO outbox (id, type, payload, correlation_id, occurred_at)
     SELECT $2, type, payload, correlation_id, now() - interval '30 hours' FROM outbox
     WHERE type = 'complaint.created.v1' AND payload ->> 'complaintId' = $1`,
    [id.young, randomUUID()],
  );

  // What only one side knows.
  expect(await facts(it.source, [id.video, id.photo, id.held])).toHaveLength(3);
  expect(
    await it.sql('complaint', `SELECT media_id FROM complaint_media WHERE status = 'PROCESSING'`),
  ).toHaveLength(2);
  expect(await mediaStatus(it.source, file.photo)).toBe('PROCESSING');
  expect(
    await it.sql('complaint', 'SELECT 1 FROM complaint WHERE author_id = $1', [a.id]),
  ).toHaveLength(1);
  expect(
    await it.sql('identity', 'SELECT 1 FROM citizen WHERE id = $1 AND deleted_at IS NOT NULL', [
      a.id,
    ]),
  ).toHaveLength(1);
  untouched = await facts(it.source, [id.young, id.old, id.missed]);

  set = await it.backup();
  await it.loseSource();
  target = await it.target('dst');
  people = new People(target.env, it.mail);
  result = await it.restore(target, set);
  early = await it.tool(target, ['verify', '--set', set]);
  sentBefore = await it.mail.count();
  await target.processes.startAll();
  const started = Date.now();
  do late = await it.tool(target, ['verify', '--set', set]);
  while (late.code !== 0 && Date.now() - started < 300_000);
}, 600_000);
afterAll(() => it?.close());

const rows = <T extends object>(...args: Parameters<ReturnType<typeof sqlOf>>) =>
  sqlOf(target)<T>(...args);

test('AC-04 AC-06 PRV-07: verify is not finished before the start, and finished within 5 minutes after it', () => {
  expect(result.code, result.output).toBe(0);
  expect(early?.output).toContain(
    'Not finished: 1 accounts still linked, 2 files still processing, the statistics are still being built.',
  );
  expect(early?.code).toBe(1);
  expect(late?.output).toContain(
    'Verified: 1 deleted accounts are unlinked, no file hangs, the statistics agree with 7 complaints',
  );
  expect(late?.code).toBe(0);
});

test('AC-04 PRV-07: (a) the deleted account cannot sign in, and its address is stored nowhere', async () => {
  const login = { email: a.email, password: PASSWORD };
  expect((await people.visitor().ask('POST', '/auth/login', login)).status).toBe(401);
  for (const name of DATABASES) {
    const all = JSON.stringify(
      await rowsOf(target.env[`${name.toUpperCase()}_DATABASE_URL`] ?? ''),
    );
    expect(all.includes(a.email), name).toBe(false);
  }
});

test('AC-04 PRV-07: (a) the complaint stays public, linked to nobody, and nothing is followed', async () => {
  const page = await people
    .visitor()
    .do<{ files: unknown[]; description?: string }>(200, 'GET', `/complaints/${id.ofA}`);
  expect(page.description).toBe('A complaint of somebody who leaves');
  expect(page.files).toHaveLength(1);
  expect(
    await rows('complaint', 'SELECT author_id FROM complaint WHERE id = $1', [id.ofA]),
  ).toEqual([{ author_id: null }]);
  expect(
    await rows('complaint', 'SELECT 1 FROM complaint_subscriber WHERE citizen_id = $1', [a.id]),
  ).toEqual([]);
});

test('AC-06 CMP-02: (a) the video is ready, and its complaint can be moderated', async () => {
  expect((await facts(target, [id.video]))[0]).toMatchObject({ files: [[file.video, 'READY']] });
  const admin = { ...it.portal, visitor: people.visitor() };
  await until(
    'the sign-in of the admin',
    async () => {
      const { codeFor } = await import('../support/client.ts');
      await admin.visitor.do(200, 'POST', '/staff/auth/login', {
        email: admin.email,
        password: PASSWORD,
      });
      const code = codeFor(admin.secret);
      return (await admin.visitor.ask('POST', '/staff/auth/2fa', { code })).status === 200;
    },
    70_000,
  );
  await it.approve(admin, id.video, target);
  const page = await people
    .visitor()
    .do<{ files: { kind: string }[] }>(200, 'GET', `/complaints/${id.video}`);
  expect(page.files.map(({ kind }) => kind)).toEqual(['VIDEO']);
});

test('AC-06 STF-06: (b) the complaint of the blocked executor is in the queue again', async () => {
  await until('the complaint is released', async () => {
    const [row] = await rows<{ status: string; assignee: string | null }>(
      'complaint',
      'SELECT status, assignee_id AS assignee FROM complaint WHERE id = $1',
      [id.held],
    );
    return row?.status === 'OPEN' && row.assignee === null;
  });
  const { status } = await people
    .visitor()
    .ask('POST', '/staff/auth/login', { email: blocked.email, password: PASSWORD });
  expect(status).toBeGreaterThanOrEqual(400);
  expect(status).toBeLessThan(500);
});

test('AC-06 CMP-02: (c) the lost photo has failed, and its author sees this on a valid complaint', async () => {
  expect(await mediaStatus(target, file.photo)).toBe('FAILED');
  const author = people.visitor();
  await author.do(200, 'POST', '/auth/login', { email: b.email, password: PASSWORD });
  const page = await author.do<{
    status: string;
    files: { status: string }[];
    failedFiles: unknown;
  }>(200, 'GET', `/me/complaints/${id.photo}`);
  expect(page.status).toBe('OPEN');
  expect(page.failedFiles).toBeTruthy();
});

test('AC-06 invariant 7: (d) events that were applied before change nothing a second time', async () => {
  expect(await facts(target, [id.young, id.old, id.missed])).toEqual(untouched);
});

test('AC-07 NOT-07: exactly two of the saved emails are sent', async () => {
  // A later email has arrived and nothing waits, so nothing else is on its way.
  const marker = await people.resident('marker');
  await until(
    'nothing waits',
    async () => {
      const waiting = await Promise.all([
        rows('notification', `SELECT 1 FROM complaint_delivery WHERE status = 'PENDING'`),
        rows('notification', `SELECT 1 FROM complaint_notice WHERE status = 'PENDING'`),
        rows('notification', `SELECT 1 FROM delivery WHERE status = 'PENDING'`),
        rows('complaint', 'SELECT 1 FROM outbox WHERE published_at IS NULL'),
        rows('identity', 'SELECT 1 FROM outbox WHERE published_at IS NULL'),
      ]);
      return waiting.flat().length === 0;
    },
    60_000,
  );
  const ofMarker = (await it.mail.to(marker.email)).length;
  expect(ofMarker).toBeGreaterThan(0);
  expect((await it.mail.count()) - sentBefore - ofMarker).toBe(2);
  const closings = await rows(
    'notification',
    `SELECT n.complaint_id AS id, d.status FROM complaint_delivery d JOIN complaint_notice n USING (event_id)
     WHERE n.kind = 'closed' AND d.status = 'SENT'`,
  );
  expect(closings).toHaveLength(2);
  expect(closings).toEqual(
    expect.arrayContaining([
      { id: id.young, status: 'SENT' },
      { id: id.missed, status: 'SENT' },
    ]),
  );
  expect(result.output).toContain(
    'Emails older than 24 hours: 1 waiting ones cancelled, 1 events will not be sent',
  );
});

test('AC-04 PRV-07: (a) the address can be registered again', async () => {
  const visitor = people.visitor();
  const before = (await it.mail.to(a.email)).length;
  await visitor.do(202, 'POST', '/auth/register', {
    email: a.email,
    password: PASSWORD,
    locale: 'uk',
  });
  const token = await it.mail.token(a.email, before + 1);
  await visitor.do(200, 'POST', '/auth/email/confirm', { token, password: PASSWORD });
  await visitor.do(200, 'POST', '/auth/login', { email: a.email, password: PASSWORD });
  const me = await visitor.do<{ id: string }>(200, 'GET', '/me');
  expect(me.id).not.toBe(a.id);
});
