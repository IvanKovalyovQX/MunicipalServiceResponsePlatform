import { expect, test as setup } from '@playwright/test';
import { ROOT } from '../stack/env.ts';
import { enrol, saveRoot } from './fixtures/people.ts';

setup('the first platform admin signs in and sets up 2FA', async () => {
  const { visitor } = await enrol(ROOT.email, ROOT.password);
  const cookie = await visitor.cookie('__Host-msrp_staff');
  expect(cookie).toBeTruthy();
  saveRoot(cookie ?? '');
});
