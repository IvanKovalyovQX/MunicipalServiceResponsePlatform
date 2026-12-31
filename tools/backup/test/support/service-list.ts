import { glob } from 'node:fs/promises';
import { dirname } from 'node:path';
import { SERVICES, type Service } from './services.ts';

/** Versions of stage 1 do not have it. Every other one has all the rest. */
const NEW: readonly Service[] = ['analytics'];

export const folderNameOf = (service: Service) =>
  service === 'gateway' ? 'api-gateway' : `${service}-service`;

/**
 * Which services a copy of the repository can start, by the names of its folders in `services`.
 * Another missing one means that the folder is not a whole copy.
 */
export function servicesOf(folders: readonly string[], isThisCopy: boolean) {
  const missing = SERVICES.filter((it) => !folders.includes(folderNameOf(it)));
  const wrong = missing.filter((it) => isThisCopy || !NEW.includes(it));
  if (wrong.length > 0) {
    throw new Error(`The copy has no ${wrong.map(folderNameOf).join(', ')}`);
  }
  return { present: SERVICES.filter((it) => !missing.includes(it)), missing };
}

/**
 * The folders of the services in a copy. Going to an older version leaves the folder of a newer
 * service behind, with its installed packages only.
 */
export async function serviceFoldersIn(code: string): Promise<string[]> {
  const folders: string[] = [];
  for await (const file of glob('*/package.json', { cwd: `${code}/services` })) {
    folders.push(dirname(file));
  }
  return folders;
}
