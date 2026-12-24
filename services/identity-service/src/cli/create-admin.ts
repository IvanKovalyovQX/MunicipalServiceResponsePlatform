import { systemClock } from '@msrp/service-kit';
import { CommandError, createFirstPlatformAdmin } from '../application/platform-admin.ts';
import { readCommonPasswords } from '../start.ts';
import { readOptions, readPassword, runCommand } from './command.ts';

const USAGE = 'pnpm staff:create-admin -- --email <address> --name "<name>" --locale uk|en';

await runCommand(async (db) => {
  const { email, name, locale } = readOptions(['email', 'name', 'locale'], USAGE);
  if (locale !== 'uk' && locale !== 'en') throw new CommandError(`Usage: ${USAGE}`);
  const password = await readPassword('Password (not shown): ');
  const input = { email, name, locale, password } as const;
  await createFirstPlatformAdmin(db, systemClock, readCommonPasswords(), input);
  return 'The platform admin is created. 2FA is set up at the first sign-in.';
});
