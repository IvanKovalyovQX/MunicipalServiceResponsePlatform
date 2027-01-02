import type { StaffMe } from '@msrp/contracts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { portalAddress, toPanelPath } from './paths.ts';
import { phaseAt } from './session-clock.ts';

const CITY = '/cities/11111111-1111-4111-8111-111111111111';
const session = { idleSeconds: 1800, endsInSeconds: 43_200, warningSeconds: 300 };
const admin = { id: 'admin-a', role: 'PLATFORM_ADMIN', session } as StaffMe;
const START = Date.parse('2026-12-24T10:00:00Z');
const MINUTE = 60_000;
const storage = new Map<string, string>();
/** What the page asked for, and what it gets. Only the clock of the browser is moved. */
let asked: string[] = [];
let answer: (path: string) => Response;

beforeEach(() => {
  storage.clear();
  asked = [];
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal('fetch', (url: string, { method }: RequestInit) => {
    asked.push(`${method} ${url}`);
    return new Promise((resolve) => resolve(answer(url)));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
/** Each import is another tab: its own cache, the same browser. */
async function openTab() {
  vi.resetModules();
  const tab = await import('./session.ts');
  tab.queryClient.setQueryData(['staff', 'me'], admin);
  tab.queryClient.setQueryData([tab.ADMIN, 'categories', 'a'], [{ id: 'x' }]);
  return tab;
}
type Tab = Awaited<ReturnType<typeof openTab>>;
const meOf = ({ queryClient }: Tab) => queryClient.getQueryData(['staff', 'me']);
const listOf = ({ queryClient, ADMIN }: Tab) =>
  queryClient.getQueryData([ADMIN, 'categories', 'a']);

test.each([
  [CITY, CITY],
  [`${CITY}?x=1#y`, CITY],
  ['/', '/'],
  [null, '/'],
  ['', '/'],
  ['/sign-in', '/'],
  ['/cities/not-an-id', '/'],
  [`${CITY}/more`, '/'],
  [`//evil.test${CITY}`, '/'],
  [`/\\evil.test${CITY}`, '/'],
  [`https://evil.test${CITY}`, '/'],
  ['javascript:alert(1)', '/'],
  // stage1-admin-departments AC-01.
  [`${CITY}/departments`, `${CITY}/departments`],
  [`${CITY}/departments/x`, '/'],
  // stage1-admin-routes AC-01.
  [`${CITY}/routes`, `${CITY}/routes`],
  [`${CITY}/routes/x`, '/'],
  // stage1-admin-settings AC-01.
  [`${CITY}/settings`, `${CITY}/settings`],
  // stage1-admin-reasons AC-01.
  [`${CITY}/rejection-reasons`, `${CITY}/rejection-reasons`],
  [`${CITY}/rejection-reasons/x`, '/'],
  // stage2-overdue-threshold AC-08.
  [`${CITY}/overdue-thresholds`, `${CITY}/overdue-thresholds`],
  [`${CITY}/overdue-thresholds/x`, '/'],
  // stage3-map-prepare AC-10.
  [`${CITY}/map-update`, `${CITY}/map-update`],
  [`${CITY}/map-update/x`, '/'],
  // stage3-boundary-page AC-01.
  [`${CITY}/district-boundaries`, `${CITY}/district-boundaries`],
  [`${CITY}/district-boundaries/x`, '/'],
  [`${CITY}/settings/x`, '/'],
  [`${CITY}/other`, '/'],
])('AC-01(c) D-06: after sign-in %s opens %s', (asked, opened) => {
  expect(toPanelPath(asked)).toBe(opened);
});

test.each([
  ['/help', '/help'],
  ['/help?x=1', '/help'],
  ['/help/settings', '/help/settings'],
  ['/help/staff-access?x=1#y', '/help/staff-access'],
  ['/help/', '/'],
  ['/help/A', '/'],
  ['/help/a--b', '/'],
  ['/help/-a', '/'],
  ['/help/a/b', '/'],
  ['/helpx', '/'],
  ['/help/../2fa', '/'],
  ['https://evil.test/help', '/'],
])('stage1-help-admin AC-03 D-12: after sign-in %s opens %s', (asked, opened) => {
  expect(toPanelPath(asked)).toBe(opened);
});

test.each([
  ['http://localhost:5174', 'http://localhost:5174/forgot-password'],
  ['https://portal.test/', 'https://portal.test/forgot-password'],
  [undefined, undefined],
  ['', undefined],
  ['javascript:alert(1)', undefined],
])('AC-01(c): the portal at %s', (base, address) => {
  expect(portalAddress(base, '/forgot-password')).toBe(address);
});

test('AC-01(c): the address that was asked for goes through both steps of sign-in', async () => {
  const { enterPassword, returnPathOf, stepPath, toNotice } = await openTab();
  const signIn = stepPath('/sign-in', CITY, 'expired');
  const { search, searchParams } = new URL(signIn, 'http://panel.test');
  expect(returnPathOf(search)).toBe(CITY);
  expect(toNotice(searchParams.get('notice'))).toBe('expired');
  expect(toNotice('codes-lost')).toBeUndefined();

  answer = () => Response.json({ next: 'VERIFY' });
  const next = await enterPassword({ email: 'a@example.test', password: 'x' }, CITY);
  expect(next.split('?')[0]).toBe('/2fa');
  expect(returnPathOf(new URL(next, 'http://panel.test').search)).toBe(CITY);
});

test('AC-01(c) D-06: without a second factor the panel makes no key', async () => {
  const { enterPassword } = await openTab();
  answer = () => Response.json({ next: 'SETUP' });
  const credentials = { email: 'n@example.test', password: 'x' };
  expect(await enterPassword(credentials, CITY)).toBe('/setup-needed');
  await pause();
  expect(asked).toEqual(['POST /api/v1/staff/auth/login']);
});

test('AC-01(c): admin requests keep the session of every tab, public ones do not', async () => {
  answer = () => Response.json({ items: [], nextCursor: null });
  const [used, unused] = [await openTab(), await openTab()];
  for (const tab of [used, unused]) tab.sessionClock.start(session, START);
  const worked = START + 25 * MINUTE;
  vi.setSystemTime(worked);
  await used.api.listCategories('a');
  await vi.waitFor(() => expect(unused.sessionClock.read()?.activeAt).toBe(worked));
  expect(used.sessionClock.read()?.activeAt).toBe(worked);

  vi.setSystemTime(worked + MINUTE);
  await used.api.listCities();
  await pause();
  expect(used.sessionClock.read()?.activeAt).toBe(worked);
  expect(unused.sessionClock.read()?.activeAt).toBe(worked);
});

test('AC-01(c): a refused admin request ends the session of the page', async () => {
  const tab = await openTab();
  expect(meOf(tab)).toEqual(admin);
  answer = () => Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 });
  await expect(tab.api.listDepartments('a')).rejects.toMatchObject({ status: 401 });
  expect(meOf(tab)).toBeNull();
});

test('AC-01(c): at the end the page asks the server, and closes also without an answer', async () => {
  answer = () => Response.json(admin);
  const tab = await openTab();
  tab.sessionClock.start(session, START - 31 * MINUTE);
  // Another tab used the session, and its message has not arrived.
  await tab.checkSessionEnd();
  expect(meOf(tab)).toEqual(admin);
  expect(tab.sessionClock.read()?.activeAt).toBe(START);

  answer = () => {
    throw new TypeError('Failed to fetch');
  };
  await tab.checkSessionEnd();
  // There is time left.
  expect(meOf(tab)).toEqual(admin);
  tab.sessionClock.start(session, START - 31 * MINUTE);
  await tab.checkSessionEnd();
  expect(meOf(tab)).toBeNull();
});

test('AC-01(c): the idle warning comes when the server says, and any request ends it', async () => {
  answer = () => Response.json(admin);
  const tab = await openTab();
  tab.sessionClock.start({ ...session, warningSeconds: 1790 }, START);
  const phase = (now: number) => {
    const times = tab.sessionClock.read();
    return times && phaseAt(times, now).kind;
  };
  expect(phase(START + 9_000)).toBe('active');
  expect(phase(START + 11_000)).toBe('idle');
  vi.setSystemTime(START + 11_000);
  await tab.extendSession();
  expect(phase(START + 12_000)).toBe('active');
});

test('AC-01(c): signing in or out in another tab leaves nothing of the earlier person', async () => {
  const other = new BroadcastChannel((await openTab()).SESSION_CHANNEL);
  const left = await openTab();
  left.markSignedIn();
  expect(listOf(left)).toBeDefined();
  other.postMessage('signed-out');
  await vi.waitFor(() => expect(meOf(left)).toBeNull());
  expect(listOf(left)).toBeUndefined();
  // Nobody's session expired, so the sign-in page must not say so.
  expect(left.wasSignedIn()).toBe(false);

  const replaced = await openTab();
  other.postMessage('signed-in');
  await vi.waitFor(() => expect(meOf(replaced)).toBeUndefined());
  expect(listOf(replaced)).toBeUndefined();
  other.close();
});
