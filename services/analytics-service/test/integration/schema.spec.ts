import { expect, test } from 'vitest';
import { useHarness } from './harness.ts';

const suite = useHarness();

/** Spec 5.4. A column that is not here needs a decision of the owner (ANL-07). */
const COLUMNS = {
  complaint_closing: [
    ...['closed_at', 'complaint_id', 'district_id', 'due_at', 'reopened_at', 'resolution_no'],
    ...['sla_started_at', 'unit_id'],
  ],
  complaint_fact: [
    ...['city_id', 'complaint_id', 'district_id', 'first_district_id', 'first_unit_id'],
    ...['first_unit_version', 'is_overdue', 'overdue_version', 'place_version', 'rejected_at'],
    ...['rejected_district_id', 'rejected_unit_id', 'reopened_version', 'state'],
    ...['state_version', 'submitted_at', 'unit_id'],
  ],
  history_state: ['completed_at', 'last_read_at'],
  outbox: ['correlation_id', 'id', 'occurred_at', 'payload', 'published_at', 'type'],
  processed_event: ['event_id', 'processed_at'],
  threshold_state: ['changed_at', 'city_id', 'is_exceeded', 'unit_id'],
};

test('AC-NFR-02 (columns only) ANL-07 D-11: the database keeps nothing else', async () => {
  const rows = await suite.h.rows<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema NOT IN ('pg_catalog', 'information_schema', 'drizzle')`,
  );
  const found: Record<string, string[]> = {};
  for (const row of rows) (found[row.table_name] ??= []).push(row.column_name);
  for (const names of Object.values(found)) names.sort();
  expect(found).toEqual(COLUMNS);
});

test('spec 5.4: the state of the history is one row', async () => {
  await expect(suite.h.rows('INSERT INTO history_state DEFAULT VALUES')).rejects.toThrow();
  expect(await suite.h.count('history_state')).toBe(1);
});
