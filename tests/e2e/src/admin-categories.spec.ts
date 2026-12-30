import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { CITY_B, rootRecoveryCode } from 'api-tests/fixtures/people';
import { ROOT, url } from 'api-tests/stack';
import { fill, follow, newBrowser, onScreen, press, signIn } from './fixtures/browser.ts';

/** E2E-10: the panel itself, its proxy, its cookie and its origin. The city is left as it was. */
test(
  'stage1-admin-categories AC-01 AC-04 AC-07 AC-08 ADM-06 ADM-07: a category from adding to deleting',
  { tag: '@main' },
  async ({ browser }) => {
    const page = await newBrowser(browser);
    const name = `Street furniture ${randomBytes(3).toString('hex')}`;
    const title = 'Categories: Second Test City';

    // The address that was asked for survives signing in.
    await page.goto(`${url('adminPanel')}/cities/${CITY_B}`);
    await signIn(page, ROOT.email, ROOT.password);
    await press(page, 'Use a recovery code');
    await fill(page, 'Recovery code', rootRecoveryCode());
    await press(page, 'Sign in');
    await onScreen(page, title);
    await follow(page, 'All cities');
    await onScreen(page, 'Cities');
    await follow(page, 'Second Test City');
    await onScreen(page, title);
    const cards = page
      .getByRole('table', { name: 'Categories' })
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader') });
    await expect(cards).toHaveCount(5);

    await press(page, 'Add category');
    const form = page.getByRole('dialog', { name: 'New category' });
    await fill(page, 'Name in Ukrainian', `Вуличні меблі ${name.slice(-6)}`);
    await fill(page, 'Name in English', name);
    await fill(page, 'Examples in Ukrainian', 'Зламана лавка');
    await fill(page, 'Examples in English', 'Broken bench');
    await form.getByLabel('Main department').selectOption({ label: 'Road service' });
    await press(page, 'Save');
    await expect(page.getByText(`Category added: ${name}.`)).toBeVisible();
    await expect(form).toHaveCount(0);
    await expect(cards).toHaveCount(6);
    const card = cards.last();
    await expect(card).toContainText(name);
    await expect(card).toContainText('Road service');
    await expect(card).toContainText('Enabled');

    await press(page, `Disable: ${name}`);
    await page.getByRole('dialog').getByRole('button', { name: 'Disable', exact: true }).click();
    await expect(page.getByText(`Category disabled: ${name}.`)).toBeVisible();
    await expect(card).toContainText('Disabled');

    await press(page, `Delete: ${name}`);
    const question = page.getByRole('dialog', { name: 'Delete the category?' });
    const confirm = question.getByRole('button', { name: 'Delete', exact: true });
    await confirm.click();
    await expect(question.getByRole('alert')).toContainText('10 seconds after it was disabled');
    await expect(async () => {
      await confirm.click({ timeout: 1_000 });
      await expect(page.getByText(`Category deleted: ${name}.`)).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 25_000 });
    await expect(cards).toHaveCount(5);

    await press(page, 'Sign out');
    await onScreen(page, 'Sign in');
    await expect(page.getByText('Your session has ended')).toHaveCount(0);
    await page.goto(`${url('adminPanel')}/cities/${CITY_B}`);
    await onScreen(page, 'Sign in');
  },
);
