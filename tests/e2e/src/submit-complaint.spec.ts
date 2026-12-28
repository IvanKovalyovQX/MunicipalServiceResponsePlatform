import { expect, test, type Page } from '@playwright/test';
import { findOne, TEST_CITY, WEST } from 'api-tests/fixtures/map';
import { linksIn, newestEmail } from 'api-tests/fixtures/mail';
import { photoBytes } from 'api-tests/fixtures/media';
import { newAddress, PASSWORD, signedInResident } from 'api-tests/fixtures/people';
import { url } from 'api-tests/stack';
import { fill, follow, newBrowser, onScreen, press, signIn } from './fixtures/browser.ts';

/** E2E-6: a guest reports a problem at an object and finds the complaint again. */
test.use({ baseURL: url('gateway') });

const window = (page: Page) => page.getByRole('dialog');
const onForm = (page: Page) => expect(window(page)).toHaveAccessibleName('New complaint');

async function register(page: Page): Promise<void> {
  const email = newAddress('reporter');
  await follow(page, 'Create an account');
  await onScreen(page, 'Create an account');
  await fill(page, 'Email', email);
  await fill(page, 'Password', PASSWORD);
  await press(page, 'Register');
  await onScreen(page, 'Check your email');
  const [link = ''] = linksIn(await newestEmail(email));
  await page.goto(link);
  await onScreen(page, 'Confirm your address');
  await fill(page, 'Password', PASSWORD);
  await press(page, 'Confirm address');
  await onScreen(page, 'Address confirmed');
  await page.getByRole('main').getByRole('link').first().click();
  await signIn(page, email, PASSWORD);
}

for (const [who, title, enter, tagged] of [
  [
    'with an account',
    'вулиця Центральна, 3',
    async (page: Page) => signIn(page, (await signedInResident()).email, PASSWORD),
    {},
  ],
  ['who registers first', 'вулиця Центральна, 5', register, { tag: '@main' }],
] as const) {
  test(
    `stage1-complaints AC-60 AUTH-05 CMP-07 CMP-08: a guest ${who} submits a complaint`,
    tagged,
    async ({ browser, request }) => {
      const { id, districtId } = await findOne(request, title, WEST);
      const district = `${url('citizenWeb')}/cities/${TEST_CITY}/districts/${districtId}`;
      const page = await newBrowser(browser);
      await page.goto(district);
      await page.goto(`${district}?object=${id}`);
      const report = window(page).getByRole('link', { name: 'Submit a complaint' });
      await report.click();
      await onScreen(page, 'Sign in');
      await enter(page);

      await onForm(page);
      await expect(page).toHaveURL(`${district}?object=${id}&view=report`);
      await window(page)
        .getByRole('radio', { name: /Road surfacing/ })
        .check();
      const text = 'A deep hole at the entrance, 30 cm';
      await window(page).getByLabel('Description').fill(text);

      // Leaving with Back asks first, and keeps everything.
      await page.goBack();
      const question = page.getByRole('alertdialog', { name: 'Discard this complaint?' });
      await question.getByRole('button', { name: 'Keep editing' }).click();
      await expect(question).toHaveCount(0);
      await expect(window(page).getByLabel('Description')).toHaveValue(text);

      await window(page)
        .getByLabel('Choose files')
        .setInputFiles({
          ...{ name: 'hole.jpg', mimeType: 'image/jpeg', buffer: await photoBytes() },
        });
      const files = window(page).getByRole('list', { name: 'Photos and video' });
      await expect(files).toContainText('hole.jpg');
      await expect(files).toContainText(/Processing|Ready/);
      await press(page, 'Send');

      const done = window(page).getByRole('status');
      await expect(done).toContainText(
        'Your complaint has been submitted. We will email you about the outcome.',
      );
      const number = /Complaint number: (\d+)/.exec(await done.innerText())?.[1] ?? '';
      expect(number).not.toBe('');
      await press(page, 'Close');
      await expect(window(page)).toHaveCount(0);
      await expect(page).toHaveURL(district);
      await page.goBack();
      await expect(page).not.toHaveURL(/view=report/);
      await expect(page.getByRole('dialog', { name: 'New complaint' })).toHaveCount(0);

      // What only a real browser shows: the photo from storage on the own page.
      await page.goto(`${district}?object=${id}`);
      await window(page).getByRole('tab', { name: 'My complaints' }).click();
      await window(page)
        .getByRole('link', { name: `Complaint No. ${number}` })
        .click();
      await onScreen(page, `Complaint No. ${number}`);
      // AC-NFR-05, also when the page had to load first.
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await expect(page.getByText(text)).toBeVisible();
      await expect(async () => {
        await page.reload();
        const photo = page.getByRole('img', { name: 'Photo 1 of 1' });
        expect(
          await photo.evaluate((image: HTMLImageElement) => image.naturalWidth, null, {
            timeout: 1000,
          }),
        ).toBeGreaterThan(0);
      }).toPass({ timeout: 30_000 });
      await page.getByRole('banner').getByRole('link', { name: 'My complaints' }).click();
      await onScreen(page, 'My complaints');
      await expect(page.getByRole('link', { name: `Complaint No. ${number}` })).toBeVisible();
    },
  );
}

test('stage1-complaints AC-66 CMP-04: discarding with Back leaves nothing behind', async ({
  browser,
  request,
}) => {
  const { id, districtId } = await findOne(request, 'вулиця Центральна, 8', WEST);
  const object = `${url('citizenWeb')}/cities/${TEST_CITY}/districts/${districtId}?object=${id}`;
  const page = await newBrowser(browser);
  await page.goto(object);
  await window(page).getByRole('link', { name: 'Submit a complaint' }).click();
  await signIn(page, (await signedInResident()).email, PASSWORD);
  await onForm(page);
  await window(page).getByLabel('Description').fill('Something that is not sent');
  await page.goBack();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(object);
  await window(page).getByRole('link', { name: 'Submit a complaint' }).click();
  await onForm(page);
  await expect(window(page).getByLabel('Description')).toHaveValue('');
});
