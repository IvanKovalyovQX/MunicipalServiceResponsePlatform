import type { District } from '@msrp/contracts';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { linksIn, newestEmail } from 'api-tests/fixtures/mail';
import {
  activeStaff,
  CITY_A,
  codeFor,
  listAll,
  newAddress,
  PASSWORD,
  rootVisitor,
  signedInResident,
  STAFF_PASSWORD,
} from 'api-tests/fixtures/people';
import { Visitor } from 'api-tests/fixtures/visitor';
import { url } from 'api-tests/stack';

/** A separate browser of a separate person, in English. */
async function newBrowser(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('msrp.locale', 'en'));
  return context.newPage();
}

async function districtPage(): Promise<string> {
  const [district] = await listAll<District>(await Visitor.open(), `/cities/${CITY_A}/districts`);
  return `${url('citizenWeb')}/cities/${CITY_A}/districts/${district?.id}`;
}

async function emailLink(address: string): Promise<string> {
  const [link] = linksIn(await newestEmail(address));
  if (!link) throw new Error('The email has no link');
  return link;
}

const fill = (page: Page, label: string, value: string) =>
  page.getByLabel(label, { exact: true }).fill(value);
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const follow = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();

/** Screens share field names, so a test must not type before the next screen is there. */
const onScreen = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await onScreen(page, 'Sign in');
  await fill(page, 'Email', email);
  await fill(page, 'Password', password);
  await press(page, 'Sign in');
}

test('AC-25 AUTH-05: register on a district page, confirm elsewhere, land there', async ({
  browser,
}) => {
  const start = await districtPage();
  const email = newAddress('journey');
  const first = await newBrowser(browser);
  await first.goto(start);
  await follow(first, 'Sign in');
  await onScreen(first, 'Sign in');
  await follow(first, 'Create an account');
  await onScreen(first, 'Create an account');
  await fill(first, 'Email', email);
  await fill(first, 'Password', PASSWORD);
  await press(first, 'Register');
  await expect(first.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  const second = await newBrowser(browser);
  await second.goto(await emailLink(email));
  await expect(second.getByRole('heading', { name: 'Confirm your address' })).toBeVisible();
  // The token leaves the address bar, so it cannot be copied or reported with the address.
  expect(second.url()).not.toContain('#t=');
  await fill(second, 'Password', PASSWORD);
  await press(second, 'Confirm address');
  await expect(second.getByRole('heading', { name: 'Address confirmed' })).toBeVisible();
  await second.getByRole('main').getByRole('link').first().click();
  await signIn(second, email, PASSWORD);
  await expect(second).toHaveURL(start);
  await expect(second.getByRole('link', { name: 'Account' })).toBeVisible();
});

test('AC-24 AUTH-05: password and Google both return to the district page', async ({ browser }) => {
  const start = await districtPage();
  const { email } = await signedInResident();

  const byPassword = await newBrowser(browser);
  await byPassword.goto(start);
  await follow(byPassword, 'Sign in');
  await signIn(byPassword, email, PASSWORD);
  await expect(byPassword).toHaveURL(start);
  await expect(byPassword.getByRole('link', { name: 'Account' })).toBeVisible();

  const byGoogle = await newBrowser(browser);
  await byGoogle.goto(start);
  await follow(byGoogle, 'Sign in');
  await follow(byGoogle, 'Sign in with Google');
  await fill(byGoogle, 'Subject', `google-${email}`);
  await fill(byGoogle, 'Email', email);
  await press(byGoogle, 'Continue');
  await expect(byGoogle).toHaveURL(start);
  await expect(byGoogle.getByRole('link', { name: 'Account' })).toBeVisible();
});

test('AC-44 STF-01 STF-03 STF-05: from an access request to the portal', async ({ browser }) => {
  const portal = url('servicePortal');
  const email = newAddress('applicant');
  const applicant = await newBrowser(browser);
  await applicant.goto(`${portal}/request-access`);
  await fill(applicant, 'Full name', `Petro ${email}`);
  await fill(applicant, 'Work email', email);
  await applicant.getByLabel('Role', { exact: true }).selectOption({ label: 'Executor' });
  await applicant.getByLabel('City', { exact: true }).selectOption({ label: 'Test City' });
  await applicant.getByLabel('Electrical service, West District').check();
  await press(applicant, 'Send request');
  await expect(applicant.getByRole('heading', { name: 'Request received' })).toBeVisible();

  const person = await activeStaff(await rootVisitor(), { role: 'PORTAL_ADMIN', cityId: CITY_A });
  const approver = await newBrowser(browser);
  await approver.goto(`${portal}/requests`);
  await signIn(approver, person.email, STAFF_PASSWORD);
  await press(approver, 'Use a recovery code');
  await fill(approver, 'Recovery code', person.recoveryCodes[0] ?? '');
  await press(approver, 'Sign in');
  await onScreen(approver, 'Access requests');
  const card = approver.getByRole('article').filter({ hasText: email });
  await card.getByRole('button', { name: 'Review' }).click();
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(approver.getByText('Request approved')).toBeVisible();

  await applicant.goto(await emailLink(email));
  await fill(applicant, 'New password', STAFF_PASSWORD);
  await press(applicant, 'Save password');
  await expect(applicant.getByRole('heading', { name: 'Password saved' })).toBeVisible();
  await applicant.goto(`${portal}/sign-in`);
  await signIn(applicant, email, STAFF_PASSWORD);
  await expect(
    applicant.getByRole('heading', { name: 'Set up two-step verification' }),
  ).toBeVisible();
  const secret = await applicant.locator('code').innerText();
  await fill(applicant, 'Code from the app', codeFor(secret));
  await press(applicant, 'Check the code');

  const codes = applicant.getByRole('list', { name: 'Your recovery codes' }).getByRole('listitem');
  await expect(codes).toHaveCount(10);
  expect(new Set(await codes.allInnerTexts()).size).toBe(10);
  await press(applicant, 'Open the portal');
  await expect(applicant.getByText('Save the codes and tick this box to continue.')).toBeVisible();
  await applicant.getByLabel('I saved the codes').check();
  await press(applicant, 'Open the portal');
  await expect(applicant.getByRole('heading', { name: 'My profile' })).toBeVisible();
  await expect(applicant.getByText('Electrical service, West District')).toBeVisible();
});
