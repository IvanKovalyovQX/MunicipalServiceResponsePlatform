import { expect, test as setup } from '@playwright/test';
import { enrol, saveRoot, saveRootCodes } from 'api-tests/fixtures/people';
import { ROOT } from 'api-tests/stack';

setup('the first platform admin exists', async () => {
  const { visitor, recoveryCodes } = await enrol(ROOT.email, ROOT.password);
  const cookie = await visitor.cookie('__Host-msrp_staff');
  expect(cookie).toBeTruthy();
  saveRoot(cookie ?? '');
  saveRootCodes(recoveryCodes);
});
