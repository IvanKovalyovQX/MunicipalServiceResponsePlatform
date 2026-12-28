import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { reasonNotToStart, type Places } from './checks.ts';
import { FakeMachine, newFolder, withSystem } from './stand-ins.ts';
import { titleOf } from './system.ts';

/** A map folder with every file, unless one is named. */
function map(missing = ''): string {
  const folder = newFolder();
  const districts = Array.from({ length: 10 }, (_, id) => ({
    ...{ type: 'relation', id, tags: { admin_level: '7' } },
  }));
  const files = [
    'areas.json',
    'streets.json',
    ...districts.map(({ id }) => `buildings-${id}.json`),
  ];
  for (const name of files) if (name !== missing) writeFileSync(join(folder, name), '{}');
  writeFileSync(join(folder, 'districts.json'), JSON.stringify({ elements: districts }));
  return folder;
}
class Ready extends FakeMachine {
  freeKb = 9_000_000;
  missingImage = '';
  override docker = (...args: string[]) => Promise.resolve().then(() => this.answer(args));
  private answer(args: string[]): string {
    if (this.dockerFails) throw new Error(this.dockerFails);
    if (args[0] === 'image') {
      if (args.at(-1) === this.missingImage) throw new Error('No such image');
      return 'sha256:1';
    }
    if (args[0] === 'run') {
      this.changes.push('run');
      return `Filesystem\noverlay 1 1 ${this.freeKb} 1% /`;
    }
    if (args[0] === 'version') return '1';
    return [...this.containers.keys()].join('\n');
  }
}
const places = (over: Places = {}): Places => ({
  ...{ folder: join(newFolder(), 'try'), map: map(), openssl: () => Promise.resolve() },
  ...over,
});

test('AC-05: with everything there it may start', async () => {
  expect(await reasonNotToStart(new Ready(), places())).toBeUndefined();
});

const REASONS: [string, (machine: Ready) => Places | undefined, string][] = [
  ['no Docker', (it) => void (it.dockerFails = 'no'), 'Docker does not answer'],
  [
    'a missing image',
    (it) => void (it.missingImage = 'msrp-media-tools'),
    'msrp-media-tools is missing',
  ],
  ['a missing map file', () => ({ map: map('buildings-3.json') }), 'buildings-3.json is missing'],
  ['no openssl', () => ({ openssl: () => Promise.reject(new Error('no')) }), 'openssl is missing'],
  [
    'another disposable system',
    (it) => void it.containers.set('msrp-bktest-speed-1-pg', { isRunning: true }),
    'msrp-bktest-speed-1-pg',
  ],
  ['a port of the API tests', (it) => void it.ports.add(4005), 'port 4005 is in use'],
  ['a port of the browser journeys', (it) => void it.ports.add(5274), 'port 5274 is in use'],
  ['a port of the WebKit journeys', (it) => void it.ports.add(5379), 'port 5379 is in use'],
];
test.each(REASONS)('AC-05 d e: %s is a reason, and nothing was made', async (_, arrange, text) => {
  const machine = new Ready();
  const over = arrange(machine);
  expect(await reasonNotToStart(machine, places(over ?? {}))).toContain(text);
  expect(machine.changes).toEqual([]);
});

test('AC-05: too little space in Docker is a reason', async () => {
  const machine = new Ready();
  machine.freeKb = 1000;
  expect(await reasonNotToStart(machine, places())).toContain('less than 5 GB');
});

test('AC-05 a: a system, or a part of one, is a reason and is not changed', async () => {
  const { machine, folder } = withSystem();
  expect(await reasonNotToStart(machine, places({ folder }))).toContain('try:system remove');
  expect(machine.changes).toEqual([]);
  const other = new Ready();
  other.containers.set('msrp-bktest-try-pg', { isRunning: false });
  expect(await reasonNotToStart(other, places())).toContain('try:system remove');
  const orphan = new Ready();
  const free = places();
  orphan.running.set(7, titleOf('geo', free.folder));
  expect(await reasonNotToStart(orphan, free)).toContain('try:system remove');
  const kept = newFolder();
  mkdirSync(join(kept, 'certificate'));
  expect(await reasonNotToStart(new Ready(), places({ folder: kept }))).toContain('remove');
});
