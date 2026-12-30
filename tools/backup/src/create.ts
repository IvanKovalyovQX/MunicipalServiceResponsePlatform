import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import { BackupFolder } from './adapters/backup-folder.ts';
import { ChildError, childEnv } from './adapters/docker.ts';
import { measureStored, seal } from './adapters/sealed-files.ts';
import { isStillNeeded, nameOf, Snapshots, verifySource } from './adapters/source-databases.ts';
import { ObjectStorage, type StoredObject } from './adapters/storage.ts';
import type { Context } from './context.ts';
import { ROLES, type BackupKey } from './domain/crypto.ts';
import { DATABASES, type Database } from './domain/databases.ts';
import { Failure, refuse, type ExitCode } from './domain/failure.ts';
import {
  dumpName,
  isSameObject,
  MANIFEST_VERSION,
  objectName,
  type DatabaseEntry,
  type FileEntry,
  type Manifest,
  type ObjectId,
} from './domain/manifest.ts';
import {
  childMessage,
  classifyChildError,
  isDamage,
  repairOfStatistics,
} from './domain/messages.ts';
import { formatDuration, formatSize } from './domain/proofs.ts';
import { PARTIAL, setName } from './domain/set-name.ts';
import type { Source } from './domain/settings.ts';

const SHOWN = 20;
const run = promisify(execFile);

export async function create(context: Context): Promise<ExitCode> {
  const { settings, signal, print, step } = context;
  const [source, key] = [settings.source, settings.backupKey];
  const place = { ...context, configured: settings.folder };
  step('reading the settings of the source');
  const { container, databases, buckets, storage } = source;
  const names = DATABASES.map((name) => new URL(databases[name]).pathname.slice(1)).join(', ');
  print(`Source: container ${container}, databases ${names}`);
  print(`Storage: ${new URL(storage.endpoint).host}, buckets ${buckets.media}, ${buckets.tiles}`);
  step('connecting to the databases');
  const isRepairable = await verifySource(source, signal, () => refuse(repairOf(source)));
  step('opening the backup folder');
  const folder = await BackupFolder.open(place, 'create', print);
  try {
    for (const partial of await folder.partialSets()) {
      await folder.removeSet(partial);
      print(`Removed the unfinished backup ${partial}`);
    }
    return await new Creation(context, folder, source, key, isRepairable).run();
  } finally {
    await folder.release();
  }
}

const repairOf = ({ container, databases }: Source) =>
  repairOfStatistics(container, nameOf(databases.analytics));

/** The files of one set as they are collected. */
class Creation {
  private readonly files: FileEntry[] = [];
  private readonly removed: ObjectId[] = [];
  private readonly missing: ObjectId[] = [];
  /** Written by this run. They go again when it fails. */
  private readonly written: string[] = [];
  private reused = 0;
  private readonly known = new Map<string, FileEntry[]>();

  constructor(
    private readonly context: Context,
    private readonly folder: BackupFolder,
    private readonly source: Source,
    private readonly key: BackupKey,
    /** False when the database of the statistics holds something else too: then it is never removed. */
    private readonly isRepairable: boolean,
  ) {}

  async run(): Promise<ExitCode> {
    const { signal, clock, step, print } = this.context;
    const started = performance.now();
    const startedAt = clock.now();
    step('opening the snapshots');
    const snapshots = await Snapshots.open(this.source, clock, signal);
    let set: string | undefined;
    try {
      const facts = {} as Record<Database, Awaited<ReturnType<Snapshots['facts']>>>;
      for (const name of DATABASES) {
        step(`counting the rows of ${name}`);
        facts[name] = await snapshots.facts(name).catch((error: unknown) => {
          const isBroken = error instanceof Failure || isDamage(error);
          const isOurs = name === 'analytics' && this.isRepairable;
          throw isOurs && isBroken ? refuse(repairOf(this.source)) : error;
        });
      }
      const name = setName(new Date(facts[DATABASES[0]].takenAt));
      if ((await this.folder.sets()).some((it) => it.name === name)) {
        throw new Failure(`Failed: a backup ${name} already exists. Try again in a second`);
      }
      await this.folder.startSet(name);
      set = name;
      const databases = await this.dumpAll(name, facts, snapshots);
      const media = await snapshots.mediaObjects();
      const maps = await snapshots.mapKeys();
      const deletedAccounts = await snapshots.deletedAccounts();
      await snapshots.close();

      step('reading earlier backups');
      await this.learn();
      await this.copyAll(media, maps);
      step('finishing the backup');
      signal.throwIfAborted();
      const manifest: Manifest = {
        ...{ version: MANIFEST_VERSION, set: name },
        ...{ startedAt: startedAt.toISOString(), finishedAt: clock.now().toISOString() },
        git: await gitState(this.context.repository),
        ...{ databases, files: this.files, removed: this.removed, missing: this.missing },
        buckets: this.source.buckets,
        ...{ backupKeyId: this.key.id, totpKeyId: this.source.totpKeyId, deletedAccounts },
      };
      await this.folder.finishSet(manifest, this.key);
      const dataTime = facts[DATABASES[0]].takenAt.slice(0, 19).replace('T', ' ');
      print(
        `Backup ${name} finished in ${formatDuration(performance.now() - started)}. Data time ${dataTime} UTC.`,
      );
      return this.report(manifest);
    } catch (error) {
      if (set) await this.undo(set);
      throw error;
    } finally {
      await snapshots.close();
    }
  }

  private report({ databases, files, removed, missing }: Manifest): ExitCode {
    const { print } = this.context;
    const total = [...Object.values(databases), ...files].reduce(
      (sum, it) => sum + it.storedSize,
      0,
    );
    print(
      `Databases ${DATABASES.length}, files ${files.length} (${this.reused} reused), ${formatSize(total)}. Folder ${this.folder.path}`,
    );
    if (removed.length > 0) print(`${removed.length} files were removed by their owners meanwhile`);
    if (missing.length > 0) {
      print(`Failed: ${missing.length} files that are still needed are missing in storage:`);
      for (const object of missing.slice(0, SHOWN)) print(`  ${objectName(object)}`);
      if (missing.length > SHOWN) print(`  and ${missing.length - SHOWN} more`);
      print('The backup holds everything else, but it will not pass the check');
      return 1;
    }
    print('Run: pnpm backup:check');
    return 0;
  }

  private async dumpAll(
    set: string,
    facts: Record<Database, Awaited<ReturnType<Snapshots['facts']>>>,
    snapshots: Snapshots,
  ): Promise<Record<Database, DatabaseEntry>> {
    const { step, print } = this.context;
    const entries = {} as Record<Database, DatabaseEntry>;
    for (const name of DATABASES) {
      step(`saving the database ${name}`);
      const dump = dumpName(name);
      try {
        const sealed = await seal(
          this.folder.inSet(`${set}${PARTIAL}`, dump),
          snapshots.dump(name),
          {
            ...{ key: this.key, role: ROLES.dump(set, name) },
          },
        );
        entries[name] = { ...facts[name], ...sealed, dump };
        print(`Saved ${name}: ${formatSize(sealed.storedSize)}`);
      } catch (error) {
        if (!(error instanceof ChildError)) throw error;
        const problem = classifyChildError(error.stderr, Object.keys(facts[name].rows));
        const reason = childMessage(problem, error.exitCode);
        const isBroken = problem.kind === 'TABLE' || problem.kind === 'OTHER';
        const isOurs = name === 'analytics' && this.isRepairable;
        const repair = isOurs && isBroken ? `\n${repairOf(this.source)}` : '';
        throw new Failure(`Failed: saving the database ${name}: ${reason}${repair}`);
      }
    }
    return entries;
  }

  /** What earlier sets with the same key already hold. Others cannot be read and do not matter. */
  private async learn(): Promise<void> {
    for (const { name } of (await this.folder.sets()).reverse()) {
      const manifest = await this.folder.readManifest(name, this.key).catch((error: unknown) => {
        if (error instanceof Failure) return null;
        throw error;
      });
      for (const entry of manifest?.files ?? []) {
        const same = this.known.get(objectName(entry)) ?? [];
        if (!same.some((it) => it.storedName === entry.storedName)) same.push(entry);
        this.known.set(objectName(entry), same);
      }
    }
  }

  private async copyAll(
    media: readonly { mediaId: string; key: string }[],
    maps: readonly string[],
  ): Promise<void> {
    const { signal, step } = this.context;
    const { buckets, databases } = this.source;
    const storage = new ObjectStorage(this.source.storage, signal);
    try {
      step('copying the photos and videos');
      for (const { mediaId, key } of media) {
        const object = { bucket: buckets.media, key };
        if (await this.copy(storage, object)) continue;
        // Asked only now: the record is changed first, and the objects go after it.
        const isNeeded = await isStillNeeded(databases.media, { mediaId, key }, signal);
        (isNeeded ? this.missing : this.removed).push(object);
      }
      step('copying the map');
      for (const key of maps) {
        const object = { bucket: buckets.tiles, key };
        if (!(await this.copy(storage, object))) this.missing.push(object);
      }
    } finally {
      storage.close();
    }
  }

  /** False when storage does not have the object. */
  private async copy(storage: ObjectStorage, wanted: ObjectId): Promise<boolean> {
    // An object can be replaced between the question and the answer.
    for (let attempt = 0; attempt < 3; attempt++) {
      this.context.signal.throwIfAborted();
      const object = await storage.find(wanted);
      if (!object) return false;
      const earlier = await this.findEarlier(object);
      if (earlier) {
        this.files.push(earlier);
        this.reused += 1;
        return true;
      }
      const content = await storage.read(object);
      if (!content) continue;
      const storedName = `${randomBytes(16).toString('hex')}.enc`;
      this.written.push(storedName);
      const sealed = await seal(this.folder.file(storedName), content, {
        ...{ key: this.key, role: ROLES.file(storedName) },
      });
      if (sealed.size !== object.size)
        throw new Failure('Failed: storage sent a file incompletely');
      this.files.push({ ...wanted, tag: object.tag, storedName, ...sealed });
      return true;
    }
    return false;
  }

  private async findEarlier(object: StoredObject): Promise<FileEntry | undefined> {
    for (const entry of this.known.get(objectName(object)) ?? []) {
      if (isSameObject(entry, object) && (await this.isIntact(entry))) return entry;
    }
    return undefined;
  }

  private async isIntact(entry: FileEntry): Promise<boolean> {
    const found = await measureStored(this.folder.file(entry.storedName));
    return found?.size === entry.storedSize && found.sha256 === entry.storedSha256;
  }

  private async undo(set: string): Promise<void> {
    await this.folder.removeSet(`${set}${PARTIAL}`).catch((error: { code?: string }) => {
      if (error.code !== 'ENOENT') throw error;
    });
    for (const name of this.written) await rm(this.folder.file(name), { force: true });
  }
}

/** Which version of the code made this data. Null outside a Git repository. */
async function gitState(cwd: string): Promise<Manifest['git']> {
  const options = { cwd, env: childEnv() };
  try {
    const commit = (await run('git', ['rev-parse', 'HEAD'], options)).stdout.trim();
    const changes = (await run('git', ['status', '--porcelain'], options)).stdout.trim();
    return { commit, hasLocalChanges: changes !== '' };
  } catch {
    return null;
  }
}
