import type pg from 'pg';
import { expect, test } from 'vitest';
import { cancelOldEmails } from './restored-rows.ts';

test('stage2-threshold-email AC-09 (the statements) NOT-07 D-06: emails that waited for more than a day are cancelled', async () => {
  const statements: { text: string; values: unknown[] | undefined }[] = [];
  const counts = [1, 10, 100, 1_000, 10_000];
  const client = {
    query: (text: string, values?: unknown[]) => {
      statements.push({ text: text.replace(/\s+/g, ' ').trim(), values });
      return Promise.resolve({ rowCount: values ? counts.shift() : null });
    },
  } as unknown as pg.Client;
  const emailsFrom = new Date('2026-12-30T12:00:00Z');
  expect(await cancelOldEmails(client, emailsFrom)).toBe(11_111);

  const texts = statements.map(({ text }) => text);
  expect([texts[0], texts.at(-1)]).toEqual(['BEGIN', 'COMMIT']);
  const changes = statements.slice(1, -1);
  expect(changes).toHaveLength(5);
  for (const { text, values } of changes) {
    expect(values).toEqual([emailsFrom]);
    // Only what still waits, and only what is older than the limit.
    expect(text).toMatch(/WHERE .*status = 'PENDING' AND (n\.)?created_at < \$1$/);
  }
  const deliveries = texts.indexOf(
    `UPDATE threshold_delivery d SET status = 'CANCELLED', staff_id = NULL FROM threshold_notice n WHERE n.event_id = d.event_id AND d.status = 'PENDING' AND n.created_at < $1`,
  );
  const notices = texts.indexOf(
    `UPDATE threshold_notice SET status = 'CANCELLED' WHERE status = 'PENDING' AND created_at < $1`,
  );
  expect(deliveries).toBeGreaterThan(0);
  expect(notices).toBeGreaterThan(deliveries);
});
