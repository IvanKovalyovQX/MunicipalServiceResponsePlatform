import { createHash } from 'node:crypto';
import { constants, type FileHandle, open } from 'node:fs/promises';
import { decrypt, encrypt, type BackupKey } from '../domain/crypto.ts';
import type { Sealed } from '../domain/manifest.ts';

/** Small: the memory of a large piece is not given back soon, and a restore has 300 MB for all. */
const CHUNK = 64 * 1024;

/** Links are never followed: a link in the backup folder is not ours. */
async function* readChunks(path: string): AsyncGenerator<Buffer> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    for (;;) {
      const { buffer, bytesRead } = await file.read(Buffer.allocUnsafe(CHUNK), 0, CHUNK);
      if (bytesRead === 0) return;
      yield buffer.subarray(0, bytesRead);
    }
  } finally {
    await file.close();
  }
}

class Meter {
  size = 0;
  private readonly hash = createHash('sha256');

  async *pass(source: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
    for await (const chunk of source) {
      this.add(chunk);
      yield chunk;
    }
  }

  add(chunk: Buffer): void {
    this.size += chunk.length;
    this.hash.update(chunk);
  }

  sha256 = () => this.hash.digest('hex');
}

async function writeAll(file: FileHandle, chunk: Buffer): Promise<void> {
  for (let done = 0; done < chunk.length;) {
    done += (await file.write(chunk, done)).bytesWritten;
  }
}

/** Encrypts while it writes, so that plain data is only in memory. The file must be new. */
export async function seal(
  path: string,
  source: AsyncIterable<Buffer>,
  { key, role }: { readonly key: BackupKey; readonly role: string },
): Promise<Sealed> {
  const [plain, stored] = [new Meter(), new Meter()];
  const file = await open(path, 'wx', 0o600);
  try {
    for await (const chunk of encrypt(plain.pass(source), key, role)) {
      stored.add(chunk);
      await writeAll(file, chunk);
    }
    await file.sync();
  } finally {
    await file.close();
  }
  return {
    ...{ size: plain.size, sha256: plain.sha256() },
    ...{ storedSize: stored.size, storedSha256: stored.sha256() },
  };
}

export const unseal = (path: string, key: BackupKey, role: string) =>
  decrypt(readChunks(path), key, role);

export async function unsealText(path: string, key: BackupKey, role: string): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of unseal(path, key, role)) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

export interface Measured {
  readonly size: number;
  readonly sha256: string;
}

export async function measure(source: AsyncIterable<Buffer>): Promise<Measured> {
  const meter = new Meter();
  for await (const chunk of source) meter.add(chunk);
  return { size: meter.size, sha256: meter.sha256() };
}

/** What lies on the disk now, or null when it cannot be read as a file. */
export async function measureStored(path: string): Promise<Measured | null> {
  try {
    return await measure(readChunks(path));
  } catch (error) {
    if (['ENOENT', 'ELOOP', 'EISDIR'].includes((error as { code?: string }).code ?? ''))
      return null;
    throw error;
  }
}
