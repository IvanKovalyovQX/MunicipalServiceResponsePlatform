import { existsSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { get } from 'node:http';
import { PREFIX } from 'backup/test/support/containers.ts';
import type { Machine } from './machine.ts';
import {
  CONTAINERS,
  FOLDER,
  hasOurName,
  ownPrograms,
  publicCertificate,
  readNotes,
  url,
  type Notes,
} from './system.ts';

export interface State {
  readonly verdict: 'RUNNING' | 'BROKEN' | 'NOT THERE';
  readonly broken: readonly string[];
  readonly warnings: readonly string[];
  readonly notes: Notes | null;
}
/** Of the API tests and the two browser suites. `pnpm dev` has others and may run beside. */
export const TEST_PORTS: readonly number[] = [
  ...Array.from({ length: 20 }, (_, index) => 4000 + index),
  ...[4099, 5273, 5274, 5275, 5373, 5374, 5375, 5379],
];
const ANSWER_MS = 10_000;
export const UNDER_WAY = 'a start is under way';

export interface Answer {
  readonly status: number;
  readonly text: string;
}
/** Asks as a browser that trusts only the certificate of this system. */
export type Ask = (address: string, headers?: Record<string, string>) => Promise<Answer>;
export const askWith =
  (folder: string): Ask =>
  (address, headers = {}) =>
    new Promise((resolve, reject) => {
      const isSecure = address.startsWith('https:');
      const ca = isSecure ? readFileSync(publicCertificate(folder)) : undefined;
      const options = { headers, agent: false as const, timeout: ANSWER_MS };
      const asked = isSecure ? request(address, { ...options, ca }) : get(address, options);
      asked.on('response', (answer) => {
        let text = '';
        answer.setEncoding('latin1').on('data', (part: string) => (text += part));
        answer.on('end', () => resolve({ status: answer.statusCode ?? 0, text }));
        answer.on('error', reject);
      });
      asked.on('timeout', () => asked.destroy(new Error('no answer')));
      asked.on('error', reject);
      if (isSecure) asked.end();
    });

const linkIn = (text: string, pattern: RegExp) =>
  pattern.exec(text)?.[1]?.replaceAll('\\u0026', '&');

/** Every part once, the way a person would use it. */
async function silentParts(system: NonNullable<Notes['system']>, ask: Ask): Promise<string[]> {
  const { web, services, mailbox, cityId, complaintId } = system;
  const page = (port: number) => async () => {
    const { status, text } = await ask(url(port, '/'));
    return status === 200 && text.includes('<script');
  };
  const is200 = (address: string, headers?: Record<string, string>) => async () =>
    [200, 206].includes((await ask(address, headers)).status);
  const parts: [string, () => Promise<boolean>][] = [
    ...Object.entries(services).map(([name, port]): [string, () => Promise<boolean>] => [
      `the service ${name}`,
      is200(`http://127.0.0.1:${port}/health/ready`),
    ]),
    ['the resident application', page(web.citizen)],
    ['the staff portal', page(web.portal)],
    ['the admin panel', page(web.admin)],
    ['the Google stand-in', is200(url(web.google, '/.well-known/openid-configuration'))],
    ['the test mailbox', is200(`http://127.0.0.1:${mailbox}/readyz`)],
    [
      'the map tiles',
      async () => {
        const { text } = await ask(url(web.citizen, '/api/v1/cities'));
        const { items } = JSON.parse(text) as { items: { id: string; tilesUrl?: string }[] };
        const address = items.find(({ id }) => id === cityId)?.tilesUrl;
        return address !== undefined && is200(address, { range: 'bytes=0-99' })();
      },
    ],
    [
      'a signed file link',
      async () => {
        const { text } = await ask(url(web.citizen, `/api/v1/complaints/${complaintId}`));
        const address = linkIn(text, /"url":"(https:[^"]+)"/);
        return address !== undefined && is200(address)();
      },
    ],
  ];
  const isWell = await Promise.all(parts.map(([, works]) => works().catch(() => false)));
  return parts.flatMap(([name], index) => (isWell[index] ? [] : [`${name} does not answer`]));
}

/** Changes nothing. */
export async function stateOf(
  machine: Machine,
  folder = FOLDER,
  ask = askWith(folder),
): Promise<State> {
  const broken: string[] = [];
  const warnings: string[] = [];
  const programs = ownPrograms(await machine.programs(), folder);
  let notes: Notes | null = null;
  try {
    notes = readNotes(folder);
  } catch {
    broken.push('the notes of the system cannot be read');
  }
  let running: string[] = [];
  let all: string[] = [];
  try {
    const list = async (...more: string[]) =>
      (await machine.docker('ps', ...more, '--format', '{{.Names}}')).split('\n').filter(Boolean);
    [running, all] = [await list(), await list('-a')];
  } catch {
    broken.push('Docker does not answer');
  }
  const isThere = notes !== null || programs.length > 0 || all.some(hasOurName);
  const others = running.filter((it) => it.startsWith(PREFIX) && !hasOurName(it));
  const inUse = (await Promise.all(TEST_PORTS.map((port) => machine.listens(port)))).includes(true);
  if (others.length > 0 || inUse) warnings.push('a test run is going on, which makes this slow');
  if (!isThere && broken.length === 0) {
    return { verdict: 'NOT THERE', broken, warnings, notes };
  }
  if (programs.some(({ name }) => name === 'start')) broken.push(UNDER_WAY);
  else if (isThere && !notes?.system)
    broken.push('its start did not end. Run `pnpm try:system remove`');
  if (!broken.includes('Docker does not answer')) {
    for (const name of CONTAINERS.filter((it) => !running.includes(it))) {
      broken.push(`the container ${name} does not run`);
    }
  }
  if (notes?.system && existsSync(publicCertificate(folder))) {
    broken.push(...(await silentParts(notes.system, ask)));
  } else if (notes?.system) broken.push('the certificate is missing');
  return { verdict: broken.length > 0 ? 'BROKEN' : 'RUNNING', broken, warnings, notes };
}
