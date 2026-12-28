import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { describe, startSystem, type Steps } from './lifecycle.ts';
import { newFolder, NOTES, SECRET } from './stand-ins.ts';
import { UNDER_WAY, type State } from './state.ts';
import { writeNotes } from './system.ts';

const running: State = { verdict: 'BROKEN', broken: [UNDER_WAY], warnings: [], notes: NOTES };
function steps(over: Partial<Steps> = {}) {
  const calls: string[] = [];
  const said: string[] = [];
  const call =
    <T>(name: string, answer: T) =>
    () => (calls.push(name), Promise.resolve(answer));
  const all: Steps = {
    say: (text) => void said.push(text),
    interrupted: new Promise(() => {}),
    ...{
      check: call('check', undefined),
      make: call('make', NOTES),
      stop: call('stop', undefined),
    },
    ...{ look: call('look', running), finish: call('finish', undefined) },
    remove: call('remove', { isClean: true, left: [] }),
    ...over,
  };
  return { all, calls, said };
}
const fails = (text: string) => () => Promise.reject<never>(new Error(text));

test('AC-01 AC-NFR-01: it says the addresses and paths, and no secret', async () => {
  const { all, calls, said } = steps();
  expect(await startSystem(all)).toBe('RUNNING');
  expect(calls).toEqual(['check', 'make', 'look', 'finish']);
  const text = said.join('\n');
  for (const it of [
    ...['https://localhost:50001', 'https://localhost:50002', 'https://localhost:50003'],
    ...['http://127.0.0.1:50020', 'people.md', 'trust-me.pem', 'security add-trusted-cert'],
    'security delete-certificate -c "MSRP try 0a0b0c0d"',
  ]) {
    expect(text).toContain(it);
  }
  expect(JSON.stringify(NOTES)).toContain(SECRET);
  expect(describe(NOTES)).not.toContain(SECRET);
});

test('AC-05: a reason not to start makes and removes nothing', async () => {
  const { all, calls, said } = steps({ check: () => Promise.resolve('Docker does not answer') });
  expect(await startSystem(all)).toBe('NOT STARTED');
  expect(calls).toEqual([]);
  expect(said).toEqual(['- Docker does not answer']);
});

const errors: [string, () => Partial<Steps>][] = [
  ['make', () => ({ make: fails('broken part') })],
  ['look', () => ({ look: fails('broken part') })],
  ['the state', () => ({ look: () => Promise.resolve({ ...running, broken: ['broken part'] }) })],
  ['finish', () => ({ finish: fails('broken part') })],
  [
    'an interruption',
    () => ({ make: () => new Promise(() => {}), interrupted: fails('broken part')() }),
  ],
];
test.each(errors)('AC-05 c: after an error in %s everything is removed', async (_, over) => {
  const { all, calls, said } = steps(over());
  expect(await startSystem(all)).toBe('NOT STARTED');
  expect(calls.slice(-2)).toEqual(['stop', 'remove']);
  expect(said).toContain('- broken part');
});

test('an unknown command is refused', () => {
  const bin = fileURLToPath(new URL('../bin.mjs', import.meta.url));
  for (const args of [[], ['phone'], ['state', '--all'], ['constructor']]) {
    const { status, stdout } = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });
    expect({ status, stdout }).toEqual({
      status: 2,
      stdout: 'Use: pnpm try:system start | state | files | remove\n',
    });
  }
});

test('AC-NFR-01: only the owner can read the notes', () => {
  const folder = join(newFolder(), 'try');
  writeNotes(NOTES, folder);
  expect(statSync(folder).mode & 0o777).toBe(0o700);
  expect(statSync(join(folder, 'system.json')).mode & 0o777).toBe(0o600);
});

test('AC-06: the record form has every step of the checklist, once', () => {
  const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const steps = (text: string) =>
    [...text.matchAll(/^\| ([0A-Z]\.?\d) /gm)].map(([, step = '']) => step);
  const checklist = steps(read('checklist.md'));
  expect(checklist.length).toBeGreaterThan(25);
  // Firefox repeats the steps of Safari.
  const repeated = [1, 2, 3, 4, 5].map((step) => `C${step}`);
  expect(steps(read('record-form.md')).sort()).toEqual([...checklist, ...repeated].sort());
  expect(read('record-form.md')).toMatch(/^Built: /m);
});
