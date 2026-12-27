import { link, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { refuse } from '../domain/failure.ts';

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Somebody else's process is alive too.
    return (error as { code?: string }).code === 'EPERM';
  }
};

/** After a crash another program can have the same number, and only a person can tell. */
const isHeld = (path: string) =>
  refuse(`Another backup command is running. If none is, remove the file ${path}`);

const codeOf = (error: unknown) => (error as { code?: string }).code;

/**
 * Holds the folder for one command. The lock appears with its content in one step, so nobody ever
 * reads an empty one. Returns the release.
 */
export async function takeLock(
  folder: string,
  print: (line: string) => void,
): Promise<() => Promise<void>> {
  const path = join(folder, '.lock');
  const own = `${path}.${process.pid}`;
  const read = () => readFile(path, 'utf8').catch(() => null);
  await writeFile(own, `${process.pid}\n`, { mode: 0o600 });
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await link(own, path);
        return async () => {
          if ((await read()) === `${process.pid}\n`) await rm(path, { force: true });
        };
      } catch (error) {
        if (codeOf(error) !== 'EEXIST') throw error;
      }
      const holder = await read();
      if (holder === null) continue;
      const pid = Number(holder.trim());
      if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && isAlive(pid)) {
        throw isHeld(path);
      }
      // Moved away first: two commands may both see the old lock, and only one can move it.
      const old = `${path}.old.${process.pid}`;
      await rename(path, old).catch(() => undefined);
      const moved = await readFile(old, 'utf8').catch(() => null);
      if (moved !== null && moved !== holder) await link(old, path).catch(() => undefined);
      else if (moved !== null) print('The last command did not end properly. Its lock is removed');
      await rm(old, { force: true });
    }
    throw isHeld(path);
  } finally {
    await rm(own, { force: true });
  }
}
