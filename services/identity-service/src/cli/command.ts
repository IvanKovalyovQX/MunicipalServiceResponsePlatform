import { stdin, stdout } from 'node:process';
import { parseArgs } from 'node:util';
import { describeError, requireEnv } from '@msrp/service-kit';
import { CommandError } from '../application/platform-admin.ts';
import { openDatabase, type Database } from '../infrastructure/database.ts';

/** Accepts only the listed options, so a password given as an argument is refused. */
export function readOptions<Name extends string>(
  names: readonly Name[],
  usage: string,
): Record<Name, string> {
  const args = process.argv.slice(2).filter((argument) => argument !== '--');
  const options = Object.fromEntries(names.map((name) => [name, { type: 'string' as const }]));
  try {
    const { values } = parseArgs({ args, options });
    if (names.every((name) => typeof values[name] === 'string')) {
      return values as Record<Name, string>;
    }
  } catch {
    // The message of `parseArgs` can repeat an argument, and that could be a password.
  }
  throw new CommandError(`Usage: ${usage}`);
}

/** Reads one line without showing it. Input that is piped in is read as it is. */
export async function readPassword(prompt: string): Promise<string> {
  if (stdin.isTTY) {
    stdout.write(prompt);
    stdin.setRawMode(true);
  }
  let typed = '';
  try {
    stdin.setEncoding('utf8');
    for await (const chunk of stdin as AsyncIterable<string>) {
      for (const character of chunk) {
        if (character === '\r' || character === '\n') return typed;
        if (character === '\u0003') throw new CommandError('Cancelled.');
        if (character === '\u007f') typed = [...typed].slice(0, -1).join('');
        else typed += character;
      }
    }
    return typed;
  } finally {
    if (stdin.isTTY) {
      stdin.setRawMode(false);
      stdout.write('\n');
    }
  }
}

export async function runCommand(run: (db: Database) => Promise<string>): Promise<void> {
  const { db, pool } = openDatabase(requireEnv('IDENTITY_DATABASE_URL'));
  try {
    console.log(await run(db));
  } catch (error) {
    process.exitCode = 1;
    const isExpected = error instanceof CommandError;
    console.error(isExpected ? error.message : JSON.stringify(describeError(error)));
  } finally {
    await pool.end();
    stdin.destroy();
  }
}
