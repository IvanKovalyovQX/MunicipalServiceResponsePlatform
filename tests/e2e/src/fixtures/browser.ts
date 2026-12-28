import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';

let opened: { readonly testId: string; readonly context: BrowserContext }[] = [];
/**
 * All journeys share one browser. The windows of earlier ones are closed, because Playwright goes
 * on recording a trace of every open window, and WebKit then gets too slow for the later journeys.
 */
async function closeEarlier(testId: string): Promise<void> {
  const earlier = opened.filter((it) => it.testId !== testId);
  opened = opened.filter((it) => it.testId === testId);
  await Promise.all(earlier.map(({ context }) => context.close()));
}

/** A separate browser of a separate person, in English. */
export async function newBrowser(browser: Browser, options?: BrowserContextOptions): Promise<Page> {
  const { testId } = test.info();
  await closeEarlier(testId);
  const context = await browser.newContext(options);
  opened.push({ testId, context });
  await context.addInitScript(() => localStorage.setItem('msrp.locale', 'en'));
  return context.newPage();
}

export const fill = (page: Page, label: string, value: string) =>
  page.getByLabel(label, { exact: true }).fill(value);
export const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();
export const follow = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true }).click();

/** Screens share field names, so a test must not type before the next screen is there. */
export const onScreen = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();

export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await onScreen(page, 'Sign in');
  await fill(page, 'Email', email);
  await fill(page, 'Password', password);
  await press(page, 'Sign in');
}
