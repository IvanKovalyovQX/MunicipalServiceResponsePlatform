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

interface Stop {
  readonly name: string;
  readonly part: 'header' | 'map' | 'panel';
  readonly top: number;
  /** Something covers the frame of the focus, or it is not wholly in the window. */
  readonly problem: string;
}

/** The element with the focus and the frame around it, which the map draws inside itself. */
const focusStop = (page: Page): Promise<Stop | null> =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return null;
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const isCanvas = element.matches('canvas');
    const part = element.closest('header') ? 'header' : isCanvas ? 'map' : undefined;
    const inMap = element.closest('.maplibregl-map') ? 'map' : 'panel';
    const { outlineOffset, outlineWidth } = getComputedStyle(element);
    const by = Number.parseFloat(outlineOffset) + Number.parseFloat(outlineWidth) / 2;
    const points = [
      [left - by, (top + bottom) / 2],
      [right + by, (top + bottom) / 2],
      [(left + right) / 2, top - by],
      [(left + right) / 2, bottom + by],
    ] as const;
    const problems = points.map(([x, y]) => {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'outside the window';
      const hit = document.elementFromPoint(x, y);
      if (!hit) return 'outside the window';
      const covers = !hit.contains(element) && !element.contains(hit);
      const own = element.closest('header, .maplibregl-map, [data-testid="map-panel"]');
      return covers && !own?.contains(hit) ? `covered by ${hit.tagName}` : '';
    });
    const scroller = element.closest('[data-testid="map-panel"]');
    return {
      name: element.getAttribute('aria-label') ?? element.textContent ?? '',
      part: part ?? inMap,
      top: top + scrollY + (scroller?.scrollTop ?? 0),
      problem: problems.filter(Boolean).join(', '),
    };
  });

/** stage1-look-map AC-NFR-02: header, map, panel from top to bottom, and every frame is seen. */
async function walkThePage(page: Page): Promise<void> {
  const isWebKit = page.context().browser()?.browserType().name() === 'webkit';
  await page.evaluate(() => {
    const start = document.createElement('span');
    start.tabIndex = -1;
    document.body.prepend(start);
    start.focus();
  });
  const stops: Stop[] = [];
  // The last of them is the last city or the search button.
  const last = page.getByTestId('map-panel').locator('a, button').last();
  while (!(await last.evaluate((element) => element === document.activeElement))) {
    expect(stops.length, 'stops before the end of the panel').toBeLessThan(60);
    await page.keyboard.press(isWebKit ? 'Alt+Tab' : 'Tab');
    // Safari brings a field into sight a moment after the focus has come to it.
    let stop = await focusStop(page);
    for (let wait = 0; stop?.problem && wait < 10; wait += 1) {
      await page.waitForTimeout(100);
      stop = await focusStop(page);
    }
    expect(stop, 'the focus stays on the page').not.toBeNull();
    stops.push(stop!);
  }
  expect(stops.filter(({ problem }) => problem)).toEqual([]);
  expect(stops.map(({ part }) => part).filter((part, at, all) => part !== all[at - 1])).toEqual([
    'header',
    'map',
    'panel',
  ]);
  const names = stops.map(({ name }) => name);
  expect(names.slice(0, 7)).toEqual([
    'City complaints',
    'УК – Українська',
    'EN – English',
    'Sign in',
    'District map',
    'Zoom in',
    'Zoom out',
  ]);
  const inPanel = stops.filter(({ part }) => part === 'panel').map(({ top }) => top);
  expect(inPanel).toEqual([...inPanel].sort((a, b) => a - b));
  await page.evaluate(() => document.body.querySelector('span')?.remove());
}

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
    if (width >= 360) {
      await page.goto(`${url('citizenWeb')}/cities/${TEST_CITY}`);
      await page.getByRole('link', { name: 'West District', exact: true }).click();
      await onScreen(page, 'West District');
      await expect(page.locator('canvas')).toBeVisible();
      await walkThePage(page);
      if (width === 360) {
        await page.setViewportSize({ width, height: 480 });
        await walkThePage(page);
        await page.setViewportSize({ width, height });
      }
    }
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
