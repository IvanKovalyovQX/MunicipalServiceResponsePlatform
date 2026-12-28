import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll } from 'vitest';
import type { Machine } from './machine.ts';
import { publicCertificate, titleOf, writeNotes, type Notes } from './system.ts';

const root = mkdtempSync(join(tmpdir(), 'msrp-human-spec-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
export const newFolder = () => mkdtempSync(join(root, 'try-'));

export const SECRET = 'planted-secret-value';
export const NOTES: Notes = {
  ports: [50_001, 50_002],
  certificate: 'MSRP try 0a0b0c0d',
  system: {
    web: { citizen: 50_001, portal: 50_002, admin: 50_003, storage: 50_004, google: 50_005 },
    services: { geo: 50_011, gateway: 50_012 },
    ...{ mailbox: 50_020, cityId: 'city', complaintId: 'complaint' },
    storage: { endpoint: 'x', accessKeyId: SECRET, secretAccessKey: SECRET, uploads: 'u' },
  },
};

/** A computer in memory. `stubborn` things stay, whatever is asked. */
export class FakeMachine implements Machine {
  containers = new Map<string, { isRunning: boolean; image?: string; mount?: string }>();
  volumes = new Set<string>();
  running = new Map<number, string>();
  ports = new Set<number>();
  names: string[] = [];
  readonly stubborn = new Set<string | number>();
  dockerFails: string | undefined;
  /** Every call that changes something. */
  readonly changes: string[] = [];

  docker = (...args: string[]): Promise<string> => {
    if (this.dockerFails) return Promise.reject(new Error(this.dockerFails));
    const [command, second] = args;
    const last = args.at(-1) ?? '';
    const all = [...this.containers];
    if (command === 'version') return Promise.resolve('1');
    if (command === 'ps') {
      const image = args.find((it) => it.startsWith('ancestor='))?.slice('ancestor='.length);
      const found = all
        .filter(([, it]) => args.some((arg) => /^-a/.test(arg)) || it.isRunning)
        .filter(([, it]) => image === undefined || it.image === image);
      return Promise.resolve(found.map(([name]) => name).join('\n'));
    }
    if (command === 'inspect') return Promise.resolve(this.containers.get(last)?.mount ?? '');
    if (command === 'volume' && second === 'ls') {
      return Promise.resolve([...this.volumes].join('\n'));
    }
    this.changes.push(args.join(' '));
    if (this.stubborn.has(last)) return Promise.reject(new Error('it is in use'));
    if (command === 'rm') this.containers.delete(last);
    else if (command === 'volume') this.volumes.delete(last);
    else return Promise.reject(new Error(`not expected: ${args.join(' ')}`));
    return Promise.resolve('');
  };
  programs = () => Promise.resolve([...this.running].map(([pid, command]) => ({ pid, command })));
  kill = (pid: number, signal: NodeJS.Signals) => {
    this.changes.push(`${signal} ${pid}`);
    if (!this.stubborn.has(pid)) this.running.delete(pid);
  };
  listens = (port: number) => Promise.resolve(this.ports.has(port));
  certificates = () => Promise.resolve(this.names);
  pause = () => Promise.resolve();
}

/** A computer on which this system runs, with things of others beside it. */
export function withSystem(): { machine: FakeMachine; folder: string } {
  const folder = newFolder();
  const machine = new FakeMachine();
  writeNotes(NOTES, folder);
  mkdirSync(dirname(publicCertificate(folder)));
  writeFileSync(publicCertificate(folder), 'public');
  writeFileSync(join(dirname(publicCertificate(folder)), 'server-key.pem'), 'key');
  for (const it of ['pg', 's3', 'mq', 'redis', 'mail', 'clamav']) {
    machine.containers.set(`msrp-bktest-try-${it}`, { isRunning: true });
  }
  machine.volumes.add('msrp-bktest-try_postgres').add('msrp-bktest-try_minio');
  machine.running.set(101, titleOf('front', folder)).set(102, titleOf('geo', folder));
  for (const it of OTHERS) machine.containers.set(it, { isRunning: true });
  machine.volumes.add('msrp-bktest-tryx_postgres').add('msrp_postgres');
  machine.running.set(900, 'node --import tsx src/main.ts');
  // Another copy of the repository.
  machine.running.set(901, titleOf('front', `${folder}-other`));
  // Somebody who only looks for it.
  machine.running.set(902, `grep ${titleOf('front', folder)}`);
  return { machine, folder };
}
export const OTHERS = ['msrp-bktest-tryx-pg', 'msrp-postgres-1'];
export const othersOf = ({ containers, volumes, running }: FakeMachine) => ({
  containers: OTHERS.filter((it) => containers.has(it)),
  volumes: ['msrp-bktest-tryx_postgres', 'msrp_postgres'].filter((it) => volumes.has(it)),
  programs: [900, 901, 902].filter((it) => running.has(it)),
});
