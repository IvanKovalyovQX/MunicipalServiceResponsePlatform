import { expect, test } from 'vitest';
import { awaitsAlerts, OWN_TABLES } from './databases.ts';
import { refuse } from './failure.ts';
import { NOT_MIGRATED } from './messages.ts';

const FOUR = [
  ...['public.complaint_fact', 'public.complaint_closing'],
  ...['public.history_state', 'public.processed_event'],
];
const [STATE, OUTBOX] = ['public.threshold_state', 'public.outbox'];

test('stage2-threshold-state AC-10 (the rule and the text) D-11: a database that only waits for its migration is not damaged', () => {
  expect(OWN_TABLES.analytics).toEqual([...FOUR, STATE, OUTBOX]);
  expect(awaitsAlerts(FOUR, 1)).toBe(true);
  for (const [name, tables, migrations] of [
    ['a missing table after two migrations', [...FOUR, STATE], 2],
    ['both missing after two migrations', FOUR, 2],
    ['no facts after one migration', FOUR.slice(1), 1],
    ['one of the new tables after one migration', [...FOUR, OUTBOX], 1],
    ['no migration at all', FOUR, 0],
    ['an empty database', [], 0],
  ] as const) {
    expect(awaitsAlerts(tables, migrations), name).toBe(false);
  }
  expect(refuse(NOT_MIGRATED)).toMatchObject({
    message:
      'ANALYTICS_DATABASE_URL: the analytics database is not migrated. Do not remove it. Run pnpm --filter analytics-service db:migrate, then run the command again.',
    exitCode: 2,
  });
  expect(NOT_MIGRATED).not.toContain('dropdb');
});

test('stage2-threshold-email AC-09: a notification database without the new tables is not damaged', () => {
  // They come with a migration, which a restore runs before it looks at the emails.
  expect(OWN_TABLES.notification).toEqual(['public.delivery']);
});
