import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
  CITY_B,
  controller,
  Harness,
  K,
  O1,
  platformAdmin,
  portalAdmin,
  resident,
  staff,
  TEXT,
  UNIT,
  UNIT_B,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

test('AC-11 PRT-03 PRV-03: the card holds everything but the author', async () => {
  const [r1, r2, r3] = [resident(), resident(), resident()];
  const id = await h.complaint(service, r1);
  for (const reader of [r2, r3]) await service.subscribe(reader, id);
  const actionsOf = [
    [staff(), ['take', 'transfer', 'reject']],
    [controller(), []],
    [portalAdmin(), ['transfer', 'reject']],
    [platformAdmin(), []],
  ] as const;
  for (const [actor, actions] of actionsOf) {
    const { status, body } = await service.card(actor, id);
    expect(status, actor.role).toBe(200);
    expect(body).toMatchObject({
      ...{ id, version: 1, status: 'OPEN', isPriority: false, assigned: 'NONE', objectId: O1 },
      ...{ category: { id: K }, unit: { id: UNIT, name: { en: 'Roads, west' }, active: true } },
      ...{ description: TEXT, moderationStatus: 'PENDING', subscriberCount: 2, evidence: [] },
      ...{ filesUnavailable: false, namesUnavailable: false, unitsUnavailable: false },
      log: [{ action: 'submit', actor: 'RESIDENT', toStatus: 'OPEN' }],
    });
    expect(body.log).toHaveLength(1);
    expect(body.actions).toEqual(actions);
    expect(body.assignee).toBeUndefined();
    expect(Date.parse(body.dueAt) - Date.parse(body.createdAt)).toBe(336 * 3_600_000);
    const text = JSON.stringify(body);
    for (const { accountId } of [r1, r2, r3]) expect(text).not.toContain(accountId);
    const [photo] = body.files;
    if (photo?.status !== 'READY') throw new Error('The photo is not shown');
    expect((await fetch(photo.file?.url ?? '')).status).toBe(200);
  }
});

test('AC-12 LIF-10 D-08: the history names staff, with comments and changes', async () => {
  const [ex1, ex2, pa] = [staff(), staff(), portalAdmin()];
  h.identity.names.set(ex1.accountId, 'Олена Перша').set(ex2.accountId, 'Ivan Second');
  h.identity.names.set(pa.accountId, 'Admin Third');
  const id = await h.taken(service, ex1);
  await h.done(service, ex1, id, 'release', { comment: ' not mine ' });
  await h.done(service, ex2, id, 'take');
  await h.done(service, pa, id, 'release', { comment: 'waited too long' });
  h.identity.asked.length = 0;
  const { body } = await service.card(controller(), id);
  const times = body.log.map((entry) => entry.at);
  expect(times).toEqual([...times].sort());
  expect(body.log.map((entry) => ({ ...entry, at: undefined }))).toEqual([
    { action: 'submit', actor: 'RESIDENT', toStatus: 'OPEN' },
    ...[
      { action: 'take', name: 'Олена Перша', fromStatus: 'OPEN', toStatus: 'IN_PROGRESS' },
      { action: 'release', name: 'Олена Перша', fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
      { action: 'take', name: 'Ivan Second', fromStatus: 'OPEN', toStatus: 'IN_PROGRESS' },
      { action: 'return', name: 'Admin Third', fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
    ].map((entry, index) => ({
      ...{ ...entry, actor: 'STAFF' },
      ...(index === 1 && { comment: 'not mine' }),
      ...(index === 3 && { comment: 'waited too long' }),
    })),
  ]);
  // Each person once, and nobody else.
  expect(h.identity.asked.map((ids) => [...ids].sort())).toEqual([
    [ex1.accountId, ex2.accountId, pa.accountId].sort(),
  ]);
  expect(h.identity.lastToken).toBe(h.settings.identityToken);
});

test('AC-03 T-8: outside the units or the city a complaint looks unknown', async () => {
  const id = await h.complaint(service, resident());
  const strangers = [
    staff({ unitIds: [UNIT_E] }),
    staff({ cityId: CITY_B, unitIds: [UNIT_B] }),
    portalAdmin({ cityId: CITY_B }),
    controller({ cityId: CITY_B }),
  ];
  const calls = media.calls.length;
  for (const stranger of strangers) {
    const answers = await Promise.all(
      [id, O1].map(async (it) => {
        const { status, body } = await service.card(stranger, it);
        return { status, body: { ...body, correlationId: null } };
      }),
    );
    expect(answers[0]?.status).toBe(404);
    expect(answers[0]).toEqual(answers[1]);
  }
  // No link is made for somebody who may not see the file.
  expect(media.calls).toHaveLength(calls);
  expect((await service.card(staff(), 'abc')).status).toBe(400);
});

test('spec 4.6: a resolved card shows evidence and comment, a rejected one its reason', async () => {
  const pa = portalAdmin();
  const closed = await h.complaint(service, resident());
  await h.close(closed, undefined, 'Полагоджено');
  const { body } = await service.card(pa, closed);
  expect(body).toMatchObject({ status: 'CLOSED', closingComment: 'Полагоджено', actions: [] });
  expect(body.evidence).toHaveLength(1);
  expect(body.closedAt).toBeDefined();
  expect(body.log.at(-1)).toMatchObject({ action: 'close', evidenceCount: 1 });

  const rejected = await h.complaint(service, resident());
  const reject = { reason: 'DUPLICATE', comment: 'Same as another' };
  await h.done(service, pa, rejected, 'reject', reject);
  const card = (await service.card(pa, rejected)).body;
  const reason = { code: 'DUPLICATE', name: { uk: 'Дублікат', en: 'Duplicate' } };
  expect(card.rejection).toEqual({ reason, comment: 'Same as another' });
  expect(card.log.at(-1)).toMatchObject({ action: 'reject', reason, comment: 'Same as another' });
});

test('spec 4.6: the card shows one moment, not an action that arrives while it is read', async () => {
  const id = await h.complaint(service, resident());
  const client = await h.pool.connect();
  await client.query('BEGIN');
  await client.query('LOCK TABLE complaint_log IN ACCESS EXCLUSIVE MODE');
  const reading = service.card(portalAdmin(), id);
  // The complaint has been read, and its history has to wait.
  await vi.waitUntil(async () => {
    const [row] = await h.rows<{ n: number }>(
      `SELECT count(*)::int AS n FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    return row?.n === 1;
  });
  await client.query(
    `INSERT INTO complaint_log
       (complaint_id, actor_type, actor_id, action, from_status, to_status, payload, created_at)
     VALUES ($1, 'STAFF', gen_random_uuid(), 'take', 'OPEN', 'IN_PROGRESS', '{}', now())`,
    [id],
  );
  await client.query('COMMIT');
  client.release();
  const { status, body } = await reading;
  expect(status).toBe(200);
  expect([body.status, body.log.map(({ action }) => action)]).toEqual(['OPEN', ['submit']]);
});
