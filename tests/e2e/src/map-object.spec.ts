import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { findOne, TEST_CITY, WEST } from 'api-tests/fixtures/map';
import { PASSWORD, signedInResident } from 'api-tests/fixtures/people';
import { url } from 'api-tests/stack';
import { highlighted } from './fixtures/canvas.ts';
import { newBrowser, onScreen, press, signIn } from './fixtures/browser.ts';

/** E2E-4: a guest looks at objects of a district, shares one, and signs in from its window. */
test.use({ baseURL: url('gateway') });

const window = (page: Page) => page.getByRole('dialog');
const closed = (page: Page) => expect(window(page)).toHaveCount(0);

async function linkTo(request: APIRequestContext, title: string) {
  const { id, districtId } = await findOne(request, title, WEST);
  const district = `${url('citizenWeb')}/cities/${TEST_CITY}/districts/${districtId}`;
  return { district, object: `${district}?object=${id}` };
}

/** The outline is large only if the map shows the object, and not the whole district. */
const inSightAndHighlighted = (page: Page) =>
  expect.poll(async () => (await highlighted(page)).width, { timeout: 10_000 }).toBeGreaterThan(60);

/**
 * Clicks the middle of the map, where an object opened by its link is drawn. The first tiles may
 * still be loading, so the click is repeated. A click beside an open window changes nothing.
 */
async function clickMiddle(page: Page, title: string): Promise<void> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('The map has no size');
  await expect(async () => {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(window(page)).toHaveAccessibleName(title, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test(
  'AC-01 AC-02 AC-29 MAP-04 MAP-05: a click opens the object that is drawn on top',
  { tag: '@main' },
  async ({ browser, request }) => {
    const page = await newBrowser(browser);
    // Nothing is highlighted before something is chosen, so the checks below can fail.
    await page.goto((await linkTo(request, 'Тестовий парк')).district);
    await expect.poll(async () => (await highlighted(page)).drawn).toBe(true);
    expect((await highlighted(page)).width).toBe(0);
    for (const [uk, en, type] of [
      ['вулиця Центральна, 4', 'Tsentralna Street, 4', 'Building'],
      // Stands inside the park.
      ['вулиця Центральна, 7', 'Tsentralna Street, 7', 'Building'],
      ['Тестовий парк', 'Testovyi park', 'Park, square or stop'],
    ] as const) {
      const link = await linkTo(request, uk);
      await page.goto(link.object);
      await expect(window(page)).toHaveAccessibleName(en);
      await inSightAndHighlighted(page);
      await page.keyboard.press('Escape');
      await closed(page);
      await expect(page).toHaveURL(link.district);
      await clickMiddle(page, en);
      await expect(page).toHaveURL(link.object);
      await expect(window(page).getByRole('definition').first()).toHaveText(type);
      await expect(window(page).getByText('West District')).toBeVisible();
      await inSightAndHighlighted(page);
    }

    // The western section of a street, chosen from the list of its sections.
    const street = await linkTo(request, 'вулиця Центральна');
    await page.goto(street.object.replace('object=', 'street='));
    // AC-29: the map shows the whole street, and one section alone would be much shorter.
    const canvas = await page.locator('canvas').boundingBox();
    await expect
      .poll(async () => (await highlighted(page)).width, { timeout: 10_000 })
      .toBeGreaterThan(canvas!.width * 0.8);
    const sections = page.getByRole('list', { name: 'Street sections' });
    await sections.getByRole('link').first().click();
    const detail = 'between vulytsia Zakhidna and provulok Tykhyi';
    await expect(window(page)).toContainText(detail);
    await inSightAndHighlighted(page);
    await press(page, 'Close');
    await closed(page);
    await clickMiddle(page, 'Tsentralna Street');
    await expect(window(page)).toContainText(detail);
    await expect(window(page).getByRole('definition').first()).toHaveText('Street section');
  },
);

test('AC-10 AC-11 AC-37 MAP-04: the link of an object, and three ways to close it', async ({
  browser,
  request,
}) => {
  const title = 'Tsentralna Street, 4';
  const { district, object } = await linkTo(request, 'вулиця Центральна, 4');
  const page = await newBrowser(browser);
  await page.goto(object);
  await expect(window(page)).toHaveAccessibleName(title);
  await page.reload();
  await expect(window(page)).toHaveAccessibleName(title);
  await inSightAndHighlighted(page);

  // Opened by its link, there is nothing to go back to: the application stays.
  await press(page, 'Close');
  await closed(page);
  await expect(page).toHaveURL(district);
  await expect(page.getByLabel('Search by address or name')).toBeFocused();

  const ways = [
    () => press(page, 'Close'),
    () => page.keyboard.press('Escape'),
    () => page.goBack(),
  ];
  for (const close of ways) {
    await clickMiddle(page, title);
    await expect(page).toHaveURL(object);
    await close();
    await closed(page);
    await expect(page).toHaveURL(district);
  }
});

test('AC-08 AC-49 MAP-02 MAP-06: on a phone, what was chosen in a list is in sight', async ({
  browser,
  request,
}) => {
  const page = await newBrowser(browser);
  await page.setViewportSize({ width: 360, height: 640 });
  const inView = () => expect(page.locator('canvas')).toBeInViewport({ ratio: 0.95 });
  await page.goto(`${url('citizenWeb')}/cities/${TEST_CITY}`);
  await page.getByRole('link', { name: 'West District', exact: true }).click();
  await onScreen(page, 'West District');
  await expect(page).toHaveTitle('West District – City complaints');
  await inView();

  const search = async (query: string, result: string) => {
    await page.getByLabel('Search by address or name').fill(query);
    await press(page, 'Search');
    await page.getByRole('link', { name: result }).first().click();
  };
  await search('центральна 4', 'Tsentralna Street, 4 Building');
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await expect(page).toHaveTitle('Tsentralna Street, 4 – City complaints');
  await press(page, 'Close');
  await closed(page);
  await inView();
  await inSightAndHighlighted(page);

  const street = 'Tsentralna Street Street · East District';
  await search('центральна', street);
  await onScreen(page, 'East District');
  await inView();
  await inSightAndHighlighted(page);
  // The same result again: the address stays, but the map is asked for once more.
  await page.getByRole('link', { name: street }).click();
  await inView();
  for (const close of [() => press(page, 'Close'), () => page.goBack()]) {
    await page.getByRole('list', { name: 'Street sections' }).getByRole('link').last().click();
    await expect(window(page)).toBeVisible();
    await close();
    await closed(page);
    await inView();
  }

  // AC-37: opened by a link, the focus goes to the search field, and the map stays in sight.
  // On this low screen the field is below the map.
  await page.setViewportSize({ width: 360, height: 400 });
  await page.goto((await linkTo(request, 'вулиця Центральна, 4')).object);
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await press(page, 'Close');
  await closed(page);
  await expect(page.getByLabel('Search by address or name')).toBeFocused();
  await inView();
  // Only now: on a phone the open window dims the map, and with it the colour of the outline.
  await inSightAndHighlighted(page);
  // The sections arrive after the page has moved to the map, and must not move it away.
  await page.goto(`${url('citizenWeb')}/cities/${TEST_CITY}`);
  await search('центральна', 'Tsentralna Street Street · West District');
  await expect(page.getByRole('heading', { level: 2, name: 'Tsentralna Street' })).toBeFocused();
  await inView();

  // On a wide screen the panel scrolls instead, and starts at its top again.
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.getByRole('link', { name: 'Back to the city map' }).click();
  await onScreen(page, 'Test City: districts');
  await page.getByRole('link', { name: 'East District', exact: true }).click();
  const heading = page.getByRole('heading', { level: 1, name: 'East District' });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
});

test('AC-12 AUTH-05: a guest signs in from the window and is back at the object', async ({
  browser,
  request,
}) => {
  const { object } = await linkTo(request, 'вулиця Центральна, 4');
  const { email } = await signedInResident();
  const page = await newBrowser(browser);
  await page.goto(object);
  await inSightAndHighlighted(page);
  await page.keyboard.press('Escape');
  await closed(page);
  await clickMiddle(page, 'Tsentralna Street, 4');

  // Back from the sign-in page, the clicked object is in sight again.
  await window(page).getByRole('link', { name: 'Sign in' }).click();
  await onScreen(page, 'Sign in');
  await page.goBack();
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await inSightAndHighlighted(page);

  await window(page).getByRole('link', { name: 'Sign in' }).click();
  await signIn(page, email, PASSWORD);
  await expect(page).toHaveURL(object);
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await inSightAndHighlighted(page);
  await expect(window(page).getByRole('link', { name: 'Sign in' })).toHaveCount(0);
});
