import { expect, test } from '@playwright/test';
import { submitted } from 'api-tests/fixtures/complaints';
import { TEST_CITY } from 'api-tests/fixtures/map';
import { photoBytes, videoBytes } from 'api-tests/fixtures/media';
import {
  activeStaff,
  rootVisitor,
  signedInResident,
  STAFF_PASSWORD,
} from 'api-tests/fixtures/people';
import { placeOf, unitNamed } from 'api-tests/fixtures/staff-work';
import { url } from 'api-tests/stack';
import { fill, newBrowser, onScreen, press, signIn } from './fixtures/browser.ts';
import { highlighted } from './fixtures/canvas.ts';

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };

/** E2E-7: an executor resolves a complaint from a phone, and everybody sees the evidence. */
test(
  'stage1-queue AC-58 LIF-04 LIF-05 HIS-03: from the list to the evidence on a phone',
  { tag: '@main' },
  async ({ browser }) => {
    const [unit, resident] = await Promise.all([unitNamed('Road'), signedInResident()]);
    const { id, number } = await submitted(resident.visitor, await placeOf(unit, 1));
    const person = await activeStaff(await rootVisitor(), {
      ...{ role: 'EXECUTOR', cityId: TEST_CITY, unitIds: [unit.id] },
    });
    const title = `Complaint No. ${number}`;

    const page = await newBrowser(browser, PHONE);
    // The address of the list survives signing in.
    await page.goto(`${url('servicePortal')}/complaints?status=OPEN`);
    await signIn(page, person.email, STAFF_PASSWORD);
    await press(page, 'Use a recovery code');
    await fill(page, 'Recovery code', person.recoveryCodes[0] ?? '');
    await press(page, 'Sign in');
    await onScreen(page, 'Complaints');
    await expect(page).toHaveURL(/\?status=OPEN$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.getByRole('link', { name: title, exact: true }).tap();
    await onScreen(page, title);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

    // AC-52: only a real browser draws the map.
    await page.locator('canvas').scrollIntoViewIfNeeded();
    await expect
      .poll(async () => (await highlighted(page)).width, { timeout: 15_000 })
      .toBeGreaterThan(40);

    await page.getByRole('button', { name: 'Take', exact: true }).tap();
    await expect(page.getByText('You took the complaint.')).toBeFocused();
    await page.getByRole('button', { name: 'Mark as resolved' }).tap();
    const form = page.getByRole('form', { name: 'Mark as resolved' });
    const send = form.getByRole('button', { name: 'Mark as resolved' });
    await expect(send).toHaveAccessibleDescription('Add at least one photo or video.');
    await form.getByLabel('Choose files').setInputFiles([
      { name: 'after.jpg', mimeType: 'image/jpeg', buffer: await photoBytes() },
      { name: 'work.mp4', mimeType: 'video/mp4', buffer: await videoBytes() },
    ]);
    const files = form.getByRole('list', { name: 'Evidence' });
    await expect(files.getByRole('listitem')).toHaveCount(2);
    // The video takes a moment: until then the reason stands at the button.
    await expect(files.getByText('Processing')).not.toHaveCount(0);
    await expect(send).toHaveAccessibleDescription('Wait until every file is ready.');
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await expect(files.getByText('Ready')).toHaveCount(2, { timeout: 60_000 });
    await expect(send).not.toHaveAttribute('aria-disabled');
    await form.getByLabel('Comment (optional)').fill('The hole is filled');
    await send.tap();
    const question = page.getByRole('alertdialog', {
      name: `Mark complaint No. ${number} as resolved?`,
    });
    await expect(question).toContainText('The evidence will be public.');
    await question.getByRole('button', { name: 'Mark as resolved' }).tap();
    await expect(page.getByText('Complaint resolved.')).toBeFocused();
    const evidence = page.getByRole('list', { name: 'Evidence' });
    await expect(evidence.getByRole('listitem')).toHaveCount(2);
    await expect(page.getByText('The hole is filled').first()).toBeVisible();
    const overflow = () => document.documentElement.scrollWidth - window.innerWidth;
    expect(await page.evaluate(overflow)).toBeLessThanOrEqual(0);

    await page.getByRole('link', { name: 'Back to the list' }).tap();
    await onScreen(page, 'Complaints');
    await expect(page).toHaveURL(/complaints\?status=OPEN$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);

    const guest = await newBrowser(browser);
    await guest.goto(`${url('citizenWeb')}/complaints/${id}`);
    await expect(guest.getByRole('main')).toContainText('Resolved');
    const shown = guest.getByRole('list', { name: 'Evidence' });
    await expect(shown.getByRole('listitem')).toHaveCount(2);
    const seen = shown.getByRole('img');
    await expect
      .poll(() => seen.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
    // The video is a player with a preview. A broken preview would leave it black without an error.
    const width = await shown.locator('video').evaluate(async (video: HTMLVideoElement) => {
      const preview = new Image();
      preview.src = video.poster;
      await preview.decode();
      return preview.naturalWidth;
    });
    expect(width).toBeGreaterThan(0);
    await expect(guest.getByText('The hole is filled')).toHaveCount(0);
  },
);
