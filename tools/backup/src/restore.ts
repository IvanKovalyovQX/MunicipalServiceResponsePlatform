import { emptyRestoredFacts } from 'analytics-service/restore';
import { cleanRestoredIdentity } from 'identity-service/restore';
import { BackupFolder } from './adapters/backup-folder.ts';
import { readQueues } from './adapters/broker.ts';
import { knownMigrations, MIGRATE } from './adapters/migrations.ts';
import { openPorts } from './adapters/ports.ts';
import {
  cancelOldEmails,
  COMPLAINT_NUMBER,
  markEvents,
  requireKnownEvents,
  skipNumbers,
} from './adapters/restored-rows.ts';
import { unseal } from './adapters/sealed-files.ts';
import { notEmpty, TargetServer } from './adapters/target-server.ts';
import { TargetStorage } from './adapters/target-storage.ts';
import type { Context } from './context.ts';
import {
  findListSources,
  readDeletedAccounts,
  sourceLine,
  type ListSources,
} from './deletion-list.ts';
import { MAP_HEADERS, mediaHeaders, type ObjectHeaders } from './domain/content-types.ts';
import { ROLES, type BackupKey } from './domain/crypto.ts';
import { DATABASES } from './domain/databases.ts';
import { dataEventsFrom, emailsFrom } from './domain/event-window.ts';
import { Failure, refuse, RefusedSet, Unfinished, type ExitCode } from './domain/failure.ts';
import { objectName, type FileEntry, type Manifest, type ObjectId } from './domain/manifest.ts';
import { formatDuration, hasFailed, proofLine, type Proof } from './domain/proofs.ts';
import {
  requireKnownMigrations,
  requireSameTotpKey,
  type TotpSettings,
} from './domain/restore-keys.ts';
import { isPartialName, timeOfSet } from './domain/set-name.ts';
import type { Target } from './domain/settings.ts';
import { describeRunning, findForeign, waitingQueue, type Marker } from './domain/target.ts';
import { proveAll, proveEvidence, type Restored } from './prove.ts';

export interface RestoreOptions {
  readonly set: string;
  readonly isTotpKeyLost: boolean;
}

export const dataTimeOf = ({ databases }: Manifest) => new Date(databases[DATABASES[0]].takenAt);
const asText = (time: Date) => `${time.toISOString().slice(0, 19).replace('T', ' ')} UTC`;

/** Restores one set into an empty system. Nothing is written before the name is typed. */
export async function restore(context: Context, options: RestoreOptions): Promise<ExitCode> {
  const { settings, print, step } = context;
  const { set } = options;
  requireSetName(set);
  const { backupKey: key, servicesTotp: totp, target } = settings;
  step('opening the backup folder');
  const place = { ...context, configured: settings.folder };
  const folder = await BackupFolder.open(place, 'restore', print);
  try {
    const manifest = await readCheckedSet(context, folder, key, totp, options);
    step('connecting to the databases');
    const server = await TargetServer.open(target, context.signal);
    const storage = new TargetStorage(target.storage, context.signal);
    try {
      await server.lock();
      const lost = options.isTotpKeyLost;
      const parts = { context, folder, key, manifest, server, storage, target };
      return await new Restoration({ ...parts, totp: lost ? null : totp }).run();
    } finally {
      storage.close();
      await server.close();
    }
  } finally {
    await folder.release();
  }
}

export function requireSetName(set: string): void {
  if (timeOfSet(set) || isPartialName(set)) return;
  throw refuse('--set must be the name of a backup, for example 20261227T101500Z');
}

/** The set as a check has proven it. The backup folder is only read. */
async function readCheckedSet(
  { settings, signal, step }: Context,
  folder: BackupFolder,
  key: BackupKey,
  totp: TotpSettings,
  { set, isTotpKeyLost }: RestoreOptions,
): Promise<Manifest> {
  step('reading the backup');
  const names = [...(await folder.sets()).map(({ name }) => name), ...(await folder.partialSets())];
  if (!names.includes(set)) throw refuse(`There is no backup ${set} in the folder`);
  if (isPartialName(set)) throw new RefusedSet(set, `the backup is incomplete (${set})`);
  const manifest = await folder.readManifest(set, key);
  await folder.verifyStored(manifest, signal);
  const record = await folder.checkRecord(set, key);
  if (!record) {
    throw refuse(
      `Refused: this backup never passed the check. Run: pnpm backup:check --set ${set}`,
    );
  }
  requireKnownMigrations(manifest, await knownMigrations());
  if (!isTotpKeyLost) requireSameTotpKey(totp, record, manifest, key);
  settings.requireNoOtherTotp();
  return manifest;
}

interface Parts {
  readonly context: Context;
  readonly folder: BackupFolder;
  readonly key: BackupKey;
  readonly manifest: Manifest;
  readonly server: TargetServer;
  readonly storage: TargetStorage;
  readonly target: Target;
  readonly totp: Restored['totp'];
}

class Restoration {
  private readonly copied = new Set<string>();

  constructor(private readonly parts: Parts) {}

  async run(): Promise<ExitCode> {
    const { context, server, manifest } = this.parts;
    const { print, step, clock } = context;
    const { isThere, marker } = await server.readMarker();
    if (marker?.phase === 'IN_PLACE') {
      step('opening the restored databases');
      await server.openAll();
      print(`Backup ${marker.set} was already restored completely. Its databases are open now`);
      this.printNextSteps(marker.set);
      return 0;
    }
    step('looking whether the platform is stopped and empty');
    await this.requireStopped();
    await this.requireEmpty(marker);
    step('looking for the lists of deleted accounts');
    const sources = await findListSources(this.parts.folder, this.parts.key);
    this.printPlan(sources);
    if (marker) print(`An unfinished restore of ${marker.set} is there. It is started again`);
    await this.confirm();

    const started = performance.now();
    const restoredAt = clock.now();
    const deleted = await readDeletedAccounts(
      ...([context, this.parts.folder, this.parts.key, sources] as const),
    );
    // The question may have been open for hours. From here on everything that is there is replaced.
    step('looking again whether the platform is stopped and empty');
    await this.requireStopped();
    const leftObjects = await this.requireEmpty(marker);
    try {
      step('closing the databases');
      // The old name stays in the marker until its objects are gone.
      if (!isThere || !marker) {
        await server.writeMarker({ set: manifest.set, phase: 'RESTORING' }, isThere);
      }
      await server.closeAll();
      await server.dropTemporaries();
      for (const object of leftObjects) await this.parts.storage.remove(object);
      if (marker) await server.writeMarker({ set: manifest.set, phase: 'RESTORING' }, true);

      await this.restoreDatabases();
      await this.restoreFiles();
      await this.prove();
      await this.migrate();
      const report = await this.cleanUp(sources, deleted, restoredAt);
      await this.finish();
      for (const line of report) print(line);
    } catch (error) {
      await server.closeTemporaries().catch(() => undefined);
      throw new Unfinished(error);
    }
    print(
      `Backup ${manifest.set} is restored in ${formatDuration(performance.now() - started)}. ` +
        `Data time ${asText(dataTimeOf(manifest))}. Everything after it is lost`,
    );
    this.printNextSteps(manifest.set);
    return 0;
  }

  /* Before anything is written */

  private async requireStopped(): Promise<void> {
    const { server, target } = this.parts;
    const [connections, ports] = [await server.connections(), await openPorts(target.ports)];
    const queues = await readQueues(target.broker).catch((error: unknown) => error);
    const known = Array.isArray(queues) ? (queues as Awaited<ReturnType<typeof readQueues>>) : [];
    const running = describeRunning({ connections, queues: known, openPorts: ports });
    if (running) throw refuse(`Refused: ${running}. Stop every service`);
    if (!Array.isArray(queues)) throw queues;
    const waiting = waitingQueue({ queues: known });
    if (waiting) {
      const { name, messages } = waiting;
      throw refuse(
        `Refused: the queue ${name} holds ${messages} messages. Empty the message broker as BACKUP.md says`,
      );
    }
  }

  /** Returns what an unfinished restore has left in storage. */
  private async requireEmpty(marker: Marker | null): Promise<ObjectId[]> {
    const { server, storage, target } = this.parts;
    const [temporary] = marker ? [] : await server.temporaries();
    if (temporary) throw notEmpty(temporary);
    const objects = [];
    for (const bucket of [target.buckets.media, target.uploads, target.buckets.tiles]) {
      objects.push(...(await storage.objects(bucket)));
    }
    const own = new Set(await this.objectsOf(marker));
    const foreign = findForeign({ ...(await server.facts()), objects }, marker, own);
    if (foreign !== null) throw notEmpty(foreign);
    return objects;
  }

  private async objectsOf(marker: Marker | null): Promise<string[]> {
    if (!marker) return [];
    const { folder, key, manifest } = this.parts;
    if (marker.set === manifest.set)
      return manifest.files.map((it) => objectName(this.placeOf(it)));
    // Without its list nobody can say whose the objects are, and then none is removed.
    const files = await folder.readManifest(marker.set, key).then(
      (it) => it.files.map((entry) => objectName(this.placeOf(entry, it))),
      (error: unknown) => {
        if (error instanceof Failure) return [];
        throw error;
      },
    );
    return files;
  }

  private printPlan(sources: ListSources): void {
    const { context, manifest, server, target } = this.parts;
    const { print, clock } = context;
    const { readable, unreadable } = sources;
    const dataTime = dataTimeOf(manifest);
    const names = DATABASES.map((name) => server.names[name]).join(', ');
    const buckets = [target.buckets.media, target.uploads, target.buckets.tiles].join(', ');
    print(`Target: container ${target.container}, databases ${names}`);
    print(`Storage: ${new URL(target.storage.endpoint).host}, buckets ${buckets}`);
    const age = formatDuration(clock.now().getTime() - dataTime.getTime());
    print(`Backup: ${manifest.set}, data time ${asText(dataTime)}, age ${age}`);
    print(`Everything after ${asText(dataTime)} will be lost`);
    print(sourceLine(sources));
    for (const set of unreadable) {
      print(`WARNING: ${set} cannot be read. Accounts that only it knows as deleted come back`);
    }
    if (readable[0].set > manifest.set || unreadable.some((set) => set > manifest.set)) {
      print('WARNING: there is a newer backup');
    }
  }

  private async confirm(): Promise<void> {
    const { context, manifest } = this.parts;
    context.step('waiting for the name of the backup');
    context.print('Type the name of the backup to restore it, then press Enter:');
    if ((await context.readLine()).trim() !== manifest.set) {
      throw refuse('Nothing was changed: the name does not match');
    }
  }

  /* The work */

  private async restoreDatabases(): Promise<void> {
    const { context, folder, key, manifest, server } = this.parts;
    for (const name of DATABASES) {
      context.step(`restoring ${name}`);
      const entry = manifest.databases[name];
      if (!entry) {
        await server.makeEmpty(name);
        context.print(`Made ${name} new: this backup was made before it existed`);
        continue;
      }
      const { dump, rows } = entry;
      const content = unseal(folder.inSet(manifest.set, dump), key, ROLES.dump(manifest.set, name));
      await server.restore(name, content, Object.keys(rows));
      context.print(`Restored ${name}`);
    }
  }

  /** The buckets of the settings may have other names than those of the backup. */
  private placeOf({ bucket, key }: ObjectId, { buckets } = this.parts.manifest): ObjectId {
    const { media, tiles } = this.parts.target.buckets;
    return { bucket: bucket === buckets.tiles ? tiles : media, key };
  }

  private async restoreFiles(): Promise<void> {
    const { context, folder, key, manifest, storage, target } = this.parts;
    context.step('copying the files');
    await storage.makeBucket(target.buckets.media);
    await storage.makeBucket(target.buckets.tiles, { isPublic: true });
    const headers = await this.headersOfMedia();
    for (const entry of manifest.files) {
      context.signal.throwIfAborted();
      const isMap = entry.bucket === manifest.buckets.tiles;
      const wanted = isMap ? MAP_HEADERS : headers.get(entry.key);
      if (!wanted) throw new Failure('Failed: a file of the backup belongs to no photo or video');
      const place = this.placeOf(entry);
      const open = () => unseal(folder.file(entry.storedName), key, ROLES.file(entry.storedName));
      await storage.put(place, open, entry.size, wanted);
      const found = await storage.measure(place);
      if (found.size !== entry.size || found.sha256 !== entry.sha256) {
        throw new Failure(`Failed: storage gives back other bytes for ${objectName(place)}`);
      }
      this.copied.add(objectName(entry));
    }
    context.print(`Restored ${this.copied.size} files`);
  }

  private async headersOfMedia(): Promise<Map<string, ObjectHeaders>> {
    const rows = await this.parts.server.query<{
      kind: 'PHOTO' | 'VIDEO';
      file_key: string;
      preview_key: string;
    }>('media', 'SELECT kind, file_key, preview_key FROM media WHERE file_key IS NOT NULL');
    return new Map(
      rows.flatMap(({ kind, file_key, preview_key }) => [
        [file_key, mediaHeaders(kind, false)] as const,
        [preview_key, mediaHeaders(kind, true)] as const,
      ]),
    );
  }

  private get restored(): Restored {
    const { server, manifest, totp } = this.parts;
    const isGood = (entry: FileEntry) => Promise.resolve(this.copied.has(objectName(entry)));
    return { container: server, manifest, totp, isGood };
  }

  private report(proofs: readonly Proof[]): void {
    const { print } = this.parts.context;
    for (const proof of proofs) print(proofLine(proof));
    if (proofs.some(hasFailed)) throw new Failure('Failed: the restored data did not pass');
  }

  private async prove(): Promise<void> {
    this.report(await proveAll(this.restored, this.parts.context));
  }

  private async migrate(): Promise<void> {
    const { context, server } = this.parts;
    for (const name of DATABASES) {
      context.signal.throwIfAborted();
      context.step(`bringing ${name} to the version of the code`);
      await MIGRATE[name](server.addressOfRestored(name));
    }
  }

  /** Accounts, sessions, links, events, emails and numbers. Returns what to tell the operator. */
  private async cleanUp(
    { readable }: ListSources,
    deleted: Awaited<ReturnType<typeof readDeletedAccounts>>,
    now: Date,
  ): Promise<string[]> {
    const { context, manifest, server } = this.parts;
    const { step, signal, clock } = context;
    const times = {
      ...{ dataFrom: dataEventsFrom(dataTimeOf(manifest)), emailsFrom: emailsFrom(now), now },
    };
    step('erasing deleted accounts and ending sessions');
    await server.inRestored('identity', requireKnownEvents);
    const identity = await cleanRestoredIdentity(
      server.addressOfRestored('identity'),
      { deleted, dataEventsFrom: times.dataFrom, emailEventsFrom: times.emailsFrom },
      clock,
    );
    step('marking events and emails');
    const complaint = await server.inRestored('complaint', (client) => markEvents(client, times));
    const media = await server.inRestored('media', (client) => markEvents(client, times));
    const alerts = await server.inRestored('analytics', (client) => markEvents(client, times));
    const cancelled = await server.inRestored('notification', (client) =>
      cancelOldEmails(client, times.emailsFrom),
    );
    const saved = readable.map(
      ({ databases }) => databases.complaint.sequences[`public.${COMPLAINT_NUMBER}`] ?? 0,
    );
    const next = await server.inRestored('complaint', (client) => skipNumbers(client, saved));
    // Reading the history cannot take back what is newer than the restored complaints.
    step('emptying the statistics');
    await emptyRestoredFacts(server.addressOfRestored('analytics'));

    step('preparing the databases for use');
    for (const name of DATABASES) {
      signal.throwIfAborted();
      await server.inRestored(name, (client) => client.query('ANALYZE'));
    }
    this.report([await proveEvidence(this.restored, context)]);

    const events = identity.events + complaint.events + media.events + alerts.events;
    const neverSent =
      identity.droppedEmailEvents + complaint.droppedEmailEvents + alerts.droppedEmailEvents;
    return [
      `Deleted accounts: ${deleted.length} on the list, ${identity.erased} erased again, ${identity.remembered} unknown to this backup`,
      `Ended: ${identity.sessions} sessions, ${identity.links} links`,
      `Emails older than 24 hours: ${cancelled} waiting ones cancelled, ${neverSent} events will not be sent`,
      `Events to send again: ${events}`,
      `The next complaint gets the number ${next}`,
    ];
  }

  private async finish(): Promise<void> {
    const { context, manifest, server, target } = this.parts;
    context.step('checking that nothing was started meanwhile');
    const queues = await readQueues(target.broker);
    const activity = { connections: await server.connections(), queues };
    const running = describeRunning({ ...activity, openPorts: await openPorts(target.ports) });
    if (running) throw new Failure(`Failed: ${running}. Stop every service`);
    context.signal.throwIfAborted();
    context.step('putting the databases in place');
    await server.putInPlace({ set: manifest.set, phase: 'RESTORING' });
  }

  private printNextSteps(set: string): void {
    const { print } = this.parts.context;
    print('Next, as BACKUP.md says:');
    print('  1. pnpm dev (not env:start)');
    print(`  2. pnpm backup:verify --set ${set}, until it says "Verified"`);
    print('  3. The checks of the admins, before anybody else gets the address');
    print('  4. pnpm backup:create and pnpm backup:check, at once');
  }
}
