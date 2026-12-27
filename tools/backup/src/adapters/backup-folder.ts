import { randomBytes } from 'node:crypto';
import {
  access,
  constants,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, join, sep } from 'node:path';
import { CryptoError, ROLES, type BackupKey } from '../domain/crypto.ts';
import { DATABASES } from '../domain/databases.ts';
import { refuse, RefusedSet } from '../domain/failure.ts';
import { decideFolder, type FolderFacts } from '../domain/folder.ts';
import {
  dumpName,
  isStoredName,
  parseCheckRecord,
  parseManifest,
  type CheckRecord,
  type Manifest,
  type Sealed,
} from '../domain/manifest.ts';
import { isPartialName, PARTIAL, timeOfSet } from '../domain/set-name.ts';
import type { Command } from '../domain/settings.ts';
import { takeLock } from './lock.ts';
import { measureStored, seal, unsealText } from './sealed-files.ts';

const MARKER = '.msrp-backup';
const MARKER_ID = /^msrp-backup ([0-9a-f]{32})\n$/;
const MANIFEST = 'manifest.enc';
const CHECKED = 'checked.enc';
/** Everything a set can hold. Nothing else is ever deleted. */
const SET_FILES = [MANIFEST, CHECKED, `${CHECKED}${PARTIAL}`, ...DATABASES.map(dumpName)];

export interface Place {
  readonly configured: string | null;
  readonly home: string;
  readonly repository: string;
}

async function realOrPlanned(path: string): Promise<string> {
  const parent = await realpath(dirname(path)).catch(() => dirname(path));
  return realpath(path).catch(() => join(parent, basename(path)));
}

async function factsOf(path: string, place: Place): Promise<FolderFacts> {
  const repository = await realpath(place.repository);
  const isInside = (inner: string, outer: string) =>
    inner === outer || inner.startsWith(outer.endsWith(sep) ? outer : outer + sep);
  const found = await stat(path).catch(() => null);
  const isDirectory = found?.isDirectory() ?? false;
  const names = isDirectory ? await readdir(path).catch(() => ['?']) : [];
  return {
    isDefault: place.configured === null,
    exists: found !== null,
    isDirectory,
    isInsideRepository: isInside(path, repository),
    containsRepository: isInside(repository, path),
    isWritable: await access(path, constants.W_OK | constants.X_OK | constants.R_OK).then(
      () => true,
      () => false,
    ),
    mode: found?.mode ?? 0,
    isEmpty: names.length === 0,
    hasMarker: MARKER_ID.test(await readFile(join(path, MARKER), 'utf8').catch(() => '')),
  };
}

/** Makes a rename or a new file survive a power cut. */
async function flushFolder(path: string): Promise<void> {
  const folder = await open(path, constants.O_RDONLY);
  try {
    await folder.sync();
  } finally {
    await folder.close();
  }
}

/** The folder of all backups, held by this command. */
export class BackupFolder {
  private constructor(
    readonly path: string,
    readonly id: string,
    readonly release: () => Promise<void>,
  ) {}

  static async open(
    place: Place,
    command: Command,
    print: (line: string) => void,
  ): Promise<BackupFolder> {
    const chosen = place.configured ?? join(place.home, 'msrp-backups');
    const path = await realOrPlanned(chosen);
    const decision = decideFolder(await factsOf(path, place), command);
    if (decision.action === 'REFUSE') {
      const name = place.configured === null ? 'The backup folder' : 'BACKUP_DIR';
      throw refuse(`${name} ${chosen} cannot be used: ${decision.reason}`);
    }
    if (decision.action === 'MAKE') await mkdir(path, { mode: 0o700 });
    if (decision.action !== 'USE') {
      const marker = `msrp-backup ${randomBytes(16).toString('hex')}\n`;
      await writeFile(join(path, MARKER), marker, { flag: 'wx', mode: 0o600 }).catch(
        (error: { code?: string }) => {
          // Another first command was faster. Its marker counts.
          if (error.code !== 'EEXIST') throw error;
        },
      );
    }
    const release = await takeLock(path, print);
    try {
      const id = MARKER_ID.exec(await readFile(join(path, MARKER), 'utf8'))?.[1] ?? '';
      for (const name of ['files', 'sets']) {
        await mkdir(join(path, name), { mode: 0o700 }).catch(ignoreExisting);
        if (!(await lstat(join(path, name))).isDirectory()) {
          throw refuse(`${name} in the backup folder is not a folder`);
        }
      }
      return new BackupFolder(path, id, release);
    } catch (error) {
      await release();
      throw error;
    }
  }

  file = (storedName: string) => join(this.path, 'files', storedName);
  inSet = (set: string, name: string) => join(this.path, 'sets', set, name);

  /** Sets whose name says that they are finished, oldest first. */
  async sets(): Promise<{ name: string; takenAt: Date }[]> {
    return (await this.folders()).sort().flatMap((name) => {
      const takenAt = timeOfSet(name);
      return takenAt ? [{ name, takenAt }] : [];
    });
  }

  async partialSets(): Promise<string[]> {
    return (await this.folders()).filter(isPartialName);
  }

  /**
   * Folders and links among the sets that are not named like a set. Each can be a backup that
   * somebody has renamed or moved, so its stored files may still be needed.
   */
  async strangers(): Promise<string[]> {
    const entries = await readdir(join(this.path, 'sets'), { withFileTypes: true });
    return entries
      .filter((it) => {
        if (it.isSymbolicLink()) return true;
        return it.isDirectory() && !timeOfSet(it.name) && !isPartialName(it.name);
      })
      .map(({ name }) => name);
  }

  async storedFiles(): Promise<string[]> {
    const entries = await readdir(join(this.path, 'files'), { withFileTypes: true });
    return entries.filter((it) => it.isFile() && isStoredName(it.name)).map(({ name }) => name);
  }

  private async folders(): Promise<string[]> {
    const entries = await readdir(join(this.path, 'sets'), { withFileTypes: true });
    return entries.filter((it) => it.isDirectory()).map(({ name }) => name);
  }

  startSet = (set: string) => mkdir(join(this.path, 'sets', `${set}${PARTIAL}`), { mode: 0o700 });

  /** The manifest is the last file, and only the new name makes it a backup. */
  async finishSet(manifest: Manifest, key: BackupKey): Promise<void> {
    const { set } = manifest;
    const partial = `${set}${PARTIAL}`;
    await seal(this.inSet(partial, MANIFEST), textOf(manifest), { key, role: ROLES.manifest(set) });
    await flushFolder(join(this.path, 'files'));
    await flushFolder(join(this.path, 'sets', partial));
    await rename(join(this.path, 'sets', partial), join(this.path, 'sets', set));
    await flushFolder(join(this.path, 'sets'));
  }

  async readManifest(set: string, key: BackupKey): Promise<Manifest> {
    let text: string;
    try {
      text = await unsealText(this.inSet(set, MANIFEST), key, ROLES.manifest(set));
    } catch (error) {
      if (error instanceof CryptoError && error.problem === 'KEY') {
        const ids = `needs ${error.neededKeyId}, given ${key.id}`;
        throw new RefusedSet(set, `this backup was made with another key (${ids})`, false);
      }
      if ((error as { code?: string }).code === 'ENOENT') {
        throw new RefusedSet(set, `the backup is incomplete (${MANIFEST})`);
      }
      if (error instanceof CryptoError || (error as { code?: string }).code === 'ELOOP') {
        throw new RefusedSet(set, 'the manifest is damaged or was altered');
      }
      throw error;
    }
    const manifest = parseManifest(text, set);
    if (!manifest) throw new RefusedSet(set, 'the manifest is damaged or was altered');
    return manifest;
  }

  /** Every file of the set is there with the bytes that were written. */
  async verifyStored(manifest: Manifest, signal: AbortSignal): Promise<void> {
    const { set, databases, files } = manifest;
    const parts: { name: string; path: string; entry: Sealed }[] = [
      ...DATABASES.map((name) => ({
        name: databases[name].dump,
        path: this.inSet(set, databases[name].dump),
        entry: databases[name],
      })),
      ...files.map((entry) => ({
        name: entry.storedName,
        path: this.file(entry.storedName),
        entry,
      })),
    ];
    for (const { name, path, entry } of parts) {
      signal.throwIfAborted();
      const found = await measureStored(path);
      if (!found) throw new RefusedSet(set, `the backup is incomplete (${name})`);
      if (found.size !== entry.storedSize || found.sha256 !== entry.storedSha256) {
        throw new RefusedSet(set, `${name} is damaged or was altered`);
      }
    }
  }

  async markChecked(record: CheckRecord, key: BackupKey): Promise<void> {
    const { set } = record;
    const draft = this.inSet(set, `${CHECKED}${PARTIAL}`);
    await rm(draft, { force: true });
    await seal(draft, textOf(record), { key, role: ROLES.checked(set) });
    await rename(draft, this.inSet(set, CHECKED));
    await flushFolder(join(this.path, 'sets', set));
  }

  unmarkChecked = (set: string) => rm(this.inSet(set, CHECKED), { force: true });

  /** Null also when the record is damaged: then the set has to pass again. */
  async checkRecord(set: string, key: BackupKey): Promise<CheckRecord | null> {
    try {
      const text = await unsealText(this.inSet(set, CHECKED), key, ROLES.checked(set));
      return parseCheckRecord(text, set);
    } catch (error) {
      const isMissing = ['ENOENT', 'ELOOP'].includes((error as { code?: string }).code ?? '');
      if (isMissing || error instanceof CryptoError) return null;
      throw error;
    }
  }

  /** Under a partial name first, so that a half-deleted set never looks finished. */
  async removeSet(set: string): Promise<void> {
    const partial = isPartialName(set) ? set : `${set}${PARTIAL}`;
    if (partial !== set)
      await rename(join(this.path, 'sets', set), join(this.path, 'sets', partial));
    for (const name of SET_FILES) await rm(this.inSet(partial, name), { force: true });
    // Something of somebody else stays, and with it the folder.
    await rmdir(join(this.path, 'sets', partial)).catch((error: { code?: string }) => {
      if (error.code !== 'ENOTEMPTY') throw error;
    });
  }

  removeFile = (storedName: string) => rm(this.file(storedName), { force: true });
}

function ignoreExisting(error: { code?: string }): void {
  if (error.code !== 'EEXIST') throw error as Error;
}

// eslint-disable-next-line @typescript-eslint/require-await -- the reader takes any async source
async function* textOf(value: object): AsyncGenerator<Buffer> {
  yield Buffer.from(JSON.stringify(value));
}
