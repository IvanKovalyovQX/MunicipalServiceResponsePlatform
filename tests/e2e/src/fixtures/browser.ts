import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

/** A separate browser of a separate person, in English. */
export async function newBrowser(browser: Browser, options?: BrowserContextOptions): Promise<Page> {
  const context = await browser.newContext(options);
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
