import { X509Certificate } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { AUTHORITY_PREFIX, distrustCommand } from './certificate.ts';
import type { Machine } from './machine.ts';
import {
  CONTAINERS,
  FOLDER,
  hasOurName,
  ownPrograms,
  publicCertificate,
  readNotes,
  REPOSITORY,
  VOLUMES,
} from './system.ts';

export interface Removal {
  readonly isClean: boolean;
  /** What is left, and what to do. */
  readonly left: readonly string[];
}
/** `start` and the import tidy up after themselves, which takes them longer. */
const PATIENCE_MS = { start: 120_000, other: 20_000 };
const TILES = join(REPOSITORY, '.cache/osm/tiles-');
const lines = (text: string) => text.split('\n').filter(Boolean);

/** Containers of the map and media tools have no name of ours, but they use our folders. */
export async function toolsThatUse(machine: Machine, folders: readonly string[]) {
  const images = ['msrp-tippecanoe', 'msrp-media-tools'];
  const found: string[] = [];
  for (const image of images) {
    for (const id of lines(await machine.docker('ps', '-aq', '--filter', `ancestor=${image}`))) {
      const format = '{{range .Mounts}}{{println .Source}}{{end}}';
      // It may have ended in the meantime.
      const mounts = await machine.docker('inspect', '-f', format, id).catch(() => '');
      if (lines(mounts).some((it) => folders.some((own) => it.includes(own)))) found.push(id);
    }
  }
  return found;
}

/** By the title, because a process number can belong to somebody else by now. */
async function endPrograms(machine: Machine, folder: string, self: number): Promise<void> {
  const own = async () =>
    ownPrograms(await machine.programs(), folder).filter(({ pid }) => pid !== self);
  const first = await own();
  // One that starts the system ends its programs itself.
  const starter = first.filter(({ name }) => name === 'start');
  for (const { pid } of starter.length > 0 ? starter : first) machine.kill(pid, 'SIGTERM');
  const patience = starter.length > 0 ? PATIENCE_MS.start : PATIENCE_MS.other;
  for (let waited = 0; waited < patience; waited += 250) {
    if ((await own()).length === 0) return;
    await machine.pause(250);
  }
  for (const { pid } of await own()) machine.kill(pid, 'SIGKILL');
  await machine.pause(1000);
}

async function removeFromDocker(machine: Machine, folder: string) {
  await machine.docker('version', '--format', '{{.Server.Version}}');
  // The import starts a tool that outlives it, in a folder that all imports share. It is not
  // ours to remove, because it can be of another import, but it ends by itself.
  for (let waited = 0; waited < 120_000; waited += 500) {
    if ((await toolsThatUse(machine, [TILES])).length === 0) break;
    await machine.pause(500);
  }
  const containers = lines(await machine.docker('ps', '-a', '--format', '{{.Names}}'));
  const own = containers.filter((it) => CONTAINERS.includes(it));
  const tools = await toolsThatUse(machine, [folder]);
  for (const it of [...own, ...tools]) {
    // Another call may be removing it. What is left is found afterwards.
    await machine.docker('rm', '-f', '-v', it).catch(() => undefined);
  }
  const volumes = lines(await machine.docker('volume', 'ls', '-q'));
  for (const it of volumes.filter((name) => VOLUMES.includes(name))) {
    await machine.docker('volume', 'rm', it).catch(() => undefined);
  }
}

async function leftInDocker(machine: Machine, folder: string): Promise<string[]> {
  const containers = lines(await machine.docker('ps', '-a', '--format', '{{.Names}}'));
  const volumes = lines(await machine.docker('volume', 'ls', '-q'));
  const tools = await toolsThatUse(machine, [folder]);
  const imports = await toolsThatUse(machine, [TILES]);
  return [
    ...containers.filter(hasOurName).map((it) => `the container ${it} is left`),
    ...volumes.filter(hasOurName).map((it) => `the volume ${it} is left`),
    ...tools.map((it) => `a container of the map or media tools is left: ${it}`),
    ...imports.map(
      (it) => `a map import is still at work, of this system or another: container ${it}`,
    ),
  ];
}

function nameOf(path: string): string | undefined {
  try {
    return /^CN=(.*)$/m.exec(new X509Certificate(readFileSync(path)).subject)?.[1];
  } catch {
    return undefined;
  }
}

/** Everything but the public certificate, which the person may still need. */
async function emptyFolder(folder: string, isCertificateKept: boolean): Promise<void> {
  if (!isCertificateKept || !existsSync(publicCertificate(folder))) {
    await rm(folder, { recursive: true, force: true });
    return;
  }
  const kept = publicCertificate(folder);
  for (const place of [folder, dirname(kept)]) {
    for (const name of await readdir(place)) {
      const path = join(place, name);
      if (!kept.startsWith(path)) await rm(path, { recursive: true, force: true });
    }
  }
}

/** Removes the system as far as possible and then looks at what is left. */
export async function removeSystem(
  machine: Machine,
  folder = FOLDER,
  self = process.pid,
): Promise<Removal> {
  const left: string[] = [];
  const attempt = async <T>(what: string, work: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await work();
    } catch (error) {
      left.push(`${what}: ${error instanceof Error ? error.message : 'unknown error'}`);
      return undefined;
    }
  };
  // Unreadable notes must not keep the rest from being removed.
  let ports: readonly number[] = [];
  try {
    ports = readNotes(folder)?.ports ?? [];
  } catch {
    left.push('the notes of the system cannot be read, so its ports were not checked');
  }
  await attempt('its programs', () => endPrograms(machine, folder, self));
  const docker = 'Docker does not answer, so its containers were not checked';
  const before = left.length;
  await attempt(docker, () => removeFromDocker(machine, folder));
  if (left.length === before) {
    left.push(...((await attempt(docker, () => leftInDocker(machine, folder))) ?? []));
  }
  const names = (await attempt('the keychain', () => machine.certificates(AUTHORITY_PREFIX))) ?? [];
  // One of an earlier system does not need the file of this one.
  const isKept = names.includes(nameOf(publicCertificate(folder)) ?? '');
  await attempt('its files', () => emptyFolder(folder, isKept));

  const programs = await attempt('its programs', () => machine.programs());
  for (const { pid, name } of ownPrograms(programs ?? [], folder)) {
    if (pid !== self) left.push(`the program ${name} is left, process ${pid}`);
  }
  for (const port of ports) {
    if (await machine.listens(port)) left.push(`port ${port} is still in use`);
  }
  if (!isKept && existsSync(folder)) left.push(`the folder ${folder} is left`);
  for (const name of names) {
    left.push(
      `the certificate "${name}" is still trusted. Remove it, then run this again:\n  ${distrustCommand(name)}`,
    );
  }
  return { isClean: left.length === 0, left };
}
