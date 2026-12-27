import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv, type ParseArgsOptionsConfig } from 'node:util';
import { check } from './check.ts';
import type { Context, Host } from './context.ts';
import { create } from './create.ts';
import { Failure, refuse, Unfinished, type ExitCode } from './domain/failure.ts';
import { describeFailure } from './domain/messages.ts';
import { Settings, type Command } from './domain/settings.ts';
import { prune } from './prune.ts';

const USAGE = `Usage: pnpm backup:create
       pnpm backup:check [--set <name>]
       pnpm backup:prune
       pnpm backup:restore --set <name> [--lost-2fa-key]
       pnpm backup:verify --set <name>`;
const SET: ParseArgsOptionsConfig = { set: { type: 'string' } };
const LOST_KEY = 'lost-2fa-key';
const OPTIONS: Readonly<Record<Command, ParseArgsOptionsConfig>> = {
  ...{ create: {}, check: SET, prune: {}, verify: SET },
  restore: { ...SET, [LOST_KEY]: { type: 'boolean' } },
};
const NEEDS_SET: readonly Command[] = ['restore', 'verify'];

interface Arguments {
  readonly command: Command;
  readonly set?: string;
  readonly isTotpKeyLost: boolean;
}

function readArguments(args: readonly string[]): Arguments {
  const [first = '', ...rest] = args;
  if (!Object.hasOwn(OPTIONS, first)) throw refuse(USAGE);
  const command = first as Command;
  let values: { set?: string; [LOST_KEY]?: boolean };
  try {
    const options = OPTIONS[command];
    ({ values } = parseArgs({ args: rest, options, strict: true, allowPositionals: false }));
  } catch {
    throw refuse(USAGE);
  }
  const { set, [LOST_KEY]: isTotpKeyLost = false } = values;
  if (set === undefined && NEEDS_SET.includes(command)) throw refuse(USAGE);
  return { command, isTotpKeyLost, ...(set !== undefined && { set }) };
}

/** Loaded only when needed: it brings the migrations of all services with it. */
async function restoreOrVerify(context: Context, { command, set = '', isTotpKeyLost }: Arguments) {
  if (command === 'verify') return (await import('./verify.ts')).verify(context, set);
  return (await import('./restore.ts')).restore(context, { set, isTotpKeyLost });
}

/** What the operator reads, and nothing that an error of a library says. */
function failureOf(error: unknown, step: string, isInterrupted: boolean): Failure {
  if (error instanceof Unfinished) {
    const again = 'The restore is not finished. Run the same command again';
    if (isInterrupted) return new Failure(`Interrupted: ${step}. ${again}`);
    return new Failure(`${describeFailure(error.reason, step).message}\n${again}`);
  }
  if (isInterrupted) return new Failure(`Interrupted: ${step}. Nothing was finished`);
  return describeFailure(error, step);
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
    const given = readArguments(args);
    const { command, set } = given;
    const context: Context = {
      ...host,
      settings: new Settings(host.env, await readEnvFile(host.envFile)),
      step: (name) => {
        step = name;
      },
    };
    if (command === 'create') return await create(context);
    if (command === 'check') return await check(context, set);
    if (command === 'prune') return await prune(context);
    return await restoreOrVerify(context, given);
  } catch (error) {
    const failure = failureOf(error, step, host.signal.aborted);
    host.print(failure.message);
    return failure.exitCode;
  }
}

/** The first line of the input. An end without a line, or an interruption, gives what there is. */
async function readLine(input: Readable, signal: AbortSignal): Promise<string> {
  const lines = createInterface({ input, signal });
  try {
    const { value } = (await Promise.race([
      lines[Symbol.asyncIterator]().next(),
      once(signal, 'abort'),
    ])) as { value?: string };
    signal.throwIfAborted();
    return value ?? '';
  } finally {
    lines.close();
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
    readLine: () => readLine(process.stdin, interrupted.signal),
    ...{ print, signal: interrupted.signal },
    ...over,
  });
  process.exit(code);
}
