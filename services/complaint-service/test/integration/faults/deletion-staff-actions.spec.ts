import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { StaffAction } from '../../../src/domain/staff-access.ts';
import { DISTRICT, event, Harness, KE, resident, staff, TEXT, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  service = await h.running();
});
afterAll(() => h.end());

const actions: [StaffAction, boolean, object][] = [
  ['take', false, {}],
  ['release', true, {}],
  ['transfer', false, { categoryId: KE, districtId: DISTRICT, comment: 'x' }],
  ['reject', true, { reason: 'SPAM', comment: 'x' }],
  ['close', true, {}],
];
const cases = actions.flatMap(([action, isTaken, body]) =>
  (['deletion', 'action'] as const).map((first) => ({ action, isTaken, body, first })),
);

test.each(cases)(
  'AC-64 PRV-07: the author deletes the account during "$action", $first first',
  async ({ action, isTaken, body, first }) => {
    const r1 = resident();
    const id = await h.complaint(service, r1);
    if (isTaken) await h.done(service, ex1, id, 'take');
    const evidence = action === 'close' ? { evidenceMediaIds: [await h.photo(ex1)] } : {};
    const wish = { version: await h.version(id), ...body, ...evidence };
    const deleted = event('citizen.deleted.v1', { citizenId: r1.accountId });
    const erase = () => h.publish(deleted, 'complaint.accounts');
    const act = () => service.act(ex1, id, action, wish);

    const row = await h.hold(id);
    if (first === 'deletion') await erase();
    let sent = first === 'action' ? act() : undefined;
    await row.waiting(1);
    if (first === 'action') await erase();
    sent ??= act();
    await row.waiting(2);
    await row.release();
    expect((await sent).status).toBe(200);
    await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 20_000 });

    expect(await h.placesOf(r1)).toEqual([]);
    const { complaint, log } = await h.trace(id);
    expect(complaint).toMatchObject({ author_id: null, description: TEXT });
    expect(log.at(-1)?.action).toBe(action);
    expect((await h.filesOf(id)).length).toBe(action === 'close' ? 2 : 1);
  },
);
