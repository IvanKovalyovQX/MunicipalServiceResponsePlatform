import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  controller,
  DISTRICT,
  Harness,
  K,
  KE,
  platformAdmin,
  TEXT,
  type Instance,
} from '../../harness.ts';
import { entries, Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-14 LIF-10 DF-5 C-5: decisions are in the history, and other repeats still work', async () => {
  const { pa, ex1 } = given;
  h.identity.names.set(pa.accountId, 'Admin First');
  const { id, f1, f2 } = await given.c();
  const moved = await given.w();
  const move = (categoryId: string) => ({ categoryId, districtId: DISTRICT, comment: 'x' });
  const first = { version: 1, ...move(KE) };
  const second = { version: 2, ...move(K) };
  const sent = [
    await service.act(pa, moved.id, 'transfer', first),
    await service.act(pa, moved.id, 'transfer', second),
  ];
  const decision = [
    {
      text: 'HIDE',
      files: [
        { id: moved.f1, hidden: false },
        { id: moved.f2, hidden: true },
      ],
    },
    { text: 'SHOW' },
  ];
  for (const body of decision) await h.decided(service, pa, moved.id, body);

  const decided = [
    [
      { target: 'TEXT', from: 'NOT_DECIDED', to: 'HIDDEN' },
      { target: 'FILE', fileId: moved.f1, from: 'NOT_DECIDED', to: 'SHOWN' },
      { target: 'FILE', fileId: moved.f2, from: 'NOT_DECIDED', to: 'HIDDEN' },
    ],
    [{ target: 'TEXT', from: 'HIDDEN', to: 'SHOWN' }],
  ];
  for (const reader of [ex1, controller(), pa, platformAdmin()]) {
    const { status, body } = await service.card(reader, moved.id);
    expect(status, reader.role).toBe(200);
    const log = entries(body, 'moderate');
    expect(log.map(({ changes }) => changes)).toEqual(decided);
    for (const entry of log) {
      expect(entry).toMatchObject({ actor: 'STAFF', name: 'Admin First' });
      expect([entry.fromStatus, entry.toStatus]).toEqual(['OPEN', 'OPEN']);
      expect(Date.parse(entry.at)).toBeGreaterThan(Date.now() - 60_000);
      expect(entry.comment).toBeUndefined();
    }
    expect(JSON.stringify(body.log)).not.toContain(TEXT);
  }

  // The evidence of another complaint, with the comment of its admin.
  const e1 = (await h.filesOf(id)).map((it) => it.media_id).find((it) => it !== f1 && it !== f2);
  const hide = { files: [{ id: e1, hidden: true }], comment: 'why' };
  await h.decided(service, pa, id, hide);
  expect(entries((await service.card(ex1, id)).body, 'moderate')).toMatchObject([
    { comment: 'why', changes: [{ target: 'EVIDENCE', from: 'SHOWN', to: 'HIDDEN' }] },
  ]);

  const before = await h.trace(moved.id);
  expect(await service.act(pa, moved.id, 'transfer', first)).toEqual(sent[0]);
  expect(await service.act(pa, moved.id, 'transfer', second)).toEqual(sent[1]);
  expect(await h.trace(moved.id)).toEqual(before);
  expect(before.events.map(({ type }) => type)).toEqual([
    'complaint.created.v1',
    'complaint.transferred.v1',
    'complaint.transferred.v1',
  ]);
  for (const { payload } of before.log.filter(({ action }) => action === 'moderate')) {
    expect(payload).not.toHaveProperty('version');
  }
});
