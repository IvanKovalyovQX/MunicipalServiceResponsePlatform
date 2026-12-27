import { readFile } from 'node:fs/promises';
import { PREFIX } from './containers.ts';

export type Env = Readonly<Record<string, string | undefined>>;

/** Ports of the development stack, of the API tests and of the browser tests. */
export const SHARED_PORTS: readonly number[] = [
  ...[1025, 3099, 3310, 4099, 5432, 5672, 6379, 8025, 9000, 9001, 15672],
  ...Array.from({ length: 8 }, (_, index) => 3000 + index),
  ...Array.from({ length: 20 }, (_, index) => 4000 + index),
  ...[5173, 5174, 5175, 5273, 5274, 5275],
];
const ADDRESS = /(_URL|_ENDPOINT)$/;

/**
 * Refuses anything that could reach the shared development containers. With `ports`, every address
 * must also be one that this test run has made itself.
 */
export function assertOwnTargets(env: Env, ports?: ReadonlySet<number>): void {
  const container = env.BACKUP_POSTGRES_CONTAINER;
  if (container !== undefined && !container.startsWith(PREFIX)) {
    throw new Error('Refusing to use a container that is not of these tests');
  }
  const check = (name: string, host: string, port: string) => {
    const number = Number(port);
    const isOwn = port !== '' && !SHARED_PORTS.includes(number) && (!ports || ports.has(number));
    if (host !== '127.0.0.1' || !isOwn) throw new Error(`Refusing to use the address in ${name}`);
  };
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) continue;
    if (name.endsWith('_PORT')) check(name, '127.0.0.1', value);
    else if (name === 'CLAMAV_HOST') check(name, value, env.CLAMAV_PORT ?? '');
    else if (ADDRESS.test(name) && URL.canParse(value)) {
      const { hostname, port } = new URL(value);
      check(name, hostname, port);
    }
  }
}

/** Reads what `probe.mjs` has written: every connection must go to a port of this run. */
export async function assertOwnRecords(path: string, ports: ReadonlySet<number>): Promise<void> {
  for (const line of (await readFile(path, 'utf8')).split('\n').filter(Boolean)) {
    const { connect } = JSON.parse(line) as { connect?: { host?: string; port?: unknown } };
    if (!connect) continue;
    const isLocal = connect.host === '127.0.0.1' || connect.host === '::1';
    if (!isLocal || !ports.has(Number(connect.port))) {
      throw new Error(`A program connected to ${connect.host}:${String(connect.port)}`);
    }
  }
}
