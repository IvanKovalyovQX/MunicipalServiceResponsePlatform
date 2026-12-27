import { BackupFolder } from './adapters/backup-folder.ts';
import type { Context } from './context.ts';
import type { BackupKey } from './domain/crypto.ts';
import { Failure, type ExitCode } from './domain/failure.ts';
import { filesToRemove, setsToRemove } from './domain/retention.ts';

export async function prune(context: Context): Promise<ExitCode> {
  const { settings, print, step, signal, clock } = context;
  const [key, days] = [settings.backupKey, settings.retentionDays];
  step('opening the backup folder');
  const folder = await BackupFolder.open(
    { ...context, configured: settings.folder },
    'prune',
    print,
  );
  try {
    step('reading the backups');
    const sets = await folder.sets();
    const { remove, keptOld } = await setsToRemove(sets, { now: clock.now(), days }, ({ name }) =>
      isGood(folder, name, key, signal),
    );
    step('removing old backups');
    for (const { name } of remove) {
      signal.throwIfAborted();
      await folder.removeSet(name);
      print(`Removed ${name}`);
    }
    if (keptOld.length > 0) {
      print(
        `WARNING: ${keptOld.length} backups are older than ${days} days and stay, because no newer backup has passed the check. ` +
          'They may hold data of deleted accounts. Run: pnpm backup:create, then pnpm backup:check, then this command again',
      );
    }

    const kept = sets.filter((set) => !remove.includes(set));
    const manifests = await Promise.all(
      kept.map(({ name }) =>
        folder.readManifest(name, key).catch((error: unknown) => {
          if (!(error instanceof Failure)) throw error;
          print(error.message);
          return null;
        }),
      ),
    );
    // Their files are unknown, exactly as with a manifest that cannot be read.
    const strangers = await folder.strangers();
    for (const name of strangers) {
      print(
        `${JSON.stringify(name)} in the folder of the backups is not known. ` +
          'If it is a backup that was renamed or moved, or a link to one, put the backup back under its old name: ' +
          'without it there, this command removes its photos and videos. Take it away only if it is no backup',
      );
    }
    const known = [...manifests, ...strangers.map(() => null)];
    const files = filesToRemove(await folder.storedFiles(), known);
    for (const name of files) await folder.removeFile(name);
    print(
      `Backups removed ${remove.length}, kept ${kept.length}. Stored files removed ${files.length}`,
    );
    if (!known.includes(null)) return 0;
    print('Failed: not every kept backup can be read, so no stored file was removed');
    return 1;
  } finally {
    await folder.release();
  }
}

async function isGood(folder: BackupFolder, name: string, key: BackupKey, signal: AbortSignal) {
  if (!(await folder.checkRecord(name, key))) return false;
  try {
    await folder.verifyStored(await folder.readManifest(name, key), signal);
    return true;
  } catch (error) {
    if (error instanceof Failure) return false;
    throw error;
  }
}
