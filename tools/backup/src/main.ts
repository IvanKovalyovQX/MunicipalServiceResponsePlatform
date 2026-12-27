import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv, type ParseArgsOptionsConfig } from 'node:util';
import { check } from './check.ts';
import type { Context, Host } from './context.ts';
import { create } from './create.ts';
import { Failure, refuse, type ExitCode } from './domain/failure.ts';
import { describeFailure } from './domain/messages.ts';
import { Settings, type Command } from './domain/settings.ts';
import { prune } from './prune.ts';

const USAGE = `Usage: pnpm backup:create
       pnpm backup:check [--set <name>]
       pnpm backup:prune`;
const COMMANDS: readonly string[] = ['create', 'check', 'prune'] satisfies Command[];

function readArguments(args: readonly string[]): { command: Command; set?: string } {
  const [command = '', ...rest] = args;
  if (!COMMANDS.includes(command)) throw refuse(USAGE);
  try {
    const options: ParseArgsOptionsConfig = command === 'check' ? { set: { type: 'string' } } : {};
    const { values } = parseArgs({ args: rest, options, strict: true, allowPositionals: false });
    const { set } = values as { set?: string };
    return { command: command as Command, ...(set !== undefined && { set }) };
  } catch {
    throw refuse(USAGE);
  }
}

async function readEnvFile(path: string) {
  try {
    return parseEnv(await readFile(path, 'utf8'));
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') return {};
    throw refuse('The .env file cannot be read');
  }
}

/** Runs one command. Whatever goes wrong, only safe text is printed. */
export async function run(args: readonly string[], host: Host): Promise<ExitCode> {
  let step = 'starting';
  try {
    const { command, set } = readArguments(args);
    const context: Context = {
      ...host,
      settings: new Settings(host.env, await readEnvFile(host.envFile)),
      step: (name) => {
        step = name;
      },
    };
    if (command === 'create') return await create(context);
    if (command === 'check') return await check(context, set);
    return await prune(context);
  } catch (error) {
    const failure = host.signal.aborted
      ? new Failure(`Interrupted: ${step}. Nothing was finished`)
      : describeFailure(error, step);
    host.print(failure.message);
    return failure.exitCode;
  }
}

/** The process around a command. Tests give it another clock, home and env file. */
export async function main(over: Partial<Host> = {}): Promise<void> {
  const interrupted = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(name, () => interrupted.abort());
  }
  const print = (line: string) => void process.stdout.write(`${line}\n`);
  // Nobody reads any more. The work still goes on to its end.
  process.stdout.on('error', () => undefined);
  const crash = () => {
    print('Failed: an unexpected error');
    process.exit(1);
  };
  process.on('uncaughtException', crash).on('unhandledRejection', crash);
  const code = await run(process.argv.slice(2), {
    env: process.env,
    envFile: fileURLToPath(new URL('../../../.env', import.meta.url)),
    home: homedir(),
    repository: fileURLToPath(new URL('../../..', import.meta.url)),
    clock: { now: () => new Date() },
    ...{ print, signal: interrupted.signal },
    ...over,
  });
  process.exit(code);
}
