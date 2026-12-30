import { DATABASES, OLD_DATABASES, type Database, type OldDatabase } from './databases.ts';

/** Version 1 was written before there was an `analytics` database. Each holds exactly its list. */
const CONTENTS = { 1: OLD_DATABASES, 2: DATABASES } as const;
export const MANIFEST_VERSION = 2;

/** Sizes and SHA-256 of a file before and after encryption. */
export interface Sealed {
  readonly size: number;
  readonly sha256: string;
  readonly storedSize: number;
  readonly storedSha256: string;
}

export interface Migration {
  readonly hash: string;
  readonly createdAt: string;
}

export interface DatabaseEntry extends Sealed {
  /** File name in the folder of the set. */
  readonly dump: string;
  readonly takenAt: string;
  readonly serverVersion: string;
  readonly extensions: Readonly<Record<string, string>>;
  readonly migrations: readonly Migration[];
  /** Every table with its rows in the dump. */
  readonly rows: Readonly<Record<string, number>>;
  /** Next values may already be higher in the dump: sequences are not part of a snapshot. */
  readonly sequences: Readonly<Record<string, number>>;
}

export interface ObjectId {
  readonly bucket: string;
  readonly key: string;
}
export interface FileEntry extends ObjectId, Sealed {
  /** The tag that storage gave to the object. */
  readonly tag: string;
  /** Name in the folder of stored files. */
  readonly storedName: string;
}

/** `analytics` is missing in version 1. */
export type DatabaseEntries = Readonly<Record<OldDatabase, DatabaseEntry>> &
  Partial<Readonly<Record<Database, DatabaseEntry>>>;

export interface Manifest {
  readonly version: keyof typeof CONTENTS;
  readonly set: string;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly git: { readonly commit: string; readonly hasLocalChanges: boolean } | null;
  readonly databases: DatabaseEntries;
  readonly files: readonly FileEntry[];
  /** Files that nobody needed any more when their turn came. */
  readonly removed: readonly ObjectId[];
  /** Files that the database needs and storage does not have. Such a set never passes. */
  readonly missing: readonly ObjectId[];
  readonly buckets: { readonly media: string; readonly tiles: string };
  readonly backupKeyId: string;
  readonly totpKeyId: string;
  readonly deletedAccounts: { readonly count: number; readonly latest: string | null };
}

/** Written into a set that has passed every proof. */
export interface CheckRecord {
  readonly version: 1;
  readonly set: string;
  readonly checkedAt: string;
  readonly durationMs: number;
  readonly ageMs: number;
  /** Recognises the 2FA key that was proven. Null when there was no secret to open. */
  readonly totpKeyFingerprint: string | null;
}

export const objectName = ({ bucket, key }: ObjectId) => `${bucket}/${key}`;
/** The databases that this backup holds, in their order. */
export const databasesOf = ({ databases }: Pick<Manifest, 'databases'>) =>
  DATABASES.flatMap((name) => {
    const entry = databases[name];
    return entry ? [{ name, entry }] : [];
  });
export const dumpName = (database: Database) => `${database}.dump.enc`;

const STORED_NAME = /^[0-9a-f]{32}\.enc$/;
const SHA256 = /^[0-9a-f]{64}$/;
export const isStoredName = (name: string) => STORED_NAME.test(name);

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isSize = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isHash = (value: unknown) => typeof value === 'string' && SHA256.test(value);
const isTime = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isCounts = (value: unknown) => isFields(value) && Object.values(value).every(isSize);
const isSealed = (value: Fields) =>
  isSize(value.size) &&
  isSize(value.storedSize) &&
  isHash(value.sha256) &&
  isHash(value.storedSha256);
const isObjectId = (value: unknown): value is Fields =>
  isFields(value) && typeof value.bucket === 'string' && typeof value.key === 'string';
const isFile = (value: unknown) =>
  isObjectId(value) &&
  isSealed(value) &&
  typeof value.tag === 'string' &&
  typeof value.storedName === 'string' &&
  isStoredName(value.storedName);
const isDatabase = (value: unknown, database: Database) =>
  isFields(value) &&
  isSealed(value) &&
  value.dump === dumpName(database) &&
  isTime(value.takenAt) &&
  isCounts(value.rows) &&
  isCounts(value.sequences) &&
  Array.isArray(value.migrations) &&
  value.migrations.length > 0 &&
  value.migrations.every((it) => isFields(it) && typeof it.hash === 'string');

/** Null when the text is not a manifest of this set. File names in it can never leave the folder. */
export function parseManifest(text: string, set: string): Manifest | null {
  const value = parseJson(text);
  if (!isFields(value) || value.set !== set) return null;
  if (value.version !== 1 && value.version !== 2) return null;
  const expected: readonly Database[] = CONTENTS[value.version];
  const { databases, files, removed, missing, buckets } = value;
  const isValid =
    isFields(databases) &&
    Object.keys(databases).length === expected.length &&
    expected.every((name) => isDatabase(databases[name], name)) &&
    Array.isArray(files) &&
    files.every(isFile) &&
    [removed, missing].every((list) => Array.isArray(list) && list.every(isObjectId)) &&
    isFields(buckets) &&
    [buckets.media, buckets.tiles].every((name) => typeof name === 'string') &&
    [value.startedAt, value.finishedAt].every(isTime);
  return isValid ? (value as unknown as Manifest) : null;
}

export function parseCheckRecord(text: string, set: string): CheckRecord | null {
  const value = parseJson(text);
  const isValid =
    isFields(value) && value.version === 1 && value.set === set && isTime(value.checkedAt);
  return isValid ? (value as unknown as CheckRecord) : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A stored file is used again only for the very same object. Its bytes are compared apart. */
export const isSameObject = (
  entry: FileEntry,
  object: ObjectId & { readonly size: number; readonly tag: string },
): boolean =>
  objectName(entry) === objectName(object) &&
  entry.size === object.size &&
  entry.tag === object.tag;
