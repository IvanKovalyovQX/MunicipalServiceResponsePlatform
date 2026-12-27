import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** A file system of 32 MB in a folder of the test. */
export async function attachSmallDisk(
  folder: string,
): Promise<{ readonly path: string; remove(): Promise<void> }> {
  const path = join(folder, 'disk');
  await mkdir(path);
  if (process.platform === 'darwin') {
    const image = join(folder, 'disk.dmg');
    await run('hdiutil', ['create', '-size', '32m', '-fs', 'HFS+', '-volname', 'bktest', image]);
    await run('hdiutil', ['attach', '-nobrowse', '-owners', 'on', '-mountpoint', path, image]);
    return { path, remove: async () => void (await run('hdiutil', ['detach', '-force', path])) };
  }
  const owner = `uid=${process.getuid?.()},gid=${process.getgid?.()}`;
  await run('sudo', ['mount', '-t', 'tmpfs', '-o', `size=32m,mode=0700,${owner}`, 'tmpfs', path]);
  return { path, remove: async () => void (await run('sudo', ['umount', path])) };
}
