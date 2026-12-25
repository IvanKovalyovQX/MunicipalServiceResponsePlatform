import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
  CITY_B,
  controller,
  Harness,
  KE,
  resident,
  staff,
  UNIT,
  UNIT_2,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.running();
});
afterAll(() => h.end());

const deliver = async (message: ReturnType<Harness['access']>) => {
  await h.publish(message);
  await vi.waitUntil(() => h.isProcessed(message.eventId), { timeout: 20_000 });
};
/** One complaint in each of two units. */
const twoOf = async (person: ReturnType<typeof staff>) => [
  await h.taken(service, person),
  await h.taken(service, person, { categoryId: KE }),
];
const statusOf = async (id: string) => (await h.trace(id)).complaint.status;

test('AC-38 STF-06: a blocked person holds nothing, and what is resolved stays', async () => {
  const [ex1, ex2] = [staff({ unitIds: [UNIT, UNIT_E] }), staff()];
  const own = await twoOf(ex1);
  const resolved = await h.taken(service, ex1);
  await h.done(service, ex1, resolved, 'close', { evidenceMediaIds: [await h.photo(ex1)] });
  const others = await h.taken(service, ex2);
  const kept = [await h.trace(resolved), await h.trace(others)];
  await deliver(h.access(ex1, { revision: 2, active: false }));
  for (const id of own) {
    const { complaint, log, events } = await h.trace(id);
    expect(complaint).toMatchObject({ status: 'OPEN', assignee_id: null, assignee_revision: null });
    expect(log).toHaveLength(3);
    expect(log.at(-1)).toMatchObject({
      ...{ action: 'release', actor_type: 'SYSTEM', actor_id: null },
      payload: { cause: 'BLOCKED' },
    });
    expect(events.slice(2).map(({ type }) => type)).toEqual(['complaint.released.v1']);
    // The history tells why, and nobody is named for it.
    const entry = (await service.card(controller(), id)).body.log.at(-1);
    expect(entry).toMatchObject({ actor: 'SYSTEM', cause: 'BLOCKED' });
    expect(entry?.name).toBeUndefined();
  }
  expect([await h.trace(resolved), await h.trace(others)]).toEqual(kept);
});

const changes: [string, Parameters<Harness['access']>[1], string[]][] = [
  ['loses one unit', { unitIds: [UNIT] }, ['IN_PROGRESS', 'OPEN']],
  ['has another unit', { unitIds: [UNIT_2] }, ['OPEN', 'OPEN']],
  ['becomes a controller', { role: 'CONTROLLER', unitIds: [] }, ['OPEN', 'OPEN']],
  ['moves to city B', { cityId: CITY_B }, ['OPEN', 'OPEN']],
  ['gets one unit more', { unitIds: [UNIT, UNIT_E, UNIT_2] }, ['IN_PROGRESS', 'IN_PROGRESS']],
  ['keeps everything', {}, ['IN_PROGRESS', 'IN_PROGRESS']],
];
test.each(changes)('AC-39 AC-40 STF-06 D-02: an executor who %s', async (_name, over, expected) => {
  const person = staff({ unitIds: [UNIT, UNIT_E] });
  const ids = await twoOf(person);
  await deliver(h.access(person, { revision: 2, ...over }));
  expect(await Promise.all(ids.map(statusOf))).toEqual(expected);
  for (const [index, id] of ids.entries()) {
    if (expected[index] !== 'OPEN') continue;
    expect((await h.trace(id)).log.at(-1)?.payload.cause).toBe('ACCESS_CHANGED');
  }
});

test('AC-44 ROLE-02 STF-06: what was signed before a known change is refused', async () => {
  const ex1 = staff();
  const id = await h.complaint(service, resident());
  await deliver(h.access(ex1, { revision: 3, unitIds: [UNIT, UNIT_E] }));
  const before = await h.trace(id);
  for (const revision of [1, 2]) {
    expect((await h.act(service, { ...ex1, revision }, id, 'take')).status).toBe(403);
  }
  // An identity-service from before this version signs no revision.
  const unsigned = { ...ex1, revision: undefined };
  expect((await h.act(service, unsigned, id, 'take')).status).toBe(403);
  expect((await service.card(unsigned, id)).status).toBe(200);
  expect(await h.trace(id)).toEqual(before);
  // An unknown complaint does not change the answer.
  expect((await service.act(ex1, KE, 'take', { version: 1 })).status).toBe(403);
  expect((await h.act(service, { ...ex1, revision: 3 }, id, 'take')).status).toBe(200);
});
