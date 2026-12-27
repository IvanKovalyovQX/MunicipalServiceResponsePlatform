import { BackupFolder } from './adapters/backup-folder.ts';
import { CheckContainer } from './adapters/check-container.ts';
import { unseal } from './adapters/sealed-files.ts';
import type { Context } from './context.ts';
import { ROLES, type BackupKey } from './domain/crypto.ts';
import { DATABASES } from './domain/databases.ts';
import { Failure, refuse, RefusedSet, type ExitCode } from './domain/failure.ts';
import type { Manifest } from './domain/manifest.ts';
import {
  ageLines,
  formatDuration,
  hasFailed,
  isEmpty,
  proofLine,
  type Proof,
} from './domain/proofs.ts';
import { isPartialName, timeOfSet } from './domain/set-name.ts';
import { opensFrom, proveAll, type Restored } from './prove.ts';

export async function check(context: Context, wanted: string | undefined): Promise<ExitCode> {
  const { settings, print, signal, step } = context;
  const { backupKey: key, totpKey, totpKeyId, checkMemoryMb } = settings;
  if (wanted !== undefined && !timeOfSet(wanted) && !isPartialName(wanted)) {
    throw refuse('--set must be the name of a backup, for example 20261227T101500Z');
  }
  step('opening the backup folder');
  const folder = await BackupFolder.open(
    { ...context, configured: settings.folder },
    'check',
    print,
  );
  try {
    const started = performance.now();
    const set = await chooseSet(folder, wanted);
    const takenAt = timeOfSet(set);
    if (!takenAt) throw new RefusedSet(set, `the backup is incomplete (${set})`);
    print(`Checking ${set}`);
    step('reading the backup');
    const manifest = await read(folder, set, key, signal);

    step('looking for leftovers of an earlier check');
    const leftovers = await CheckContainer.removeLeftovers(folder);
    if (leftovers > 0)
      print(`Removed ${leftovers} containers of a check that did not end properly`);
    const container = new CheckContainer(folder, checkMemoryMb, signal);
    let proofs: Proof[];
    try {
      step('starting the check database');
      await container.start();
      const totp = { key: totpKey, id: totpKeyId };
      const isGood = opensFrom(folder, key);
      const parts = { folder, container, manifest, key, totp, isGood };
      proofs = await restoreAndProve(context, parts);
    } finally {
      await container.remove();
    }
    for (const proof of proofs) print(proofLine(proof));

    const durationMs = performance.now() - started;
    const now = context.clock.now();
    const ageMs = now.getTime() - takenAt.getTime();
    print(`Checked in ${formatDuration(durationMs)}`);
    for (const line of ageLines(ageMs)) print(line);
    if (proofs.some(hasFailed)) {
      await folder.unmarkChecked(set);
      print(`Backup ${set} did NOT pass the check`);
      return 1;
    }
    const isKeyProven = proofs.some(({ name, checked }) => name === '2FA key' && checked > 0);
    await folder.markChecked(
      {
        ...{ version: 1, set, checkedAt: now.toISOString() },
        ...{ durationMs: Math.round(durationMs), ageMs },
        totpKeyFingerprint: isKeyProven ? key.fingerprint(totpKey) : null,
      },
      key,
    );
    const empty = proofs.filter(isEmpty).map(({ name }) => name);
    print(
      empty.length > 0
        ? `Backup ${set} passed the check. There was nothing to check for: ${empty.join(', ')}`
        : `Backup ${set} passed the check`,
    );
    return 0;
  } finally {
    await folder.release();
  }
}

async function chooseSet(folder: BackupFolder, wanted: string | undefined): Promise<string> {
  const sets = (await folder.sets()).map(({ name }) => name);
  if (wanted === undefined) {
    const newest = sets.at(-1);
    if (!newest) throw refuse('There is no finished backup in the folder. Run: pnpm backup:create');
    return newest;
  }
  if (![...sets, ...(await folder.partialSets())].includes(wanted)) {
    throw refuse(`There is no backup ${wanted} in the folder`);
  }
  return wanted;
}

/** Refuses a set that is not exactly what was written, before anything is started. */
async function read(
  folder: BackupFolder,
  set: string,
  key: BackupKey,
  signal: AbortSignal,
): Promise<Manifest> {
  try {
    const manifest = await folder.readManifest(set, key);
    await folder.verifyStored(manifest, signal);
    return manifest;
  } catch (error) {
    if (error instanceof RefusedSet && error.isDamaged) await folder.unmarkChecked(set);
    throw error;
  }
}

interface Parts extends Restored {
  readonly folder: BackupFolder;
  readonly container: CheckContainer;
  readonly key: BackupKey;
}

async function restoreAndProve(context: Context, parts: Parts): Promise<Proof[]> {
  const { signal, step } = context;
  const { folder, container, manifest, key } = parts;
  const restored: Proof = {
    name: 'Databases',
    checked: DATABASES.length,
    unit: 'restored',
    problems: [],
  };
  for (const name of DATABASES) {
    step(`restoring ${name}`);
    const { dump, rows } = manifest.databases[name];
    const content = unseal(folder.inSet(manifest.set, dump), key, ROLES.dump(manifest.set, name));
    try {
      await container.restore(name, content, Object.keys(rows));
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof Failure)) throw error;
      // Nothing can be asked of a database that is not there.
      return [{ ...restored, problems: [error.message] }];
    }
  }
  return [restored, ...(await proveAll(parts, context))];
}
