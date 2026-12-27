import { createHash, randomBytes } from 'node:crypto';
import { photo, video } from 'media-service/test-files';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  codeFor,
  PASSWORD,
  People,
  type Person,
  type StaffPerson,
  type Visitor,
} from '../support/client.ts';
import { until } from '../support/containers.ts';
import { CITY, Scenario, sqlOf } from '../support/scenario.ts';
import type { Result } from '../support/run.ts';
import type { Side } from '../support/system.ts';

let it: Scenario;
let target: Side;
let people: People;
let set: string;
let refused: Result;
let result: Result;
let [a, b, third]: Person[] = [];
let executor: StaffPerson;
let half: Visitor;
let half2: Visitor;
const id: Record<'open' | 'closed' | 'approved' | 'expired', string> = {
  ...{ open: '', closed: '', approved: '', expired: '' },
};
const link = { reset: '', setPassword: '' };
const dueAt = new Date(Date.now() - 3_600_000);

interface File {
  readonly kind: string;
  readonly file?: { readonly url: string };
}
interface Page {
  readonly files: File[];
  readonly evidence: File[];
}
const hashOf = (bytes: ArrayBuffer) =>
  createHash('sha256').update(Buffer.from(bytes)).digest('hex');
const saved: Record<string, string> = {};

/** A full and a range request, as a player or a map makes them. */
async function read(url: string) {
  const full = await fetch(url);
  const bytes = await full.arrayBuffer();
  const part = await fetch(url, { headers: { range: 'bytes=2-9' } });
  return {
    ...{ status: full.status, type: full.headers.get('content-type') },
    cache: full.headers.get('cache-control'),
    ...{ sha256: hashOf(bytes), part: part.status },
    isPart: Buffer.from(await part.arrayBuffer()).equals(Buffer.from(bytes).subarray(2, 10)),
  };
}
const mapUrls = async ({ env }: Side) => {
  const visitor = new People(env, it.mail).visitor();
  const { items: cities } = await visitor.do<{ items: { id: string; tilesUrl: string }[] }>(
    ...([200, 'GET', '/cities'] as const),
  );
  const { items: districts } = await visitor.do<{ items: { tilesUrl: string }[] }>(
    ...([200, 'GET', `/cities/${CITY}/districts`] as const),
  );
  return [...cities, ...districts].map(({ tilesUrl }) => tilesUrl);
};
/** The evidence photo and the video of the closed complaint, by their signed links. */
async function filesOf({ env }: Side) {
  const page = await new People(env, it.mail)
    .visitor()
    .do<Page>(200, 'GET', `/complaints/${id.closed}`);
  const urlOf = (files: File[], kind: string) =>
    files.find((file) => file.kind === kind)?.file?.url ?? '';
  return { evidence: urlOf(page.evidence, 'PHOTO'), video: urlOf(page.files, 'VIDEO') };
}

beforeAll(async () => {
  // The source leaves the late complaint and the old file for the restored system.
  it = await Scenario.build({ COMPLAINT_OVERDUE_SECONDS: '600', MEDIA_CLEANUP_SECONDS: '3600' });
  a = await it.people.resident('backup-canary');
  b = await it.people.resident('stays');
  third = await it.people.resident('third');
  const files = [
    await it.people.file(b, await it.photo(), { cityId: CITY }),
    await it.people.file(b, await video({ name: 'work.mp4' }), { kind: 'VIDEO', cityId: CITY }),
  ];
  id.closed = (await it.complaint(b, 'A hole in front of the entrance', files)).id;
  await a.visitor.do(204, 'PUT', `/complaints/${id.closed}/subscription`);
  await it.approve(it.portal, id.closed);
  const unitIds = [await it.unitOf(id.closed)];
  executor = await it.people.staff(it.root, 'EXECUTOR', { cityId: CITY, unitIds });
  await it.people.act(executor, id.closed, 'take');
  const evidence = await it.people.file(executor, await photo('jpg', 320, 240), {});
  await it.people.act(executor, id.closed, 'close', { evidenceMediaIds: [evidence] });
  id.open = (await it.complaint(a, 'canary-text restore')).id;
  id.expired = await it.people.file(b, await it.photo(), { cityId: CITY });
  await it.sql('complaint', 'UPDATE complaint SET due_at = $2 WHERE id = $1', [id.open, dueAt]);
  await it.sql('complaint', `SELECT setval('complaint_number', 100007)`);
  await it.sql('media', `UPDATE media SET expires_at = now() - interval '1 hour' WHERE id = $1`, [
    id.expired,
  ]);
  for (const url of await mapUrls(it.source)) {
    saved[new URL(url).pathname.replace(/^\/src-/, '')] = (await read(url)).sha256;
  }
  const { evidence: photoUrl, video: videoUrl } = await filesOf(it.source);
  saved.evidence = (await read(photoUrl)).sha256;
  saved.video = (await read(videoUrl)).sha256;

  // An approved person who has not chosen a password yet.
  id.approved = `approved-${randomBytes(4).toString('hex')}@example.test`;
  const wish = {
    name: 'New Person',
    email: id.approved,
    cityId: CITY,
    role: 'PORTAL_ADMIN',
    locale: 'uk',
  };
  await it.people.visitor().do(202, 'POST', '/staff/access-requests', wish);
  const requests = await it.people.all<{ id: string; email: string }>(
    it.root.visitor,
    '/staff/access-requests',
  );
  const request = requests.find(({ email }) => email === id.approved)?.id;
  await it.root.visitor.do(200, 'POST', `/staff/access-requests/${request}/decision`, {
    decision: 'APPROVE',
  });
  link.setPassword = await it.mail.token(id.approved);
  const emails = (await it.mail.to(b.email)).length;
  await b.visitor.do(202, 'POST', '/auth/password/forgot', { email: b.email });
  link.reset = await it.mail.token(b.email, emails + 1);
  await it.cutMail();
  await third.visitor.do(202, 'POST', '/auth/password/forgot', { email: third.email });
  await until('an email that waits', async () => {
    const rows = await it.sql('notification', `SELECT 1 FROM delivery WHERE status = 'PENDING'`);
    return rows.length === 1;
  });
  half = await it.people.halfSignedIn(it.root.email);
  half2 = await it.people.halfSignedIn(it.root.email);
  // All of this works now, so a refusal later proves something.
  await b.visitor.do(200, 'GET', '/me');
  await executor.visitor.do(200, 'GET', '/staff/me');

  set = await it.backup();
  refused = await it.restore(it.source, set);
  const code = codeFor(it.root.secret, Date.now() + 30_000);
  await half2.do(200, 'POST', '/staff/auth/2fa', { code });
  await it.loseSource();
  target = await it.target('dst');
  people = new People(target.env, it.mail);
  result = await it.restore(target, set);
  if (result.code === 0) await target.processes.startAll();
}, 600_000);
afterAll(() => it?.close());

const rows = <T extends object>(...args: Parameters<ReturnType<typeof sqlOf>>) =>
  sqlOf(target)<T>(...args);

test('AC-02 D-15: (c) a restore into the running platform names every sign of it', () => {
  const { API_GATEWAY_PORT, COMPLAINT_SERVICE_PORT } = it.source.env;
  expect(refused.output).toMatch(/^Refused: the platform is running \(/m);
  for (const sign of [
    ...['connections to src_complaint', 'consumers on notification.events'],
    ...[`port ${COMPLAINT_SERVICE_PORT}`, `port ${API_GATEWAY_PORT}`],
  ]) {
    expect(refused.output).toContain(sign);
  }
  expect(refused.code).toBe(2);
});

test('AC-01: the platform is restored and starts', () => {
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain(`pnpm backup:verify --set ${set}`);
});

test('AC-01 D-15: the whole map answers without any credential, with the same bytes', async () => {
  const urls = await mapUrls(target);
  expect(urls.length).toBeGreaterThan(1);
  for (const url of urls) {
    expect(await read(url)).toEqual({
      ...{ status: 200, type: 'application/vnd.pmtiles', part: 206, isPart: true },
      cache: 'public, max-age=31536000, immutable',
      sha256: saved[new URL(url).pathname.replace(/^\/dst-/, '')],
    });
  }
});

async function expectFiles(): Promise<void> {
  const { evidence, video: clip } = await filesOf(target);
  const good = { status: 200, part: 206, isPart: true };
  expect(await read(evidence)).toMatchObject({
    ...{ ...good, type: 'image/jpeg', sha256: saved.evidence },
  });
  expect(await read(clip)).toMatchObject({ ...good, type: 'video/mp4', sha256: saved.video });
  for (const url of [evidence, clip]) {
    const { origin, pathname } = new URL(url);
    expect((await fetch(origin + pathname)).status).toBe(403);
  }
}
test('AC-01 invariant 1: evidence and video answer by their links only, also after a clean-up of files', async () => {
  expect(saved.evidence).not.toBe(saved.video);
  await until(
    'the old file is removed',
    async () => {
      const [row] = await rows<{ gone: boolean }>(
        ...([
          'media',
          'SELECT deleted_at IS NOT NULL AS gone FROM media WHERE id = $1',
          [id.expired],
        ] as const),
      );
      return row?.gone;
    },
    60_000,
  );
  await expectFiles();
});

test('AC-05 D-12: no session from before the restore works', async () => {
  const [open] = await rows<{ count: number }>(
    ...([
      'identity',
      'SELECT count(*)::int AS count FROM session WHERE revoked_at IS NULL',
    ] as const),
  );
  expect(open?.count).toBe(0);
  const [alive] = await rows<{ count: number }>(
    ...([
      'identity',
      'SELECT count(*)::int AS count FROM session WHERE account_id = ANY($1) AND expires_at > now()',
      [[b?.id, executor.id]],
    ] as const),
  );
  expect(alive?.count).toBeGreaterThanOrEqual(2);
  expect((await b?.visitor.at(target.env).ask('GET', '/me'))?.status).toBe(401);
  expect((await executor.visitor.at(target.env).ask('GET', '/staff/me')).status).toBe(401);
});

test('AC-05 D-12: a second step from before the restore is refused while it would still be valid', async () => {
  const [step] = await rows<{ alive: number }>(
    ...([
      'identity',
      'SELECT count(*)::int AS alive FROM auth_challenge WHERE staff_id = $1 AND expires_at > now()',
      [it.root.id],
    ] as const),
  );
  expect(step?.alive).toBeGreaterThanOrEqual(1);
  const code = codeFor(it.root.secret);
  const answer = await half.at(target.env).ask('POST', '/staff/auth/2fa', { code });
  expect(answer).toMatchObject({ status: 400, body: { code: 'TOKEN_INVALID' } });
});

test('AC-05 D-12: links from before the restore are refused while they would still be valid', async () => {
  const [requests] = await rows<{ alive: number }>(
    ...([
      'identity',
      'SELECT count(*)::int AS alive FROM email_request WHERE used_at IS NULL AND cancelled_at IS NOT NULL AND expires_at > now()',
    ] as const),
  );
  expect(requests?.alive).toBeGreaterThanOrEqual(2);
  for (const [path, token] of [
    ['/auth/password/reset', link.reset],
    ['/staff/auth/password/reset', link.setPassword],
  ] as const) {
    expect(token).not.toBe('');
    const body = { token, password: PASSWORD };
    const answer = await people.visitor().ask('POST', path, body);
    expect(answer, path).toMatchObject({ status: 400, body: { code: 'TOKEN_INVALID' } });
  }
});

/** A code can be used once, and one of these 30 seconds may be used already. */
const signIn = (person: StaffPerson, visitor: Visitor) =>
  until(
    'a sign-in with the code',
    async () => {
      await visitor.do(200, 'POST', '/staff/auth/login', {
        email: person.email,
        password: PASSWORD,
      });
      const code = codeFor(person.secret);
      return (await visitor.ask('POST', '/staff/auth/2fa', { code })).status === 200;
    },
    70_000,
  );

test('AC-05: the old password works, a new link works, and the email that waited is never sent', async () => {
  if (!b || !third) throw new Error('No residents');
  const old = (await it.mail.to(third.email)).length;
  const visitor = people.visitor();
  await visitor.do(200, 'POST', '/auth/login', { email: b.email, password: PASSWORD });
  const count = (await it.mail.to(b.email)).length;
  await visitor.do(202, 'POST', '/auth/password/forgot', { email: b.email });
  const token = await it.mail.token(b.email, count + 1);
  const password = 'Another-Harbor-2026';
  const answer = await people.visitor().ask('POST', '/auth/password/reset', { token, password });
  expect(answer.status).toBeLessThan(300);
  // An email asked for later has arrived, and nothing waits.
  await until(
    'nothing waits',
    async () => {
      const waiting = await rows('notification', `SELECT 1 FROM delivery WHERE status = 'PENDING'`);
      return waiting.length === 0;
    },
    120_000,
  );
  expect((await it.mail.to(third.email)).length).toBe(old);
});

test('AC-01 AC-08 DF-07: a new complaint gets the number 110008 and goes all the way to its closing email', async () => {
  if (!b) throw new Error('No resident');
  const author = { ...b, visitor: people.visitor() };
  const password = 'Another-Harbor-2026';
  await author.visitor.do(200, 'POST', '/auth/login', { email: b.email, password });
  const worker = { ...executor, visitor: people.visitor() };
  await signIn(executor, worker.visitor);
  const admin = { ...it.portal, visitor: people.visitor() };
  await signIn(it.portal, admin.visitor);

  const made = await it.complaint(author, 'The lamp does not work', undefined, people);
  expect(made.number).toBe(110_008);
  await until('the received email', async () => (await it.mail.to(author.email)).length > 0);
  await it.approve(admin, made.id, target);
  await people.act(worker, made.id, 'take');
  const evidence = await people.file(worker, await it.photo(), {});
  await people.act(worker, made.id, 'close', { evidenceMediaIds: [evidence] });
  const [closing] = await rows<{ id: string }>(
    ...([
      'complaint',
      `SELECT id FROM outbox WHERE type = 'complaint.closed.v1' AND payload ->> 'complaintId' = $1`,
      [made.id],
    ] as const),
  );
  expect(closing).toBeDefined();
  await until(
    'the closing email',
    async () => {
      const [sent] = await rows<{ count: number }>(
        ...([
          'notification',
          `SELECT count(*)::int AS count FROM complaint_delivery WHERE event_id = $1 AND status = 'SENT'`,
          [closing?.id],
        ] as const),
      );
      return (sent?.count ?? 0) > 0;
    },
    60_000,
  );
  const { status } = await people
    .visitor()
    .do<{ status: string }>(200, 'GET', `/complaints/${made.id}`);
  expect(status).toBe('CLOSED');
});

test('AC-08 SLA-02: a deadline that passed before the restore stays, and is marked once', async () => {
  await until('the overdue job', async () => {
    const [row] = await rows<{ marked: boolean }>(
      ...([
        'complaint',
        'SELECT is_priority AS marked FROM complaint WHERE id = $1',
        [id.open],
      ] as const),
    );
    return row?.marked;
  });
  const [row] = await rows<{ due: Date; entries: number }>(
    ...([
      'complaint',
      `SELECT due_at AS due, (SELECT count(*)::int FROM complaint_log WHERE complaint_id = $1 AND action = 'overdue') AS entries FROM complaint WHERE id = $1`,
      [id.open],
    ] as const),
  );
  expect(row).toEqual({ due: dueAt, entries: 1 });
});

test('AC-03 P-1: (e) with a lost 2FA key old codes are refused cleanly until the admin sets up a new one', async () => {
  await target.processes.stopAll();
  const totp = { key: randomBytes(32).toString('base64url'), id: '1' };
  const other = await it.target('lost', totp);
  const { code, output } = await it.restore(other, set, '--lost-2fa-key');
  expect(code, output).toBe(0);
  await other.processes.startAll(['geo', 'catalog', 'identity', 'gateway']);
  const there = new People(other.env, it.mail);
  for (const at of [Date.now(), Date.now() + 30_000]) {
    const visitor = await there.halfSignedIn(it.root.email);
    const wrong = await visitor.ask('POST', '/staff/auth/2fa', {
      code: codeFor(it.root.secret, at),
    });
    expect(wrong.status, JSON.stringify(wrong.body)).toBe(401);
  }
  const reset = 'services/identity-service/src/cli/reset-admin-2fa.ts';
  await other.processes.command(reset, ['--email', it.root.email]);
  const again = await there.enrol(it.root.email);
  expect(again.secret).not.toBe(it.root.secret);
  await again.visitor.do(200, 'GET', '/staff/me');
});
