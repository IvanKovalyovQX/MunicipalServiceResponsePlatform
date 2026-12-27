import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Every place where one of the secrets is seen. Names the needle, never its value. */
export function findIn(
  where: string,
  content: Buffer | string,
  needles: Readonly<Record<string, string | Buffer>>,
): string[] {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content);
  return Object.entries(needles)
    .filter(([, value]) => bytes.includes(value))
    .map(([name]) => `${name} in ${where}`);
}

export async function filesOf(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true, recursive: true });
  return entries.filter((it) => it.isFile()).map((it) => join(it.parentPath, it.name));
}

/** Leaks and files that are not encrypted. The compressed dump of a canary would show no canary. */
export async function inspectFolder(
  folder: string,
  needles: Readonly<Record<string, string | Buffer>>,
  { mustBeEncrypted }: { readonly mustBeEncrypted: boolean },
): Promise<string[]> {
  const problems: string[] = [];
  for (const path of await filesOf(folder)) {
    // Files come and go while a command runs.
    const content = await readFile(path).catch(() => null);
    if (!content) continue;
    problems.push(...findIn(path, content, needles));
    const isOwnText = /\/\.(msrp-backup|lock)(\.\d+)?$/.test(path);
    // A file that was just opened has no bytes yet.
    const isSealed = content.length === 0 || content.subarray(0, 7).toString() === 'MSRPBAK';
    if (mustBeEncrypted && !isOwnText && !isSealed) problems.push(`plain file ${path}`);
  }
  return problems;
}
