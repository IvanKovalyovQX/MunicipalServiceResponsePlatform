import type { BackupFolder } from './adapters/backup-folder.ts';
import { CheckContainer } from './adapters/check-container.ts';
import { measureStored, unseal } from './adapters/sealed-files.ts';
import type { Context } from './context.ts';
import { ROLES, type BackupKey } from './domain/crypto.ts';
import { Failure } from './domain/failure.ts';
import type { Manifest } from './domain/manifest.ts';

export interface DeletedAccount {
  readonly id: string;
  readonly deletedAt: Date;
}
export interface ListSources {
  /** Newest first, at least one. */
  readonly readable: readonly [Manifest, ...Manifest[]];
  /** Sets that cannot be read. Deletions that only they hold are lost. */
  readonly unreadable: readonly string[];
}

const ACCOUNTS = 'public.citizen';

/**
 * Every finished set whose list of deleted accounts can be read (D-11). The newest alone is not
 * enough: it can be a backup of a system that had already lost accounts.
 */
export async function findListSources(folder: BackupFolder, key: BackupKey): Promise<ListSources> {
  const readable: Manifest[] = [];
  const unreadable: string[] = [];
  for (const { name } of (await folder.sets()).reverse()) {
    const manifest = await folder.readManifest(name, key).catch((error: unknown) => {
      if (error instanceof Failure) return null;
      throw error;
    });
    if (manifest && (await hasList(folder, manifest))) readable.push(manifest);
    else unreadable.push(name);
  }
  const [newest, ...older] = readable;
  // Never an empty list: that would mean that nobody has deleted an account.
  if (!newest) {
    throw new Failure('Failed: no backup with a readable list of deleted accounts was found');
  }
  return { readable: [newest, ...older], unreadable };
}

async function hasList(folder: BackupFolder, { set, databases }: Manifest): Promise<boolean> {
  const { dump, rows, storedSize, storedSha256 } = databases.identity;
  if (!Object.hasOwn(rows, ACCOUNTS)) return false;
  const found = await measureStored(folder.inSet(set, dump));
  return found?.size === storedSize && found.sha256 === storedSha256;
}

/** What the operator reads about the lists. */
export function sourceLine({ readable: [newest, ...older] }: ListSources): string {
  const more = older.length === 1 ? ' and 1 older backup' : ` and ${older.length} older backups`;
  return `Deleted accounts are taken from ${newest.set}${older.length > 0 ? more : ''}`;
}

/** An account is deleted when any list says so, since the first time that a list names. */
export function mergeLists(lists: readonly (readonly DeletedAccount[])[]): DeletedAccount[] {
  const merged = new Map<string, DeletedAccount>();
  for (const account of lists.flat()) {
    const known = merged.get(account.id);
    if (!known || account.deletedAt < known.deletedAt) merged.set(account.id, account);
  }
  return [...merged.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Reads the lists one after another in a server that nobody can reach, as a check does. */
export async function readDeletedAccounts(
  { settings, signal, step }: Context,
  folder: BackupFolder,
  key: BackupKey,
  { readable }: ListSources,
): Promise<DeletedAccount[]> {
  step('reading the lists of deleted accounts');
  await CheckContainer.removeLeftovers(folder);
  const container = new CheckContainer(folder, settings.checkMemoryMb, signal);
  try {
    await container.start();
    const lists: DeletedAccount[][] = [];
    for (const manifest of readable) {
      step(`reading the list of deleted accounts of ${manifest.set}`);
      lists.push(await readList(container, folder, key, manifest));
    }
    return mergeLists(lists);
  } finally {
    await container.remove();
  }
}

/** The dump is intact. If it does not load now, nobody may take its list for an empty one. */
async function readList(
  container: CheckContainer,
  folder: BackupFolder,
  key: BackupKey,
  { set, databases }: Manifest,
): Promise<DeletedAccount[]> {
  const { dump, rows } = databases.identity;
  const content = unseal(folder.inSet(set, dump), key, ROLES.dump(set, 'identity'));
  await container.restore('identity', content, Object.keys(rows)).catch((error: unknown) => {
    if (error instanceof Failure) throw new Failure(`${error.message}. Backup ${set}`);
    throw error;
  });
  const found = await container.query<{ id: string; deleted_at: string }>(
    'identity',
    'SELECT id, deleted_at FROM citizen WHERE deleted_at IS NOT NULL ORDER BY id',
  );
  // Its data is in memory, and the next one needs the room.
  await container.drop('identity');
  return found.map(({ id, deleted_at }) => ({ id, deletedAt: new Date(deleted_at) }));
}
