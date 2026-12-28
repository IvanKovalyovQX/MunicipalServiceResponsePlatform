import type { Unit } from '@msrp/contracts';
import { expect, test, type Page } from '@playwright/test';
import { submitted, TEXT } from 'api-tests/fixtures/complaints';
import { TEST_CITY } from 'api-tests/fixtures/map';
import { PASSWORD, rootVisitor, signedInResident, type Resident } from 'api-tests/fixtures/people';
import { done, member, placeOf, unitNamed } from 'api-tests/fixtures/staff-work';
import { url } from 'api-tests/stack';
import { newBrowser, onScreen, press, signIn } from './fixtures/browser.ts';

interface Submitted {
  readonly author: Resident;
  readonly unit: Unit;
  readonly place: Awaited<ReturnType<typeof placeOf>>;
  readonly id: string;
  readonly number: number;
}
/** AC-53: from the history of the object to the own page, and from there back to the map. */
async function findOwn(page: Page, { author, unit, place, id, number }: Submitted): Promise<void> {
  const object =
    `${url('citizenWeb')}/cities/${TEST_CITY}/districts/${unit.districtId}` +
    `?object=${place.objectId}`;
  await page.goto(object);
  const window = page.getByRole('dialog');
  await expect(window.getByRole('list', { name: 'In progress and waiting' })).toBeVisible();
  await expect(window.getByRole('link', { name: 'Your complaint' })).toHaveCount(0);
  await window.getByRole('link', { name: 'Sign in' }).first().click();
  await signIn(page, author.email, PASSWORD);
  await expect(page).toHaveURL(object);
  const mark = window.getByRole('link', { name: 'Your complaint' });
  await expect(mark).toHaveCount(1);
  await mark.click();
  await onScreen(page, `Complaint No. ${number}`);
  await expect(page).toHaveURL(`${url('citizenWeb')}/my-complaints/${id}`);
  const link = page.getByRole('main').getByRole('link', { name: /Street/ });
  const title = await link.innerText();
  await link.click();
  await expect(page).toHaveURL(object);
  await expect(window).toHaveAccessibleName(title);
}

/** E2E-9: what a subscriber of a rejected complaint sees, and how an author finds the own one. */
test(
  'stage1-moderation AC-52 AC-53 HIS-05 HIS-07: the own complaint, and a followed one that is rejected',
  { tag: '@main' },
  async ({ browser }) => {
    const [unit, author, follower, root] = await Promise.all([
      unitNamed('Road'),
      signedInResident(),
      signedInResident(),
      rootVisitor(),
    ]);
    const place = await placeOf(unit, 2);
    const { id, number } = await submitted(author.visitor, place);
    await findOwn(await newBrowser(browser), { author, unit, place, id, number });
    await follower.visitor.call('PUT', `/complaints/${id}/subscription`, undefined, 204);
    const executor = await member(root, 'EXECUTOR', { units: [unit] });
    await done(executor, id, 'reject', { reason: 'SPAM', comment: 'Only for the author' });

    const page = await newBrowser(browser);
    const address = `${url('citizenWeb')}/complaints/${id}`;
    const missing = 'This complaint does not exist or is not public.';
    await page.goto(address);
    await expect(page.getByText(missing)).toBeVisible();
    await page.getByRole('link', { name: 'If you follow this complaint, sign in.' }).click();
    await signIn(page, follower.email, PASSWORD);
    await expect(page).toHaveURL(address);
    await expect(page.getByText('Rejected', { exact: true })).toBeVisible();
    await expect(page.getByText('Reason for rejection: Spam')).toBeVisible();
    const main = page.getByRole('main');
    await expect(main).not.toContainText(TEXT);
    await expect(main).not.toContainText('Only for the author');
    await press(page, 'Unsubscribe');
    await expect(page.getByText(missing)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.reload();
    await expect(page.getByText(missing)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unsubscribe' })).toHaveCount(0);
  },
);
