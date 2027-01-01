import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AdminApi } from './api.ts';
import { LIMIT_MS, readinessOf, readReadiness, type ReadinessApi } from './city-readiness.ts';
import {
  accountOf,
  categoryWith,
  exampleRouting,
  exampleStaff,
  ruleTo,
} from './readiness-example.ts';
import { countMissing } from './route-state.ts';

const open = () => new AbortController().signal;
const never = () => new Promise<never>(() => undefined);
const failed = () => Promise.reject(new Error('failed'));
const fake = <T extends Partial<ReadinessApi>>(over: T = {} as T) => ({
  listRouting: vi.fn<ReadinessApi['listRouting']>(() => Promise.resolve(exampleRouting)),
  listStaffAccounts: vi.fn<ReadinessApi['listStaffAccounts']>(() => Promise.resolve(exampleStaff)),
  ...over,
});
const unitsWith = async (staff = exampleStaff, routing = exampleRouting) => {
  const api = fake({
    listRouting: () => Promise.resolve(routing),
    listStaffAccounts: () => Promise.resolve(staff),
  });
  const found = await readReadiness(api, 'w', open());
  return found.kind === 'numbers' ? found.units : found.kind;
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('stage3-new-city-counts AC-01 ADM-01 D-02: units that get complaints and have no executor', async () => {
  expect(await unitsWith()).toEqual({ number: 1, total: 2 });
  const second = accountOf('second', ['U2']);
  expect(await unitsWith([...exampleStaff, second])).toEqual({ number: 0, total: 2 });
  // Approved, never signed in, and a catalog that could not be asked about the unit.
  const waiting = accountOf('second', ['U2'], {
    twoFactorEnabled: false,
    units: [{ id: 'U2', state: 'UNCHECKED' }],
  });
  expect(await unitsWith([...exampleStaff, waiting])).toEqual({ number: 0, total: 2 });
  expect(await unitsWith([accountOf('both', ['U1', 'U2'])])).toEqual({ number: 0, total: 2 });
  expect(await unitsWith([...exampleStaff, accountOf('other', ['U1'])])).toEqual({
    ...{ number: 1, total: 2 },
  });
  // Another role with a unit is not an executor.
  for (const role of ['CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN'] as const) {
    const staff = [...exampleStaff, accountOf('other', ['U2'], { role })];
    expect(await unitsWith(staff), role).toEqual({ number: 1, total: 2 });
  }
});

test('stage3-new-city-counts AC-01 (nothing gets complaints) ADM-01 D-02: no unit of none', async () => {
  const none = { number: 0, total: 0 };
  const hidden = [categoryWith('C1', true, [ruleTo('H3', 'U5')])];
  const missing = [categoryWith('C1', true, [ruleTo('H1', null), ruleTo('H2', 'U4', false)])];
  for (const routing of [hidden, missing, [categoryWith('C1', true, [])]]) {
    expect(await unitsWith(exampleStaff, routing)).toEqual(none);
  }
});

test('stage3-new-city-counts AC-02 ADM-06 D-02: missing routes as on "Routes", and disabled categories', () => {
  const covered = new Set<string>();
  expect(readinessOf(exampleRouting, covered)).toMatchObject({
    ...{ missingRoutes: 1, categories: { number: 1, total: 3 } },
  });
  expect(countMissing(exampleRouting)).toBe(1);
  const whole = [ruleTo('H1', 'U1'), ruleTo('H2', 'U2')];
  const ready = [categoryWith('C1', true, whole), categoryWith('C2', true, whole)];
  expect(readinessOf(ready, covered)).toMatchObject({
    ...{ missingRoutes: 0, categories: { number: 0, total: 2 } },
  });
});

test('stage3-new-city-counts AC-04 ADM-01 D-04: without an enabled category nobody waits for the staff', async () => {
  const disabled = exampleRouting.map((category) => ({ ...category, enabled: false }));
  for (const routing of [disabled, []]) {
    for (const listStaffAccounts of [() => Promise.resolve(exampleStaff), failed, never]) {
      const api = fake({ listRouting: () => Promise.resolve(routing), listStaffAccounts });
      expect(await readReadiness(api, 'w', open())).toEqual({ kind: 'noCategory' });
    }
  }
});

test('stage3-new-city-counts AC-06 ADM-01 D-03: what fails is unknown at once, and asked once', async () => {
  const noRoutes = fake({ listRouting: vi.fn(failed), listStaffAccounts: vi.fn(never) });
  expect(await readReadiness(noRoutes, 'w', open())).toEqual({ kind: 'unknown' });
  expect(noRoutes.listRouting).toHaveBeenCalledTimes(1);
  // Nobody waits for the staff any more.
  expect(noRoutes.listStaffAccounts.mock.calls[0]?.[0]?.aborted).toBe(true);

  const noStaff = fake({ listStaffAccounts: vi.fn(failed) });
  expect(await readReadiness(noStaff, 'w', open())).toEqual({
    ...{ kind: 'numbers', missingRoutes: 1, units: null, categories: { number: 1, total: 3 } },
  });
  expect(noStaff.listStaffAccounts).toHaveBeenCalledTimes(1);
});

test('stage3-new-city-counts AC-06 (the limit) ADM-01 D-03: after ten seconds the rest is unknown, and a late answer changes nothing', async () => {
  expect(LIMIT_MS).toBe(10_000);
  for (const [slow, wanted] of [
    ['listRouting', { kind: 'unknown' }],
    ['listStaffAccounts', { kind: 'numbers', missingRoutes: 1, units: null }],
  ] as const) {
    let answer: (rows: never[]) => void = () => undefined;
    const late = vi.fn((...args: unknown[]) => {
      void args;
      return new Promise<never[]>((resolve) => (answer = resolve));
    });
    const settled = vi.fn();
    const reading = readReadiness(fake({ [slow]: late }), 'w', open());
    void reading.then(settled);
    await vi.advanceTimersByTimeAsync(LIMIT_MS - 1);
    const signal = late.mock.calls[0]?.at(-1) as AbortSignal;
    expect([settled.mock.calls.length, signal.aborted]).toEqual([0, false]);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal.aborted).toBe(true);
    expect(settled).toHaveBeenCalledTimes(1);
    answer([]);
    expect(await reading).toMatchObject(wanted);
  }
  expect(vi.getTimerCount()).toBe(0);
});

/** The answers of the server, by path. A number is a refusal. */
function serve(pages: Record<string, object | number>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string) => {
    const path = url.replace('/api/v1', '');
    asked.push(path);
    const page = pages[path] ?? 404;
    return Promise.resolve(
      typeof page === 'number' ? new Response(null, { status: page }) : Response.json(page),
    );
  });
  return asked;
}
const ROUTING = '/admin/cities/w/routing-rules';
const routes = { items: exampleRouting, nextCursor: null };
const firstPage = { items: exampleStaff, nextCursor: 'more' };

test('stage3-new-city-counts AC-07 (all pages, figures only) AC-06 (a page fails) ADM-01 D-05: the executor on the second page counts, and no name is kept', async () => {
  const last = { items: [accountOf('second', ['U2'])], nextCursor: null };
  const all = { [ROUTING]: routes, '/staff/accounts': firstPage };
  const second = '/staff/accounts?cursor=more';
  const asked = serve({ ...all, [second]: last });
  const found = await readReadiness(new AdminApi(''), 'w', open());
  expect(found).toEqual({
    ...{ kind: 'numbers', missingRoutes: 1 },
    ...{ units: { number: 0, total: 2 }, categories: { number: 1, total: 3 } },
  });
  expect(asked.toSorted()).toEqual([ROUTING, '/staff/accounts', second].toSorted());
  expect(JSON.stringify(found)).not.toMatch(/@|Person/);

  for (const broken of ['/staff/accounts', second]) {
    const again = serve({ ...all, [second]: last, [broken]: 502 });
    expect(await readReadiness(new AdminApi(''), 'w', open()), broken).toMatchObject({
      ...{ missingRoutes: 1, units: null },
    });
    expect(again.filter((path) => path === broken)).toHaveLength(1);
  }
  for (const status of [404, 503, 502]) {
    const again = serve({ ...all, [second]: last, [ROUTING]: status });
    expect(await readReadiness(new AdminApi(''), 'w', open())).toEqual({ kind: 'unknown' });
    expect(again.filter((path) => path === ROUTING)).toHaveLength(1);
  }
});

test('stage3-new-city-counts AC-07 (a closed dialog) ADM-01 D-05: closing ends both readings', async () => {
  const api = fake({ listRouting: vi.fn(never), listStaffAccounts: vi.fn(never) });
  const dialog = new AbortController();
  const reading = readReadiness(api, 'w', dialog.signal);
  const signals = [api.listRouting.mock.calls[0]?.[1], api.listStaffAccounts.mock.calls[0]?.[0]];
  expect(signals.map((it) => it?.aborted)).toEqual([false, false]);
  dialog.abort();
  expect(signals.map((it) => it?.aborted)).toEqual([true, true]);
  await reading;
  expect(vi.getTimerCount()).toBe(0);
});
