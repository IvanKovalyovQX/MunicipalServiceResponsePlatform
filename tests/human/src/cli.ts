/* `pnpm try:system start | state | files | remove`: a system that a person tries by hand. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { reasonNotToStart } from './checks.ts';
import { listFiles } from './files.ts';
import { describe, messageOf, startSystem } from './lifecycle.ts';
import { thisMachine as machine } from './machine.ts';
import { writeBuildIntoRecord } from './record.ts';
import { removeSystem } from './remove.ts';
import { stateOf } from './state.ts';
import { FOLDER, readNotes } from './system.ts';

const say = (text: string) => console.log(text);
const end = (verdict: string, code: number) => (say(`TRY SYSTEM: ${verdict}`), code);

async function start(): Promise<number> {
  let stop = () => Promise.resolve();
  let interrupt = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    interrupt = () => reject(new Error('it was interrupted'));
  });
  interrupted.catch(() => undefined);
  const outcome = await startSystem({
    say,
    interrupted,
    check: () => reasonNotToStart(machine),
    make: async () => {
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, interrupt);
      // Everything that a used part keeps for a while belongs to the system.
      mkdirSync(join(FOLDER, 'tmp'), { recursive: true, mode: 0o700 });
      process.env.TMPDIR = join(FOLDER, 'tmp');
      process.env.MEDIA_TOOLS_IMAGE = 'msrp-media-tools';
      const { Start } = await import('./start.ts');
      const making = new Start((text) => say(`${new Date().toISOString().slice(11, 19)} ${text}`));
      stop = () => making.stop();
      return making.make();
    },
    stop: () => stop(),
    look: () => stateOf(machine),
    finish: () => writeBuildIntoRecord(new Date()),
    remove: () => removeSystem(machine),
  });
  return end(outcome, outcome === 'RUNNING' ? 0 : 1);
}

async function state(): Promise<number> {
  const { verdict, broken, warnings, notes } = await stateOf(machine);
  if (notes?.system) say(`${describe(notes)}\n`);
  for (const it of broken) say(`- ${it}`);
  for (const it of warnings) say(`- Note: ${it}`);
  return end(verdict, verdict === 'RUNNING' ? 0 : 1);
}

async function files(): Promise<number> {
  const system = readNotes()?.system;
  if (!system) return (say('- there is no running system'), 1);
  const lines = await listFiles(machine, system.storage);
  say(lines.length > 0 ? lines.join('\n') : 'No file was uploaded yet');
  return 0;
}

async function remove(): Promise<number> {
  const { isClean, left } = await removeSystem(machine);
  for (const it of left) say(`- ${it}`);
  say(
    [
      'What this command cannot see: a certificate imported into Firefox, entries of the',
      'authenticator app, passwords saved by a browser, and copies of photos.',
    ].join('\n'),
  );
  return end(isClean ? 'REMOVED' : 'NOT CLEAN', isClean ? 0 : 1);
}

const COMMANDS: Readonly<Record<string, () => Promise<number>>> = { start, state, files, remove };
const [name = '', ...more] = process.argv.slice(2);
const command = Object.hasOwn(COMMANDS, name) && more.length === 0 ? COMMANDS[name] : undefined;
if (!command) {
  say('Use: pnpm try:system start | state | files | remove');
  process.exit(2);
}
process.exit(
  await command().catch((error: unknown) => {
    say(`- ${messageOf(error)}`);
    return 1;
  }),
);
