import { expect, test, type Locator, type Page } from '@playwright/test';
import { TEST_CITY } from 'api-tests/fixtures/map';
import { url } from 'api-tests/stack';
import { newBrowser, onScreen } from './fixtures/browser.ts';

/** E2E-5: everything that the map offers, without a pointer. */
const HOUSE = 'Tsentralna Street, 6';
const NEIGHBOUR = 'Building without an address (near Tsentralna Street, 6)';

/**
 * Presses Tab until the element has the focus, as a person would. Safari and WebKit on a Mac pass
 * over links and buttons then, unless Option is held or a setting is changed.
 */
async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const isWebKit = page.context().browser()?.browserType().name() === 'webkit';
  for (let presses = 0; presses < 60; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(isWebKit ? 'Alt+Tab' : 'Tab');
  }
  throw new Error(`Not reached with Tab: ${target.toString()}`);
}
const opened = async (page: Page, title: string) => {
  await expect(page.getByRole('dialog')).toHaveAccessibleName(title);
  await expect(page.getByRole('heading', { level: 2, name: title })).toBeFocused();
};

/** The last one is what remains of a usual screen at 400% zoom. */
const SCREENS = [
  [1280, 800],
  [360, 640],
  [320, 256],
] as const;
for (const [width, height] of SCREENS)
  test(`AC-34 AC-NFR-04 MAP-07: search, open, look around and close by keyboard, ${width} px`, async ({
    browser,
  }) => {
    const page = await newBrowser(browser);
    await page.setViewportSize({ width, height });
    const focused = page.locator('*:focus');
    await page.goto(`${url('citizenWeb')}/cities/${TEST_CITY}`);
    await onScreen(page, 'Test City: districts');
    await tabTo(page, page.getByLabel('Search by address or name'));
    await page.keyboard.type('центральна 6');
    await page.keyboard.press('Enter');
    const result = page.getByRole('link', { name: `${HOUSE} Building` });

    for (const close of [() => page.keyboard.press('Escape'), () => page.goBack()]) {
      await tabTo(page, result);
      await page.keyboard.press('Enter');
      await opened(page, HOUSE);
      const { pathname } = new URL(page.url());

      // The same object is also among the results behind the window.
      await tabTo(page, page.getByRole('dialog').getByRole('link', { name: NEIGHBOUR }));
      await page.keyboard.press('Enter');
      await opened(page, NEIGHBOUR);
      await close();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(page.url()).not.toContain('object=');
      await expect(focused).toBeInViewport({ ratio: 0.9 });
      // The first time the search was on the city page, and one step back leads there.
      if (new URL(page.url()).pathname === pathname) await expect(result).toBeFocused();
    }
  });
