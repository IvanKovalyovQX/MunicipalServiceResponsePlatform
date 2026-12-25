import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { CITY_B, executor, Harness, HOUR, problem, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test('AC-49 DF-07 DF-11: attaching, and the same call again at any later time', async () => {
  const actor = resident();
  const [ready, processing] = [await h.seed(actor), await h.seed(actor, { status: 'PROCESSING' })];
  const ids = [ready, processing];
  const complaintId = randomUUID();
  const expectAttached = async (mediaIds: string[]) => {
    const { status, body } = await service.attach(actor, mediaIds, complaintId);
    expect(status).toBe(200);
    expect(body.items.map(({ id }) => id)).toEqual(mediaIds);
    for (const { attachment } of body.items) {
      expect(attachment).toEqual({ complaintId, purpose: 'REPORT' });
    }
  };
  await expectAttached(ids);
  const saved = async () => Promise.all(ids.map((id) => h.row(id)));
  let before = await saved();
  const own = (await service.get(actor, ready)).body;
  expect(own).toMatchObject({ status: 'READY', attached: true });
  expect(own).not.toHaveProperty('expiresAt');
  expect(own).not.toHaveProperty('preview');

  await expectAttached(ids);
  await expectAttached([processing]);
  expect(await saved()).toEqual(before);

  for (const id of ids) await h.set(id, 'created_at', new Date(Date.now() - 30 * HOUR));
  await h.rows(`UPDATE media SET status = 'FAILED', reason = 'DAMAGED' WHERE id = $1`, [
    processing,
  ]);
  before = await saved();
  await expectAttached(ids);
  expect(await saved()).toEqual(before);

  await h.rows('UPDATE media SET owner_id = NULL WHERE owner_id = $1', [actor.accountId]);
  before = await saved();
  await expectAttached(ids);
  expect(await saved()).toEqual(before);
});

describe('AC-50 DF-07 DF-10 LIF-06: one refused file stops them all', () => {
  const actor = resident();
  const past = () => new Date(Date.now() - 1000);
  test.each<[string, number, () => Promise<string>]>([
    ['an unknown ID', 404, () => Promise.resolve(randomUUID())],
    [
      'a removed file',
      404,
      async () => {
        const id = await h.seed(actor);
        await service.remove(actor, id);
        return id;
      },
    ],
    ['a file that expired a second ago', 404, () => h.seed(actor, { expiresAt: past() })],
    ['a file of somebody else', 404, () => h.seed(resident())],
    ['a file that was not uploaded', 409, () => h.seed(actor, { status: 'UPLOADING' })],
    ['a failed file', 409, () => h.seed(actor, { status: 'FAILED' })],
    ['a file for another city', 409, () => h.seed(actor, { cityId: CITY_B })],
    [
      'a file of another complaint',
      409,
      async () => {
        const id = await h.seed(actor);
        await service.attach(actor, [id], randomUUID());
        return id;
      },
    ],
  ])('%s: %i', async (_name, status, make) => {
    const good = await h.seed(actor);
    const bad = await make();
    const complaintId = randomUUID();
    for (const [ids, position] of [
      [[good, bad], 1],
      [[bad, good], 0],
    ] as const) {
      const answer = await service.attach(actor, [...ids], complaintId);
      expect(answer.status).toBe(status);
      expect(problem(answer)).toMatchObject({
        code: status === 404 ? 'NOT_FOUND' : 'CONFLICT',
        detail: `mediaIds[${position}]`,
      });
    }
    expect(await h.row(good)).toMatchObject({ complaint_id: null });
    expect(await h.rows('SELECT 1 FROM media WHERE complaint_id = $1', [complaintId])).toEqual([]);
  });
});

test('AC-51 LIF-05 LIF-06: evidence belongs to one closure of one complaint', async () => {
  const [staff, actor] = [executor(), resident()];
  const [evidence, photo] = [await h.seed(staff), await h.seed(actor)];
  const complaintId = randomUUID();
  expect((await service.attach(staff, [evidence], complaintId)).status).toBe(200);
  const before = [await h.row(evidence), await h.row(photo)];
  const statuses = [
    await service.attach(staff, [evidence], complaintId, { resolutionNo: 2 }),
    await service.attach(staff, [evidence], randomUUID()),
    await service.attach(staff, [evidence], complaintId, {
      ...{ purpose: 'REPORT', resolutionNo: undefined },
    }),
    await service.attach(actor, [photo], complaintId, { purpose: 'EVIDENCE', resolutionNo: 1 }),
    await service.attach(actor, [photo], complaintId, { resolutionNo: 1 }),
    await service.attach(staff, [evidence], complaintId, { resolutionNo: undefined }),
  ].map(({ status }) => status);
  expect(statuses).toEqual([409, 409, 400, 400, 400, 400]);
  expect([await h.row(evidence), await h.row(photo)]).toEqual(before);
});

test('DF-07: bad lists of files', async () => {
  const actor = resident();
  const id = randomUUID();
  const many = Array.from({ length: 31 }, () => randomUUID());
  for (const ids of [[], [id, id], [id, id.toUpperCase()], ['x'], many]) {
    expect((await service.attach(actor, ids, randomUUID())).status).toBe(400);
  }
});

test('AC-52 DF-07: two complaints at the same moment, 20 times', async () => {
  const actor = resident();
  for (let round = 0; round < 20; round++) {
    const id = await h.seed(actor);
    const complaints = [randomUUID(), randomUUID()];
    const answers = await Promise.all(complaints.map((it) => service.attach(actor, [id], it)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const winner = complaints[answers.findIndex(({ status }) => status === 200)];
    expect(await h.row(id)).toMatchObject({ complaint_id: winner });
  }
});
