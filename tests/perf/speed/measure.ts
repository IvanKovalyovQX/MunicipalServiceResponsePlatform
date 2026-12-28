import { setTimeout as pause } from 'node:timers/promises';

export const SAMPLES = 200;
export const WARM_UP = 10;
export const PARALLEL = 10;
/** Longer than any limit of the services themselves. */
export const NO_ANSWER_MS = 10_000;

export interface Sample {
  readonly ms: number;
  readonly error?: string;
}
export type Send = () => Promise<Sample>;
export type Json = Record<string, unknown>;
/** Whether the answer holds what this read has to give. */
export type Check = (body: Json) => boolean;

export interface Measured {
  readonly requests: number;
  readonly errors: number;
  readonly firstError?: string;
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
}

export interface Figures extends Measured {
  readonly name: string;
}

const PARTS = ['filesUnavailable', 'namesUnavailable', 'unitsUnavailable'];
function problemOf(status: number, text: string, check: Check): string | undefined {
  if (status !== 200) return `status ${status}`;
  try {
    const body = JSON.parse(text) as Json;
    const missing = PARTS.find((name) => body[name] === true);
    if (missing) return missing;
    return check(body) ? undefined : 'not the expected content';
  } catch {
    return 'not the expected content';
  }
}

/** One request with its whole answer. A failed one is an error however fast it was. */
export async function timed(
  url: string,
  { headers, noAnswerMs = NO_ANSWER_MS }: { headers: Record<string, string>; noAnswerMs?: number },
  check: Check,
): Promise<Sample> {
  const started = performance.now();
  const since = () => performance.now() - started;
  try {
    const signal = AbortSignal.timeout(noAnswerMs);
    const response = await fetch(url, { headers, signal, redirect: 'manual' });
    const text = await response.text();
    const ms = since();
    const error = problemOf(response.status, text, check);
    return { ms, ...(error && { error }) };
  } catch (error) {
    const isLate = error instanceof Error && error.name === 'TimeoutError';
    return { ms: since(), error: isLate ? `no answer in ${noAnswerMs / 1000} s` : 'no connection' };
  }
}

/** The 95th percentile is the value number ceil(0.95 n) of the sorted times. Never rounded here. */
export function figuresOf(samples: readonly Sample[]): Measured {
  const times = samples.map(({ ms }) => ms).sort((a, b) => a - b);
  const at = (share: number) => times[Math.ceil(times.length * share) - 1] ?? NaN;
  const failed = samples.filter(({ error }) => error !== undefined);
  return {
    ...{ requests: samples.length, errors: failed.length },
    ...(failed[0]?.error && { firstError: failed[0].error }),
    ...{ p50: at(0.5), p95: at(0.95), max: at(1) },
  };
}

/** One read on its own, some at a time, after a few that are not counted. */
export async function alone(
  send: Send,
  { samples = SAMPLES, warmUp = WARM_UP, parallel = PARALLEL } = {},
): Promise<Measured> {
  for (let count = 0; count < warmUp; count++) await send();
  const made: Sample[] = [];
  let left = samples;
  const worker = async () => {
    while (left-- > 0) made.push(await send());
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  return figuresOf(made);
}

export interface MixGroup {
  readonly workers: number;
  readonly reads: readonly { readonly name: string; readonly variants: readonly Send[] }[];
}

/**
 * Every worker always has one request under way. The reads of a group take turns, and so do the
 * variants of a read. It goes on until every read has enough finished requests.
 */
export async function mixed(
  groups: readonly MixGroup[],
  { samples = SAMPLES, pauseMs = 0 } = {},
): Promise<{ readonly figures: Figures[]; readonly total: Measured }> {
  const made = new Map(
    groups.flatMap(({ reads }) => reads.map(({ name }) => [name, [] as Sample[]])),
  );
  const isEnough = () => [...made.values()].every(({ length }) => length >= samples);
  await Promise.all(
    groups.flatMap(({ workers, reads }) => {
      let turn = 0;
      return Array.from({ length: workers }, async () => {
        while (!isEnough()) {
          const index = turn++;
          const read = reads[index % reads.length];
          const round = Math.floor(index / reads.length);
          const send = read?.variants[round % read.variants.length];
          if (!read || !send) throw new Error('A group of the mix has nothing to read');
          const sample = await send();
          made.get(read.name)?.push(sample);
          // A server that refuses at once would otherwise keep this process busy.
          if (sample.error || pauseMs) await pause(pauseMs || 1);
        }
      });
    }),
  );
  return {
    figures: [...made].map(([name, samples]) => ({ name, ...figuresOf(samples) })),
    total: figuresOf([...made.values()].flat()),
  };
}
