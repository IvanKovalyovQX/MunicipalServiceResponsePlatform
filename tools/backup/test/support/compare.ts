import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { GetObjectCommand, ListObjectsV2Command, type S3Client } from '@aws-sdk/client-s3';
import { SEQUENCES, TABLES } from '../../src/adapters/source-databases.ts';
import { DATABASES, type Database } from '../../src/domain/databases.ts';
import { withPool, type Urls } from './data-d.ts';

export type Rows = Record<string, readonly unknown[]>;

/** Every row of every table, as text that can be compared, in an order of its own. */
export async function rowsOf(url: string): Promise<Rows> {
  return withPool(url, async (pool) => {
    const { rows: tables } = await pool.query<{ name: string; quoted: string }>(TABLES);
    const found: Rows = {};
    for (const { name, quoted } of tables) {
      const { rows } = await pool.query<{ row: object }>(
        `SELECT to_jsonb(t) AS row FROM ${quoted} t ORDER BY to_jsonb(t)::text`,
      );
      found[name] = rows.map(({ row }) => row);
    }
    const { rows: sequences } = await pool.query(SEQUENCES);
    return { ...found, sequences };
  });
}

export async function allRows(urls: Urls): Promise<Record<Database, Rows>> {
  const all = {} as Record<Database, Rows>;
  for (const name of DATABASES) all[name] = await rowsOf(urls[name]);
  return all;
}

/** Name to size, hash and headers. Null when there is no such bucket. */
export async function objectsOf(s3: S3Client, Bucket: string) {
  const page = await s3.send(new ListObjectsV2Command({ Bucket })).catch((error: Error) => {
    if (error.name === 'NoSuchBucket') return null;
    throw error;
  });
  if (!page) return null;
  const found: Record<string, { size: number; sha256: string; type?: string; cache?: string }> = {};
  for (const { Key = '' } of page.Contents ?? []) {
    const { Body, ContentType, CacheControl } = await s3.send(
      new GetObjectCommand({ Bucket, Key }),
    );
    const bytes = Buffer.from((await Body?.transformToByteArray()) ?? []);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    found[Key] = { size: bytes.length, sha256, type: ContentType, cache: CacheControl };
  }
  return found;
}
export const bytesOnly = (objects: Awaited<ReturnType<typeof objectsOf>>) =>
  Object.fromEntries(
    Object.entries(objects ?? {}).map(([key, { size, sha256 }]) => [key, { size, sha256 }]),
  );

/** Every file of a folder with its size and time of change. */
export async function treeOf(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true, recursive: true });
  const lines = entries
    .filter((it) => it.isFile() && it.name !== '.lock')
    .map(async (it) => {
      const path = join(it.parentPath, it.name);
      const { size, mtimeMs } = await stat(path);
      return `${path} ${size} ${mtimeMs}`;
    });
  return (await Promise.all(lines)).sort();
}

/** Databases of a server, those that refuse connections marked. */
export const databasesOf = (adminUrl: string) =>
  withPool(adminUrl, async (pool) => {
    const { rows } = await pool.query<{ name: string }>(
      `SELECT datname || CASE WHEN datallowconn THEN '' ELSE ' (closed)' END AS name
       FROM pg_database WHERE datname <> 'template0' ORDER BY 1`,
    );
    return rows.map(({ name }) => name);
  });
