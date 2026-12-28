// The measuring scripts write and load a system hard, so they accept only a disposable one.
import { assertOwnTargets } from '../../tools/backup/test/support/targets.ts';

/** The settings with these names. Refuses a missing one and every address of a shared system. */
export function ownAddresses(...names) {
  const found = {};
  for (const name of names) {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    if (!name.endsWith('_PORT') && !URL.canParse(value)) {
      throw new Error(`Refusing to use the address in ${name}`);
    }
    found[name] = value;
  }
  assertOwnTargets(found);
  return found;
}
