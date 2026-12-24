import { expect, test } from 'vitest';
import { Harness } from './harness.ts';

test('AC-61 STF-08 DF-23: two admins who block each other leave one active', async () => {
  const h = await Harness.create();
  try {
    const people = [await h.staff('PLATFORM_ADMIN'), await h.staff('PLATFORM_ADMIN')] as const;
    for (let round = 0; round < 20; round++) {
      const [a, b] = [await h.signedIn(people[0]), await h.signedIn(people[1])];
      const replies = await Promise.all([
        a.post(`/staff/accounts/${people[1].id}/block`),
        b.post(`/staff/accounts/${people[0].id}/block`),
      ]);
      expect(replies.filter(({ status }) => status === 200)).toHaveLength(1);
      const active = await h.rows<{ id: string }>(`SELECT id FROM staff WHERE status = 'ACTIVE'`);
      expect(active).toHaveLength(1);
      const survivor = people.find(({ id }) => id === active[0]?.id) ?? people[0];
      const other = people.find(({ id }) => id !== survivor.id) ?? people[1];
      const browser = await h.signedIn(survivor);
      await browser.post(`/staff/accounts/${other.id}/unblock`, {}, 200);
    }
  } finally {
    await h.close();
  }
}, 60_000);
