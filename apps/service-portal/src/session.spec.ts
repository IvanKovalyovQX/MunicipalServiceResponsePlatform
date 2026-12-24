import type { StaffMe } from '@msrp/contracts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const session = { idleSeconds: 1800, endsInSeconds: 43_200, warningSeconds: 300 };
const admin = { id: 'admin-a', name: 'A', session } as StaffMe;
const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Each import is another tab: its own cache, the same browser. */
async function openTab() {
  vi.resetModules();
  const tab = await import('./session.ts');
  tab.queryClient.setQueryData(['staff', 'me'], admin);
  tab.queryClient.setQueryData(tab.listKey('accounts', admin.id), [{ email: 'x@example.test' }]);
  return tab;
}
type Tab = Awaited<ReturnType<typeof openTab>>;
const meOf = ({ queryClient }: Tab) => queryClient.getQueryData(['staff', 'me']);
const listOf = ({ queryClient, listKey }: Tab) =>
  queryClient.getQueryData(listKey('accounts', admin.id));

test('STF-04: signing out in one tab removes staff data from the others', async () => {
  const [one, two] = [await openTab(), await openTab()];
  one.forgetSession();
  await vi.waitFor(() => expect(meOf(two)).toBeNull());
  expect(listOf(two)).toBeUndefined();
  // Nobody's session expired, so the sign-in page must not say so.
  expect(two.wasSignedIn()).toBe(false);
});

test('STF-04: another person signing in replaces the earlier one in every tab', async () => {
  const tab = await openTab();
  const other = new BroadcastChannel(tab.SESSION_CHANNEL);
  other.postMessage('signed-in');
  await vi.waitFor(() => expect(meOf(tab)).toBeUndefined());
  expect(listOf(tab)).toBeUndefined();
  expect(tab.listKey('accounts', 'admin-b')).not.toEqual(tab.listKey('accounts', admin.id));
  other.close();
});

test('AC-77 DF-25: a language change never reaches the account of the next person', async () => {
  const tab = await openTab();
  const answers: ((me: StaffMe) => void)[] = [];
  const save = vi
    .spyOn(tab.api, 'saveLocale')
    .mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  tab.saveLocale('en');
  tab.saveLocale('uk');
  await vi.waitFor(() => expect(answers).toHaveLength(1));
  answers[0]?.(admin);
  // The second choice is sent only after the first one is saved.
  await vi.waitFor(() => expect(save.mock.calls).toEqual([['en'], ['uk']]));
  tab.saveLocale('en');
  const next = { ...admin, id: 'admin-b' };
  tab.queryClient.setQueryData(['staff', 'me'], next);
  answers[1]?.(admin);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(save).toHaveBeenCalledTimes(2);
  expect(meOf(tab)).toEqual(next);
});

const START = Date.parse('2026-12-24T10:00:00Z');
const MINUTE = 60_000;
/** Answers of the API. Only the clock of the browser is moved. */
function startClock(answer: () => Response) {
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  vi.stubGlobal('fetch', () => new Promise((resolve) => resolve(answer())));
}

test('AC-89 DF-33: work in one tab keeps the session of the others', async () => {
  startClock(() => Response.json({ items: [], nextCursor: null }));
  const [used, unused] = [await openTab(), await openTab()];
  for (const tab of [used, unused]) tab.sessionClock.start(session, START);
  const worked = START + 25 * MINUTE;

  vi.setSystemTime(worked);
  await used.api.listStaff();
  await vi.waitFor(() => expect(unused.sessionClock.read()?.activeAt).toBe(worked));
  expect(used.sessionClock.read()?.activeAt).toBe(worked);

  // Lists of cities are public, so the server does not count them.
  vi.setSystemTime(worked + MINUTE);
  await used.api.listCities();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(used.sessionClock.read()?.activeAt).toBe(worked);
  expect(unused.sessionClock.read()?.activeAt).toBe(worked);

  used.forgetSession();
  await vi.waitFor(() => expect(unused.sessionClock.read()).toBeUndefined());
});

test('AC-88 DF-33: at the end the page asks the server', async () => {
  let answer = () => Response.json(admin);
  startClock(() => answer());
  const tab = await openTab();
  // Another tab used the session, and its message has not arrived.
  await tab.checkSessionEnd();
  expect(meOf(tab)).toEqual(admin);
  expect(tab.sessionClock.read()?.activeAt).toBe(START);

  answer = () => Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 });
  await tab.checkSessionEnd();
  expect(meOf(tab)).toBeNull();
});

test('AC-88 DF-33: without an answer the page closes, but not for the next session', async () => {
  const tab = await openTab();
  startClock(() => {
    throw new TypeError('Failed to fetch');
  });
  tab.sessionClock.start(session, START - 31 * MINUTE);
  const check = tab.checkSessionEnd();
  // Somebody signs in from another tab while the request is on its way.
  tab.sessionClock.start(session, START);
  await check;
  expect(meOf(tab)).toEqual(admin);

  tab.sessionClock.start(session, START - 31 * MINUTE);
  await tab.checkSessionEnd();
  expect(meOf(tab)).toBeNull();
});
