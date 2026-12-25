import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, resident, staff, type Instance } from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-15 LIF-04: of two executors at the same moment exactly one gets the complaint', async () => {
  const [ex1, ex2] = [staff(), staff()];
  for (let round = 0; round < 20; round++) {
    const id = await h.complaint(service, resident());
    const row = await h.hold(id);
    const takes = [ex1, ex2].map((who) => service.act(who, id, 'take', { version: 1 }));
    await row.waiting(2);
    await row.release();
    const answers = await Promise.all(takes);
    const winner = answers.findIndex(({ status }) => status === 200);
    const loser = answers[1 - winner];
    if (!loser) throw new Error('Nobody won');
    expect([loser.status, problem(loser).code]).toEqual([409, 'VERSION_CONFLICT']);
    const { complaint, log, events } = await h.trace(id);
    expect(complaint.assignee_id).toBe([ex1, ex2][winner]?.accountId);
    expect(log.map(({ action }) => action)).toEqual(['submit', 'take']);
    expect(events).toHaveLength(2);
  }
});
