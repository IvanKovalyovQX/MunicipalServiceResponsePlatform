/* The names, files and notes of the one try system. */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREFIX } from 'backup/test/support/containers.ts';
import type { Program } from './machine.ts';

export const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url));
export const FOLDER = join(REPOSITORY, '.cache/try');
/** Containers and volumes are taken by these exact names, never by the prefix of all tests. */
export const ID = 'try';
const OWN = `${PREFIX}${ID}`;
export const CONTAINERS = ['pg', 's3', 'mq', 'redis', 'mail', 'clamav'].map((it) => `${OWN}-${it}`);
export const VOLUMES = ['postgres', 'minio'].map((it) => `${OWN}_${it}`);
export const hasOurName = (name: string) =>
  name.startsWith(`${OWN}-`) || name.startsWith(`${OWN}_`);

/** The title of a program. The folder is in it, so another copy of the repository has another. */
export const titleOf = (name: string, folder = FOLDER) => `msrp-try:${folder}#${name}`;
export const ownPrograms = (all: readonly Program[], folder = FOLDER) =>
  all.flatMap(({ pid, command }) => {
    const mark = titleOf('', folder);
    return command.startsWith(mark) ? [{ pid, name: command.slice(mark.length) }] : [];
  });

export interface Notes {
  /** Every port that a program or container of this system may listen on. */
  readonly ports: readonly number[];
  /** Of the authority in the keychain. */
  readonly certificate: string;
  /** Known when the system runs. */
  readonly system?: {
    readonly web: Readonly<Record<'citizen' | 'portal' | 'admin' | 'storage' | 'google', number>>;
    readonly services: Readonly<Record<string, number>>;
    readonly mailbox: number;
    readonly cityId: string;
    /** A public complaint with a file. */
    readonly complaintId: string;
    readonly storage: {
      readonly endpoint: string;
      readonly accessKeyId: string;
      readonly secretAccessKey: string;
      readonly uploads: string;
    };
  };
}
const NOTES = 'system.json';

/** Only the owner reads it, from the first byte on. */
export function writePrivate(path: string, text: string): void {
  writeFileSync(`${path}.new`, text, { mode: 0o600 });
  chmodSync(`${path}.new`, 0o600);
  renameSync(`${path}.new`, path);
}
export function writeNotes(notes: Notes, folder = FOLDER): void {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writePrivate(join(folder, NOTES), JSON.stringify(notes));
}
export function readNotes(folder = FOLDER): Notes | null {
  const path = join(folder, NOTES);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Notes) : null;
}
export const privateFile = (folder = FOLDER) => join(folder, 'people.md');
export const publicCertificate = (folder = FOLDER) => join(folder, 'certificate/trust-me.pem');
export const url = (port: number, path = '') => `https://localhost:${port}${path}`;
