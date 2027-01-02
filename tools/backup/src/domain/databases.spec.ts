import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { APPEND_ONLY, awaitsAlerts, demandedTriggers, OWN_TABLES } from './databases.ts';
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

test('stage3-cities AC-10 stage3-city-language AC-09 (the rule only) NFR-07 ADM-10: the log of the map is demanded only of a set that has its migration', () => {
  const journal = JSON.parse(
    readFileSync(
      new URL('../../../../services/geo-service/drizzle/meta/_journal.json', import.meta.url),
      'utf8',
    ),
  ) as { entries: { readonly tag: string; readonly when: number }[] };
  const geo = journal.entries.map(({ tag, when }) => ({ tag, createdAt: String(when) }));
  const added = geo.findIndex(({ tag }) => tag === '0002_city_admin');
  const EARLIER = [
    ...['complaint_log_append_only', 'complaint_log_no_truncate'],
    ...['staff_audit_log_append_only', 'catalog_audit_log_append_only'],
  ];
  const demanded = (migrations: { createdAt: string }[]) =>
    demandedTriggers({ geo: { migrations } }).map(({ trigger }) => trigger);
  expect(added).toBeGreaterThan(0);
  expect(demanded(geo.slice(0, added))).toEqual(EARLIER);
  expect(demanded(geo.slice(0, added + 1))).toEqual([...EARLIER, 'geo_audit_log_append_only']);
  // stage3-city-language AC-09: a later migration adds a column and no rule.
  expect(geo.at(added + 1)?.tag).toBe('0003_city_language');
  // stage3-boundary-publish AC-07 G-9: the log of borders has a rule of its own.
  const borders = geo.findIndex(({ tag }) => tag === '0009_boundary_publication');
  expect(borders).toBeGreaterThan(added);
  expect(demanded(geo.slice(0, borders))).toEqual(demanded(geo.slice(0, added + 1)));
  expect(demanded(geo.slice(0, borders + 1))).toEqual([
    ...EARLIER,
    ...['geo_audit_log_append_only', 'boundary_log_append_only'],
  ]);
  expect(APPEND_ONLY).toHaveLength(6);
});
