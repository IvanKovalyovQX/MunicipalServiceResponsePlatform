import { TotpCipher } from 'identity-service/totp-cipher';
import type { BackupFolder } from './adapters/backup-folder.ts';
import { measure, unseal } from './adapters/sealed-files.ts';
import {
  LIVE_MAP,
  mapKeysOf,
  MIGRATIONS,
  SEQUENCES,
  TABLES,
  type MapRow,
} from './adapters/source-databases.ts';
import type { Context } from './context.ts';
import { CryptoError, ROLES, type BackupKey } from './domain/crypto.ts';
import { demandedTriggers, type Database } from './domain/databases.ts';
import {
  databasesOf,
  objectName,
  type FileEntry,
  type Manifest,
  type Migration,
} from './domain/manifest.ts';
import type { Proof } from './domain/proofs.ts';

/** Restored databases, wherever they are, and what is known about the files. */
export interface Restored {
  readonly container: { query<T>(database: Database, select: string): Promise<T[]> };
  readonly manifest: Manifest;
  /** Null when the operator has said that the key is lost. */
  readonly totp: { readonly key: string; readonly id: string } | null;
  /** Whether the file has the bytes that were saved. */
  readonly isGood: (entry: FileEntry) => Promise<boolean>;
}

/** Opens each file of the backup and compares its bytes. */
export function opensFrom(folder: BackupFolder, key: BackupKey): Restored['isGood'] {
  const verdicts = new Map<string, boolean>();
  return async ({ storedName, size, sha256 }) => {
    let isGood = verdicts.get(storedName);
    if (isGood === undefined) {
      const content = unseal(folder.file(storedName), key, ROLES.file(storedName));
      isGood = await measure(content).then(
        (found) => found.size === size && found.sha256 === sha256,
        (error: unknown) => {
          if (error instanceof CryptoError) return false;
          throw error;
        },
      );
      verdicts.set(storedName, isGood);
    }
    return isGood;
  };
}

interface MediaRow {
  readonly id: string;
  readonly file_key: string;
  readonly preview_key: string;
  readonly complaint_id: string | null;
  readonly resolution_no: number | null;
}
interface ComplaintFileRow {
  readonly complaint_id: string;
  readonly media_id: string;
}

type Prove = (parts: Restored, context: Context) => Promise<Proof>;

const READY_MEDIA = `
  SELECT id, file_key, preview_key, complaint_id, resolution_no FROM media
  WHERE status = 'READY' AND deleted_at IS NULL ORDER BY id`;

const rows: Prove = async ({ container, manifest }) => {
  const problems: string[] = [];
  let checked = 0;
  for (const { name, entry: expected } of databasesOf(manifest)) {
    const found = new Map<string, number>();
    for (const { name: table, quoted } of await container.query<{ name: string; quoted: string }>(
      name,
      TABLES,
    )) {
      const [row] = await container.query<{ count: number }>(
        name,
        `SELECT count(*) AS count FROM ${quoted}`,
      );
      found.set(table, row?.count ?? -1);
    }
    for (const table of new Set([...Object.keys(expected.rows), ...found.keys()])) {
      checked += 1;
      const [want, have] = [expected.rows[table], found.get(table)];
      if (want !== have) {
        problems.push(`${name} ${table}: ${have ?? 'no table'} instead of ${want ?? 'no table'}`);
      }
    }
    const values = await container.query<{ name: string; value: string }>(name, SEQUENCES);
    for (const [sequence, value] of Object.entries(expected.sequences)) {
      const restored = values.find((it) => it.name === sequence)?.value;
      // A sequence goes on while the backup runs, so it may be ahead, but never behind.
      if (restored === undefined || Number(restored) < value) {
        problems.push(`${name} ${sequence}: the sequence is behind`);
      }
    }
  }
  return { name: 'Rows', checked, unit: 'tables', problems };
};

const migrations: Prove = async ({ container, manifest }) => {
  const problems: string[] = [];
  let checked = 0;
  for (const { name, entry } of databasesOf(manifest)) {
    const expected = entry.migrations;
    const found = await container.query<Migration>(name, MIGRATIONS);
    checked += expected.length;
    const list = (items: readonly Migration[]) => items.map(({ hash }) => hash).join();
    if (list(found) !== list(expected)) problems.push(`${name} has other migrations`);
  }
  return { name: 'Migrations', checked, unit: 'migrations', problems };
};

/** Everything that the proofs need to know about files, read once. */
async function fileFacts({ container, manifest, isGood }: Restored, { signal }: Context) {
  const media = await container.query<MediaRow>('media', READY_MEDIA);
  const { buckets } = manifest;
  const removed = new Set(manifest.removed.map(objectName));
  const good = new Set<string>();
  const damaged = new Set<string>();
  for (const entry of manifest.files) {
    signal.throwIfAborted();
    ((await isGood(entry)) ? good : damaged).add(objectName(entry));
  }
  const problemOf = (object: string): string | null => {
    if (good.has(object)) return null;
    return damaged.has(object) ? `${object} is damaged` : `${object} is not in the backup`;
  };
  const objectsOf = (row: MediaRow) =>
    [row.file_key, row.preview_key].map((name) => objectName({ bucket: buckets.media, key: name }));
  return { media, removed, problemOf, objectsOf };
}
type FileFacts = Awaited<ReturnType<typeof fileFacts>>;

function files({ media, removed, problemOf, objectsOf }: FileFacts): Proof {
  const wanted = media.filter((row) => !objectsOf(row).some((object) => removed.has(object)));
  const problems = wanted.flatMap((row) => objectsOf(row).flatMap((it) => problemOf(it) ?? []));
  return { name: 'Files', checked: wanted.length, unit: 'photos and videos', problems };
}

async function map({ container, manifest }: Restored, facts: FileFacts): Promise<Proof> {
  const keys = mapKeysOf(await container.query<MapRow>('geo', LIVE_MAP));
  const problems = keys.flatMap(
    (key) => facts.problemOf(objectName({ bucket: manifest.buckets.tiles, key })) ?? [],
  );
  return { name: 'Map', checked: keys.length, unit: 'archives', problems };
}

/** Invariant 1: a closed complaint has evidence, and it can be shown. */
async function evidence({ container }: Restored, facts: FileFacts): Promise<Proof> {
  const closed = await container.query<{ id: string; resolution_no: number }>(
    'complaint',
    `SELECT id, resolution_no FROM complaint WHERE status = 'CLOSED' ORDER BY number`,
  );
  // Rows of a submission that is not saved yet have no complaint, and nothing to prove.
  const ready = await container.query<
    ComplaintFileRow & { kind: string; resolution_no: number | null }
  >(
    'complaint',
    `SELECT complaint_id, media_id, kind, resolution_no FROM complaint_media
     WHERE status = 'READY' AND complaint_id IN (SELECT id FROM complaint)
     ORDER BY complaint_id, position`,
  );
  const media = new Map(facts.media.map((row) => [row.id, row]));
  const problems: string[] = [];
  const shown = new Set<string>();
  for (const { complaint_id, media_id, kind, resolution_no } of ready) {
    const row = media.get(media_id);
    if (row?.complaint_id !== complaint_id || row.resolution_no !== resolution_no) {
      problems.push(`complaint ${complaint_id}: file ${media_id} is not attached to it`);
    } else if (facts.objectsOf(row).some((object) => facts.problemOf(object) !== null)) {
      problems.push(`complaint ${complaint_id}: file ${media_id} is not in the backup`);
    } else if (kind === 'EVIDENCE') {
      shown.add(`${complaint_id}/${resolution_no}`);
    }
  }
  for (const { id, resolution_no } of closed) {
    if (!shown.has(`${id}/${resolution_no}`)) {
      problems.unshift(`complaint ${id} is closed without evidence`);
    }
  }
  return { name: 'Evidence', checked: closed.length, unit: 'closed complaints', problems };
}

export async function appendOnly({
  container,
  manifest,
}: Pick<Restored, 'container' | 'manifest'>): Promise<Proof> {
  const problems: string[] = [];
  const demanded = demandedTriggers(manifest.databases);
  for (const { database, trigger } of demanded) {
    const found = await container.query<{ state: string }>(
      database,
      `SELECT tgenabled::text AS state FROM pg_trigger WHERE tgname = '${trigger}' AND NOT tgisinternal`,
    );
    if (!found.some(({ state }) => state === 'O' || state === 'A')) {
      problems.push(`${database}: ${trigger} is missing or switched off`);
    }
  }
  return { name: 'Append-only', checked: demanded.length, unit: 'triggers', problems };
}

/**
 * The key ID proves nothing: a new key can carry an old ID, as scripts/ensure-env.mjs makes it.
 * Only opening every stored secret does. Neither the secrets nor the key are printed.
 */
async function totpKey(
  { container }: Restored,
  totp: NonNullable<Restored['totp']>,
): Promise<Proof> {
  const cipher = new TotpCipher(totp.key, totp.id);
  const staff = await container.query<{ id: string; secret: string; key_id: string }>(
    'identity',
    `SELECT id, totp_secret AS secret, totp_key_id AS key_id FROM staff
     WHERE totp_secret IS NOT NULL ORDER BY id`,
  );
  const closed = staff.filter(({ id, secret, key_id }) => {
    try {
      cipher.decrypt(secret, key_id, id);
      return false;
    } catch {
      return true;
    }
  });
  const problems =
    closed.length > 0
      ? [
          `${closed.length} of ${staff.length} secrets do not open with the given TOTP_ENCRYPTION_KEY`,
        ]
      : [];
  return { name: '2FA key', checked: staff.length, unit: 'secrets opened', problems };
}

/** Every proof runs, also after another one has failed. */
export async function proveAll(parts: Restored, context: Context): Promise<Proof[]> {
  const { step } = context;
  step('counting the restored rows');
  const counted = [await rows(parts, context), await migrations(parts, context)];
  step('opening the files of the backup');
  const facts = await fileFacts(parts, context);
  const opened = [files(facts), await map(parts, facts)];
  step('checking the evidence, the logs and the 2FA key');
  const rules = [
    await evidence(parts, facts),
    await appendOnly(parts),
    ...(parts.totp ? [await totpKey(parts, parts.totp)] : []),
  ];
  return [...counted, ...opened, ...rules];
}

/** Invariant 1 once more, after the data was changed. */
export const proveEvidence = async (parts: Restored, context: Context): Promise<Proof> =>
  evidence(parts, await fileFacts(parts, context));
