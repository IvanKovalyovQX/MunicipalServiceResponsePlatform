import { BackupFolder } from './adapters/backup-folder.ts';
import { RunningSystem } from './adapters/linked-accounts.ts';
import { verifySource } from './adapters/source-databases.ts';
import type { Context } from './context.ts';
import { findListSources, readDeletedAccounts, sourceLine } from './deletion-list.ts';
import { refuse, type ExitCode } from './domain/failure.ts';
import { dataTimeOf, requireSetName } from './restore.ts';

const SHOWN = 20;

/** After a restore and the start of the services: proves that the clean-up has ended. Reads only. */
export async function verify(context: Context, set: string): Promise<ExitCode> {
  const { settings, print, signal, step } = context;
  requireSetName(set);
  const { source, backupKey: key } = settings;
  step('opening the backup folder');
  const place = { ...context, configured: settings.folder };
  const folder = await BackupFolder.open(place, 'verify', print);
  try {
    if (!(await folder.sets()).some(({ name }) => name === set)) {
      throw refuse(`There is no backup ${set} in the folder`);
    }
    step('reading the backup');
    const manifest = await folder.readManifest(set, key);
    step('connecting to the databases');
    await verifySource(source, signal);
    const lists = await findListSources(folder, key);
    print(sourceLine(lists));
    for (const name of lists.unreadable) print(`WARNING: ${name} cannot be read`);
    const deleted = await readDeletedAccounts(context, folder, key, lists);

    step('looking for deleted accounts and unfinished files');
    const system = new RunningSystem(source, signal);
    const linked = await system.countLinked(deleted.map(({ id }) => id));
    const files = await system.hangingFiles(dataTimeOf(manifest));
    if (linked === 0 && files.length === 0) {
      print(`Verified: ${deleted.length} deleted accounts are unlinked, no file hangs`);
      return 0;
    }
    print(
      `Not finished: ${linked} accounts still linked, ${files.length} files still processing. ` +
        'Start the services and run this again in a few minutes',
    );
    for (const { mediaId, complaintId } of files.slice(0, SHOWN)) {
      print(`  file ${mediaId}${complaintId ? ` of complaint ${complaintId}` : ''}`);
    }
    if (files.length > SHOWN) print(`  and ${files.length - SHOWN} more`);
    return 1;
  } finally {
    await folder.release();
  }
}
