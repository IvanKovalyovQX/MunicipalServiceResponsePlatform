import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, B, cities, Harness, type Instance } from './harness.ts';

let h: Harness;
let first: Instance;
let second: Instance;
beforeEach(async () => {
  h = await Harness.create();
  [first, second] = await Promise.all([h.instance(), h.instance()]);
});
afterEach(() => h.close());

test('AC-17 DF-01: two instances that start together fill the catalog once', async () => {
  const outcomes = await Promise.all([h.sync(first), h.sync(second)]);
  expect(outcomes.map(({ outcome }) => outcome)).toContain('APPLIED');
  await h.sync(second);
  const counts = await h.rows(
    `SELECT (SELECT count(*)::int FROM category) AS categories,
            (SELECT count(*)::int FROM unit) AS units,
            (SELECT count(*)::int FROM routing_rule) AS routes,
            (SELECT count(*)::int FROM setting) AS settings`,
  );
  expect(counts).toEqual([{ categories: 10, units: 15, routes: 15, settings: 14 }]);
  for (const instance of [first, second]) {
    expect((await instance.get('/health/ready', null)).status).toBe(200);
  }
});

test('AC-17 D-02: a slow run and a second one never mix', async () => {
  let release: () => void = () => undefined;
  let reached: () => void = () => undefined;
  const isReached = new Promise<void>((resolve) => (reached = resolve));
  const isReleased = new Promise<void>((resolve) => (release = resolve));
  h.geo.beforeAnswer = async (path) => {
    if (path !== `/cities/${B}/districts`) return;
    reached();
    await isReleased;
  };
  const slow = h.sync(first);
  await isReached;
  const before = await h.snapshot();
  h.geo.cities = cities().filter(({ id }) => id === A);
  expect(await h.sync(second)).toEqual({ outcome: 'SKIPPED' });
  expect(await h.snapshot()).toEqual(before);
  h.geo.cities = cities();
  release();
  expect((await slow).outcome).toBe('APPLIED');
  // The lock is free again.
  expect((await h.sync(second)).outcome).toBe('APPLIED');
});
