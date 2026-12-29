import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { findOne, TEST_CITY, WEST } from 'api-tests/fixtures/map';
import { PASSWORD, signedInResident } from 'api-tests/fixtures/people';
import { url } from 'api-tests/stack';
import {
  drawn,
  freePart,
  highlighted,
  middleOf,
  picture,
  type Area,
  type MapColour,
} from './fixtures/canvas.ts';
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

/** The outline is drawn 4 px wide, half of it outside the object. */
const OUTLINE = 2;

/**
 * AC-04: wholly in the part of the map that nothing covers, and what is framed alone is in its
 * middle. Without the second check a small object could be there by chance.
 */
async function inFreePart(page: Page, colour: MapColour, isFramed = true): Promise<Area> {
  let area: Area | null = null;
  await expect(async () => {
    const free = await freePart(page);
    area = (await drawn(page, colour))[colour];
    expect(area, `${colour} on the map`).not.toBeNull();
    const { left, right, top, bottom } = area!;
    expect(left).toBeGreaterThanOrEqual(free.left);
    expect(right).toBeLessThanOrEqual(free.right);
    expect(top).toBeGreaterThanOrEqual(free.top);
    expect(bottom).toBeLessThanOrEqual(free.bottom);
    if (!isFramed) return;
    expect(Math.abs(middleOf(area!).x - middleOf(free).x)).toBeLessThan(24);
    expect(Math.abs(middleOf(area!).y - middleOf(free).y)).toBeLessThan(24);
  }).toPass({ timeout: 15_000 });
  return area!;
}

/** stage1-look-object AC-02: the strip of the map above the window on a phone. */
async function inStrip(page: Page, under = 0): Promise<Area> {
  let area: Area | null = null;
  await expect(async () => {
    const box = await window(page).boundingBox();
    expect([box!.x, box!.y, box!.width, box!.height]).toEqual([0, 224, 360, 416]);
    expect((await page.locator('canvas').boundingBox())!.y).toBe(0);
    area = (await drawn(page, 'selected')).selected;
    expect(area, 'the outline on the map').not.toBeNull();
    expect(area!.top).toBeGreaterThanOrEqual(0);
    expect(area!.bottom).toBeLessThanOrEqual(224 + under);
    expect(area!.left).toBeGreaterThanOrEqual(0);
    expect(area!.right).toBeLessThanOrEqual(360);
  }).toPass({ timeout: 15_000 });
  return area!;
}

/** Drags the map, and rests at the end, so that it does not go on moving. */
async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x / 2, from.y + by.y / 2, { steps: 5 });
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 5 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

/** Two pictures one after the other are the same: all tiles are there, and nothing moves. */
async function still(page: Page, area?: Area): Promise<Buffer> {
  let last = await picture(page, area);
  await expect(async () => {
    const next = await picture(page, area);
    const isSame = next.equals(last);
    last = next;
    expect(isSame).toBe(true);
  }).toPass({ timeout: 10_000 });
  return last;
}

const searchFor = async (page: Page, query: string, result: string) => {
  await page.getByLabel('Search by address or name').fill(query);
  await press(page, 'Search');
  await page.getByRole('link', { name: result }).first().click();
};

/**
 * Clicks the middle of the free part of the map, where an object opened by its link is drawn. The first tiles may
 * still be loading, so the click is repeated. A click beside an open window changes nothing.
 */
async function clickMiddle(page: Page, title: string): Promise<void> {
  const { x, y } = middleOf(await freePart(page));
  await expect(async () => {
    await page.mouse.click(x, y);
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
    const { left, right } = await inFreePart(page, 'selected');
    const free = await freePart(page);
    expect(right - left).toBeGreaterThan((free.right - free.left) * 0.8);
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

/** stage1-look-map AC-04, AC-05, AC-07: at both widths of a floating panel. */
async function framedBesidePanel(
  page: Page,
  links: { district: string; object: string; street: string },
) {
  const { district, object, street } = links;
  await page.goto(`${url('citizenWeb')}/cities/${TEST_CITY}`);
  for (const [width, height] of [
    [1280, 800],
    [768, 1024],
  ] as const) {
    // The second width is reached by resizing the page, not by opening it again.
    await page.setViewportSize({ width, height });
    await page.getByRole('link', { name: 'West District', exact: true }).click();
    await onScreen(page, 'West District');
    for (const colour of ['building', 'area'] as const) await inFreePart(page, colour, false);
    await searchFor(page, 'центральна 4', 'Tsentralna Street, 4 Building');
    await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
    const house = await inFreePart(page, 'selected');
    const box = await window(page).boundingBox();
    expect([box!.x, box!.width]).toEqual([0, 408]);
    expect(house.left).toBeGreaterThan(408);
    await press(page, 'Close');
    await closed(page);
    await inFreePart(page, 'selected');

    // G-1: the buttons and the keys zoom around the middle of the free part.
    await press(page, 'Zoom in');
    await still(page);
    // The map is at its largest scale then, and the second press changes nothing.
    await page.getByRole('button', { name: 'Zoom in' }).click({ force: true });
    await still(page);
    const larger = await inFreePart(page, 'selected');
    expect(larger.right - larger.left).toBeGreaterThan((house.right - house.left) * 1.5);
    await page.locator('canvas').press('-');
    await still(page);
    await inFreePart(page, 'selected');

    await searchFor(page, 'центральна', 'Tsentralna Street Street · West District');
    await expect(page.getByRole('list', { name: 'Street sections' })).toBeVisible();
    await inFreePart(page, 'selected');
    await page.getByRole('link', { name: 'Back to the city map' }).click();
    await onScreen(page, 'Test City: districts');
    await inFreePart(page, 'district');
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  // The names of the city change, and the view of the person stays.
  await page.reload();
  await onScreen(page, 'Test City: districts');
  await inFreePart(page, 'district');
  await still(page);
  await drag(page, middleOf(await freePart(page)), { x: 60, y: 80 });
  await page.mouse.move(700, 30);
  await still(page);
  const { district: moved } = await drawn(page, 'district');
  await press(page, 'УК – Українська');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Тестове місто: райони');
  await still(page);
  expect((await drawn(page, 'district')).district).toEqual(moved);
  await press(page, 'EN – English');

  // The same on a district, and also with a window that covers nothing of what was clicked.
  await page.goto(district);
  await inFreePart(page, 'building', false);
  await still(page);
  await drag(page, middleOf(await freePart(page)), { x: 40, y: -60 });
  const before = await still(page);
  await page.getByLabel('Search by address or name').fill('центральна');
  await press(page, 'УК – Українська');
  await press(page, 'EN – English');
  expect((await still(page)).equals(before)).toBe(true);
  const { building, area: park } = await drawn(page, 'building', 'area');
  // The house in the corner that is the farthest from the panel.
  await page.mouse.click(building!.right - 10, building!.bottom - 10);
  await expect(window(page)).toBeVisible();
  await press(page, 'Close');
  await closed(page);
  // The house stays outlined, so the place of another object is compared.
  await still(page);
  expect((await drawn(page, 'area')).area).toEqual(park);

  // AC-05: a house under the coming window slides beside it, and nothing else changes.
  await page.goto(object);
  await expect(window(page)).toBeVisible();
  await press(page, 'Close');
  await closed(page);
  const framed = await inFreePart(page, 'selected');
  await still(page);
  await drag(page, middleOf(framed), { x: 200 - middleOf(framed).x, y: 700 - middleOf(framed).y });
  await still(page);
  const { selected: covered } = await drawn(page, 'selected');
  const panel = await page.getByTestId('map-panel').boundingBox();
  expect(covered!.left).toBeLessThan(408);
  expect(covered!.top).toBeGreaterThan(panel!.y + panel!.height);
  await page.mouse.click(middleOf(covered!).x, middleOf(covered!).y);
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await expect
    .poll(async () => (await drawn(page, 'selected')).selected?.left)
    .toBeGreaterThan(covered!.left + 10);
  await still(page);
  const { selected: slid } = await drawn(page, 'selected');
  expect(Math.abs(slid!.left + OUTLINE - (408 + 16))).toBeLessThanOrEqual(3);
  expect(Math.abs(slid!.right - slid!.left - (covered!.right - covered!.left))).toBeLessThan(2);
  expect(Math.abs(slid!.top - covered!.top)).toBeLessThan(2);
  await press(page, 'Close');
  await closed(page);
  await still(page);
  expect((await drawn(page, 'selected')).selected).toEqual(slid);

  // The page is turned or resized between a phone and a computer: the house stays in the middle.
  await page.goto(object);
  await expect(window(page)).toBeVisible();
  await press(page, 'Close');
  await closed(page);
  await inFreePart(page, 'selected');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [360, 640],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    await inFreePart(page, 'selected');
  }

  // With a street chosen, closing the window of one of its sections shows the whole street again.
  await page.goto(street);
  const whole = await inFreePart(page, 'selected');
  await still(page);
  await drag(page, middleOf(whole), { x: 90, y: 120 });
  await still(page);
  const { selected: dragged } = await drawn(page, 'selected');
  expect(dragged!.left).toBeGreaterThan(whole.left + 60);
  await page.mouse.click(dragged!.left + 100, middleOf(dragged!).y);
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street');
  await press(page, 'Close');
  await closed(page);
  await still(page);
  expect(await inFreePart(page, 'selected')).toEqual(whole);

  // AC-07: without the map everything in the panel works.
  await page.route('**/*.pmtiles*', (route) => route.abort());
  await page.goto(district);
  const message = page.getByText('Could not load the map');
  await expect(message).toBeVisible();
  expect((await message.boundingBox())!.x).toBeGreaterThan(408);
  await searchFor(page, 'центральна 4', 'Tsentralna Street, 4 Building');
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await page.unroute('**/*.pmtiles*');
}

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
  await inFreePart(page, 'selected');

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
  const street = (await linkTo(request, 'вулиця Центральна')).object.replace('object=', 'street=');
  await framedBesidePanel(page, { district, object, street });
});

/** stage1-look-object AC-02: a house opened by its link, tapped in sight, and tapped low. */
async function tappedInStrip(page: Page) {
  const tap = async ({ left, right, top, bottom }: Area) => {
    await page.mouse.click((left + right) / 2, (top + bottom) / 2);
    await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  };
  const close = async () => {
    await press(page, 'Close');
    await closed(page);
    await still(page);
    return (await drawn(page, 'selected')).selected!;
  };
  // As high as the strip itself: only its outline can go on under the window.
  await page.goto((await linkTo(page.request, 'Тестовий парк')).object);
  const park = await inStrip(page, 2 * OUTLINE);
  expect(park.bottom - park.top).toBeGreaterThan(200);
  await page.goto((await linkTo(page.request, 'вулиця Центральна, 4')).object);
  await inStrip(page);
  const seen = await close();
  await tap(seen);
  await still(page);
  // In its frame the map has not moved.
  expect(await inStrip(page)).toEqual(seen);
  await close();
  await drag(page, { x: 60, y: 100 }, { x: 0, y: 100 });
  await still(page);
  const low = (await drawn(page, 'selected')).selected!;
  expect(low.bottom).toBeGreaterThan(224 + 20);
  await tap(low);
  await still(page);
  const moved = await inStrip(page);
  // Just enough: 16 px between the house and the window.
  expect(Math.abs(moved.bottom - OUTLINE - (224 - 16))).toBeLessThanOrEqual(3);
  await close();
}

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
  // stage1-look-map AC-02: the first sight, and nothing over the controls of the map.
  for (const target of [
    page.getByRole('button', { name: 'Zoom in' }),
    page.getByRole('button', { name: 'Zoom out' }),
    page.getByRole('link', { name: 'OpenStreetMap' }),
    page.getByLabel('Search by address or name'),
    page.getByRole('button', { name: 'Search' }),
  ]) {
    await expect(target).toBeInViewport({ ratio: 1 });
    const isOnTop = await target.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      return element.contains(hit);
    });
    expect(isOnTop).toBe(true);
  }

  const search = (query: string, result: string) => searchFor(page, query, result);
  await search('центральна 4', 'Tsentralna Street, 4 Building');
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await expect(page).toHaveTitle('Tsentralna Street, 4 – City complaints');
  await inStrip(page);
  await press(page, 'Close');
  await closed(page);
  await inView();
  await inSightAndHighlighted(page);
  await inFreePart(page, 'selected');
  await tappedInStrip(page);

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
  await inFreePart(page, 'selected');

  await window(page).getByRole('link', { name: 'Sign in' }).click();
  await signIn(page, email, PASSWORD);
  await expect(page).toHaveURL(object);
  await expect(window(page)).toHaveAccessibleName('Tsentralna Street, 4');
  await inSightAndHighlighted(page);
  await expect(window(page).getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  // stage1-look-map AC-06: in sight also after closing.
  await press(page, 'Close');
  await closed(page);
  await inFreePart(page, 'selected');

  // stage1-look-object AC-02: on a phone a tapped high object is in the strip, also after Back
  // from the form, which frames it again.
  await page.setViewportSize({ width: 360, height: 640 });
  const park = await linkTo(request, 'Тестовий парк');
  await page.goto(park.object);
  await inStrip(page, 2 * OUTLINE);
  await press(page, 'Close');
  await closed(page);
  await still(page);
  const { left, right, bottom } = (await drawn(page, 'selected')).selected!;
  await page.mouse.click((left + right) / 2, bottom - 20);
  await expect(window(page)).toHaveAccessibleName('Testovyi park');
  await inStrip(page, 2 * OUTLINE);
  await window(page).getByRole('link', { name: 'Submit a complaint' }).click();
  await expect(window(page)).toHaveAccessibleName('New complaint');
  await page.goBack();
  await expect(window(page)).toHaveAccessibleName('Testovyi park');
  await inStrip(page, 2 * OUTLINE);
});
