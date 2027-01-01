import { expect, test } from 'vitest';
import type { Manifest } from './domain/manifest.ts';
import { appendOnly, type Restored } from './prove.ts';

const FIRST = { hash: 'a', createdAt: '1798070400000' };
const CITY_ADMIN = { hash: 'b', createdAt: '1798243200000' };
const LOG = 'geo_audit_log_append_only';

/** Databases in which every trigger is on, apart from `over`: a state, or null for none. */
function restored(migrations: readonly object[], over: Record<string, string | null> = {}) {
  const asked: string[] = [];
  const container: Restored['container'] = {
    query: <T>(database: string, select: string) => {
      const trigger = /tgname = '(\w+)'/.exec(select)?.[1] ?? '';
      asked.push(`${database}: ${trigger}`);
      const state = trigger in over ? over[trigger] : 'O';
      return Promise.resolve((state ? [{ state }] : []) as T[]);
    },
  };
  const manifest = { databases: { geo: { migrations } } } as unknown as Manifest;
  return { asked, parts: { container, manifest } };
}

test('stage3-cities AC-10 (stand-in database) NFR-07: a set from before the log of the map passes without it', async () => {
  const { asked, parts } = restored([FIRST], { [LOG]: null });
  expect(await appendOnly(parts)).toMatchObject({ checked: 4, problems: [] });
  expect(asked).not.toContain(`geo: ${LOG}`);
  const broken = restored([FIRST], { catalog_audit_log_append_only: null });
  expect((await appendOnly(broken.parts)).problems).toEqual([
    'catalog: catalog_audit_log_append_only is missing or switched off',
  ]);
});

test('stage3-cities AC-10 (stand-in database) ADM-10: a set with it needs the trigger, and switched on', async () => {
  const both = [FIRST, CITY_ADMIN];
  const whole = restored(both);
  expect(await appendOnly(whole.parts)).toMatchObject({ checked: 5, problems: [] });
  expect(whole.asked).toContain(`geo: ${LOG}`);
  for (const state of [null, 'D']) {
    expect((await appendOnly(restored(both, { [LOG]: state }).parts)).problems).toEqual([
      `geo: ${LOG} is missing or switched off`,
    ]);
  }
});
