import { systemClock } from '@msrp/service-kit';
import { resetPlatformAdminTwoFactor } from '../application/platform-admin.ts';
import { readOptions, runCommand } from './command.ts';

await runCommand(async (db) => {
  const { email } = readOptions(['email'], 'pnpm staff:reset-admin-2fa -- --email <address>');
  await resetPlatformAdminTwoFactor(db, systemClock, email);
  return '2FA is reset and all sessions are ended. The next sign-in sets up a new key.';
});
