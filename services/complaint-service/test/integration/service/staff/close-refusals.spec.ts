import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  Harness,
  K,
  O1,
  platformAdmin,
  portalAdmin,
  problem,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
beforeAll(async () => {
  // Nothing scans, so files stay in processing.
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: 1 } } });
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-29 LIF-06 invariant 1: nothing is resolved without processed evidence', async () => {
  const id = await h.taken(service, ex1);
  const seed = (status: 'READY' | 'PROCESSING' | 'UPLOADING' | 'FAILED') =>
    h.photo(ex1, { status });
  const [ready, processing] = [await seed('READY'), await seed('PROCESSING')];
  const [uploading, failed] = [await seed('UPLOADING'), await seed('FAILED')];
  const before = await h.trace(id);
  const at = (position: number, reason: string) => [
    { field: `evidenceMediaIds[${position}]`, reason },
  ];
  for (const [evidenceMediaIds, errors] of [
    [[], undefined],
    [[processing], at(0, 'FILE_PROCESSING')],
    [[ready, processing], at(1, 'FILE_PROCESSING')],
    [[ready, uploading], at(1, 'FILE_UPLOADING')],
    [[ready, failed], at(1, 'FILE_FAILED')],
    [
      [failed, uploading],
      [...at(0, 'FILE_FAILED'), ...at(1, 'FILE_UPLOADING')],
    ],
  ] as const) {
    const reply = await h.act(service, ex1, id, 'close', { evidenceMediaIds });
    expect([reply.status, problem(reply).code]).toEqual([422, 'EVIDENCE_REQUIRED']);
    expect(problem(reply).errors ?? []).toEqual(errors ?? []);
    for (const actor of [portalAdmin(), platformAdmin()]) {
      const other = await h.act(service, actor, id, 'close', { evidenceMediaIds });
      expect(other.status).toBe(403);
    }
  }
  expect(await h.trace(id)).toEqual(before);
  expect(await h.attempts()).toEqual([]);
  expect((await h.mediaRow(ready)).complaint_id).toBeNull();
});

test('AC-30 ROLE-02 CMP-03: only own, free files within the limits prove anything', async () => {
  const id = await h.taken(service, ex1);
  const good = await h.photo(ex1);
  const used = await h.photo(ex1);
  const other = await h.taken(service, ex1);
  await h.done(service, ex1, other, 'close', { evidenceMediaIds: [used] });
  const removed = await h.photo(ex1);
  expect((await h.mediaService.remove(ex1, removed)).status).toBe(204);
  // An account ID means a person only together with its side.
  const sameId = { ...resident(), accountId: ex1.accountId };
  const bad = {
    colleague: await h.photo(staff()),
    resident: await h.photo(resident()),
    residentWithTheSameId: await h.photo(sameId),
    ...{ removed, used, unknown: O1 },
  };
  const before = await h.trace(id);
  for (const [name, file] of Object.entries(bad)) {
    const reply = await h.act(service, ex1, id, 'close', { evidenceMediaIds: [good, file] });
    expect([reply.status, problem(reply).errors], name).toEqual([
      ...[404, [{ field: 'evidenceMediaIds[1]', reason: 'FILE_UNAVAILABLE' }]],
    ]);
  }
  const six = await Promise.all(Array.from({ length: 6 }, () => h.photo(ex1)));
  const many = await h.act(service, ex1, id, 'close', { evidenceMediaIds: six });
  expect([many.status, problem(many).code]).toEqual([422, 'MEDIA_LIMIT_EXCEEDED']);
  for (const evidenceMediaIds of [[good, good], undefined, 'x', [good, 'x'], Array(31).fill(K)]) {
    expect((await h.act(service, ex1, id, 'close', { evidenceMediaIds })).status).toBe(400);
  }
  expect(await h.trace(id)).toEqual(before);
  for (const file of [good, ...six]) expect((await h.mediaRow(file)).complaint_id).toBeNull();
});

test('AC-28 LIF-05 PRV-06 HIS-04: evidence is public, and the comment is for the author', async () => {
  const r1 = resident();
  const id = await h.complaint(service, r1);
  await h.done(service, ex1, id, 'take');
  const photos = [await h.photo(ex1), await h.photo(ex1)];
  const body = { evidenceMediaIds: photos, comment: ' Полагоджено ' };
  const reply = await h.act(service, ex1, id, 'close', body);
  expect(reply).toMatchObject({ status: 200, body: { id, status: 'CLOSED', version: 3 } });

  const { complaint, events, log } = await h.trace(id);
  expect(complaint).toMatchObject({ assignee_id: ex1.accountId, resolution_no: 1 });
  expect(log.at(-1)?.payload).toEqual({
    ...{ resolutionNo: 1, evidenceMediaIds: photos, comment: 'Полагоджено', version: 3 },
  });
  const time = (name: string) => (complaint[name] as Date).toISOString();
  expect(events.at(-1)).toEqual({
    type: 'complaint.closed.v1',
    payload: {
      ...{ complaintId: id, cityId: complaint.city_id, districtId: complaint.district_id },
      ...{ categoryId: K, unitId: UNIT, version: 3, resolutionNo: 1 },
      ...{ slaStartedAt: time('sla_started_at'), dueAt: time('due_at') },
      closedAt: time('closed_at'),
    },
  });
  const [own, open] = [(await service.ownPage(r1, id)).body, (await service.page(id)).body];
  expect(own.closingComment).toBe('Полагоджено');
  expect(JSON.stringify(open)).not.toContain('Полагоджено');
  for (const { evidence } of [own, open]) {
    expect(evidence).toHaveLength(2);
    for (const [index, photo] of photos.entries()) {
      expect(evidence[index]?.file?.url).toContain(photo);
    }
  }
  for (const photo of photos) {
    expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: id, purpose: 'EVIDENCE' });
  }
  expect(await h.attempts()).toEqual([]);
});
