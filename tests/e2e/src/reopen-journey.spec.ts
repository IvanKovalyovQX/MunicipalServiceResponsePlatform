import { expect, test, type Page } from '@playwright/test';
import { TEXT } from 'api-tests/fixtures/complaints';
import { TEST_CITY } from 'api-tests/fixtures/map';
import { photoBytes } from 'api-tests/fixtures/media';
import { decidable, ownPage } from 'api-tests/fixtures/moderation';
import {
  activeStaff,
  PASSWORD,
  rootVisitor,
  signedInResident,
  STAFF_PASSWORD,
  type StaffPerson,
} from 'api-tests/fixtures/people';
import { card, done, evidence, unitNamed } from 'api-tests/fixtures/staff-work';
import { url } from 'api-tests/stack';
import { fill, newBrowser, onScreen, press, signIn } from './fixtures/browser.ts';

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const REASON = 'The hole is back';

async function enterPortal(page: Page, person: StaffPerson, path: string): Promise<void> {
  await page.goto(`${url('servicePortal')}${path}`);
  await signIn(page, person.email, STAFF_PASSWORD);
  await press(page, 'Use a recovery code');
  await fill(page, 'Recovery code', person.recoveryCodes[0] ?? '');
  await press(page, 'Sign in');
}
const region = (page: Page, heading: string) =>
  page
    .locator('section', { has: page.getByRole('heading', { name: heading, exact: true }) })
    .last();

/** E2E-8: from a decision about the evidence to a reopened and again resolved complaint. */
test(
  'stage1-moderation AC-49 AC-51 PRV-06 LIF-09: hidden, reopened and resolved again',
  { tag: '@main' },
  async ({ browser }) => {
    const [unit, resident, root] = await Promise.all([
      unitNamed('Road'),
      signedInResident(),
      rootVisitor(),
    ]);
    const [admin, executor] = await Promise.all([
      activeStaff(root, { role: 'PORTAL_ADMIN', cityId: TEST_CITY }),
      activeStaff(root, { role: 'EXECUTOR', cityId: TEST_CITY, unitIds: [unit.id] }),
    ]);
    const { id } = await decidable(resident.visitor, unit, {}, 1);
    const proofs = [await evidence(executor), await evidence(executor)];
    await done(executor, id, 'take');
    await done(executor, id, 'close', { evidenceMediaIds: proofs });
    const { number } = await card(executor, id);
    const title = `Complaint No. ${number}`;

    // The portal admin shows the content, and hides one of two photos of the result.
    const portal = await newBrowser(browser);
    await enterPortal(portal, admin, '/moderation');
    await onScreen(portal, 'Moderation');
    await portal.getByRole('link', { name: title, exact: true }).click();
    await onScreen(portal, title);
    const form = portal.getByRole('form', { name: 'What the public sees' });
    const choose = (group: string | RegExp, choice: string) =>
      form.getByRole('group', { name: group }).getByRole('radio', { name: choice }).check();
    await choose('Description', 'Show');
    await choose('Photo 1 of 1', 'Show');
    await choose(/^Evidence · Resolved .* · Photo 1 of 2$/, 'Hide');
    await form.getByLabel('Comment on hiding evidence').fill('A face can be seen');
    await form.getByRole('button', { name: 'Save decision' }).click();
    await expect(portal.getByText('Decision saved.')).toBeFocused();

    const guest = await newBrowser(browser);
    await guest.goto(`${url('citizenWeb')}/complaints/${id}`);
    await expect(guest.getByText(TEXT)).toBeVisible();
    await expect(guest.getByText('Some evidence is not shown.')).toBeVisible();
    const shown = guest.getByRole('list', { name: 'Evidence', exact: true }).getByRole('img');
    await expect(shown).toHaveCount(1);
    await expect(guest.getByText('A face can be seen')).toHaveCount(0);

    // The author, on a phone far away from the city.
    const phone = await newBrowser(browser, { ...PHONE, timezoneId: 'America/New_York' });
    await phone.goto(`${url('citizenWeb')}/my-complaints/${id}`);
    await phone.getByRole('main').getByRole('link', { name: 'Sign in' }).tap();
    await signIn(phone, resident.email, PASSWORD);
    await onScreen(phone, title);
    const { reopenUntil = '' } = await ownPage(resident.visitor, id);
    const inZone = (timeZone: string) =>
      new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone }).format(
        new Date(reopenUntil),
      );
    expect(inZone('Europe/Kyiv')).not.toBe(inZone('America/New_York'));
    const end = `You can reopen this until ${inZone('Europe/Kyiv')}`;
    await expect(phone.getByText(end, { exact: true })).toBeVisible();
    await expect(phone.getByText('Not shown to the public')).toHaveCount(1);
    await phone.getByRole('button', { name: 'Reopen' }).tap();
    const reason = phone.getByLabel('Reason for reopening');
    await expect(reason).toBeFocused();
    await phone.getByRole('button', { name: 'Send' }).tap();
    await expect(phone.getByText('Write why you are reopening the complaint.')).toBeVisible();
    await reason.fill(REASON);
    await phone.getByRole('button', { name: 'Send' }).tap();
    await expect(phone.getByText('Your complaint has been reopened.')).toBeFocused();
    await expect(phone.getByText('Waiting', { exact: true })).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Reopen' })).toHaveCount(0);
    const before = region(phone, 'Earlier evidence');
    await expect(before).toContainText(REASON);
    await expect(before.getByRole('img')).toHaveCount(2);
    const overflow = () => document.documentElement.scrollWidth - window.innerWidth;
    expect(await phone.evaluate(overflow)).toBeLessThanOrEqual(0);

    // The executor reads why, and needs a new photo.
    const work = await newBrowser(browser);
    await enterPortal(work, executor, `/complaints/${id}`);
    await onScreen(work, title);
    await expect(work.getByText('Reopened', { exact: true })).toBeVisible();
    await expect(work.getByRole('list', { name: 'History of actions' })).toContainText(REASON);
    await press(work, 'Take');
    await expect(work.getByText('You took the complaint.')).toBeFocused();
    await press(work, 'Mark as resolved');
    const closing = work.getByRole('form', { name: 'Mark as resolved' });
    await closing.getByLabel('Choose files').setInputFiles({
      ...{ name: 'again.jpg', mimeType: 'image/jpeg', buffer: await photoBytes() },
    });
    const send = closing.getByRole('button', { name: 'Mark as resolved' });
    await expect(send).not.toHaveAttribute('aria-disabled', { timeout: 60_000 });
    await send.click();
    await work.getByRole('alertdialog').getByRole('button', { name: 'Mark as resolved' }).click();
    await expect(work.getByText('Complaint resolved.')).toBeFocused();

    // Everybody sees the new photo, and of the earlier ones only what is not hidden.
    await guest.reload();
    await expect(shown).toHaveCount(1);
    const earlier = region(guest, 'Earlier evidence').getByRole('img');
    await expect(earlier).toHaveCount(1);
    for (const image of [shown, earlier]) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((it: HTMLImageElement) => it.naturalWidth))
        .toBeGreaterThan(0);
    }
    await expect(guest.getByText(REASON)).toHaveCount(0);
  },
);
