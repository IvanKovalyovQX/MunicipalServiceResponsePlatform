import { BackupFolder } from './adapters/backup-folder.ts';
import { RunningSystem } from './adapters/linked-accounts.ts';
import { verifySource } from './adapters/source-databases.ts';
import type { Context } from './context.ts';
import { findListSources, readDeletedAccounts, sourceLine } from './deletion-list.ts';
import { refuse, type ExitCode } from './domain/failure.ts';
import { compareStatistics } from './domain/statistics.ts';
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
    step('comparing the statistics');
    const statistics = compareStatistics(await system.statistics());
    // One event that can never be counted must not keep the whole platform closed.
    if (statistics.kind === 'INCOMPLETE') {
      print(
        'WARNING: the statistics are incomplete: analytics-service refused events of the history. ' +
          `Statistics differ or are missing for ${statistics.ids.length} complaints. ` +
          'Its log names the event IDs',
      );
    }
    const isBlocked = statistics.kind === 'BUILDING' || statistics.kind === 'DIFFER';
    if (linked === 0 && files.length === 0 && !isBlocked) {
      const agreed =
        statistics.kind === 'AGREE'
          ? `, the statistics agree with ${statistics.complaints} complaints`
          : '';
      print(`Verified: ${deleted.length} deleted accounts are unlinked, no file hangs${agreed}`);
      return 0;
    }
    const parts = [`${linked} accounts still linked`, `${files.length} files still processing`];
    if (statistics.kind === 'BUILDING') parts.push('the statistics are still being built');
    if (statistics.kind === 'DIFFER') {
      parts.push(`statistics differ or are missing for ${statistics.ids.length} complaints`);
    }
    print(
      `Not finished: ${parts.join(', ')}. Start the services and run this again in a few minutes`,
    );
    const list = (lines: readonly string[]) => {
      for (const line of lines.slice(0, SHOWN)) print(`  ${line}`);
      if (lines.length > SHOWN) print(`  and ${lines.length - SHOWN} more`);
    };
    list(
      files.map(
        ({ mediaId, complaintId }) =>
          `file ${mediaId}${complaintId ? ` of complaint ${complaintId}` : ''}`,
      ),
    );
    if (statistics.kind === 'DIFFER') list(statistics.ids.map((id) => `complaint ${id}`));
    return 1;
  } finally {
    await folder.release();
  }
}
