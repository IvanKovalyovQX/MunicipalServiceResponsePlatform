import { parseArgs } from 'node:util';

export const PARTS = ['reads', 'mix', 'map'] as const;
export type Part = (typeof PARTS)[number];
export type StageName =
  'checks' | 'preparation' | 'restart' | 'waiting' | 'data' | 'reads' | 'mix' | 'map';

const ORDER: Readonly<Record<StageName, readonly Part[]>> = {
  checks: ['reads', 'mix', 'map'],
  preparation: ['reads', 'mix', 'map'],
  restart: ['reads', 'mix', 'map'],
  waiting: ['reads'],
  data: ['reads', 'mix'],
  reads: ['reads'],
  mix: ['mix'],
  map: ['map'],
};
/** Without a part: everything. */
export const stagesOf = (part?: Part) =>
  (Object.keys(ORDER) as StageName[]).filter((it) => !part || ORDER[it].includes(part));

export function partOf(args: readonly string[]): Part | undefined {
  // pnpm passes a `--` on.
  const { values } = parseArgs({
    args: args.filter((it) => it !== '--'),
    options: { only: { type: 'string' } },
  });
  if (values.only === undefined) return undefined;
  const part = PARTS.find((it) => it === values.only);
  if (!part) throw new Error(`--only has to be one of ${PARTS.join(', ')}`);
  return part;
}

export interface Verdict {
  readonly lines: readonly string[];
  readonly code: 0 | 1 | 2 | 130;
}
/** The last lines of the command and its exit code. */
export function verdictOf(
  part: Part | undefined,
  reasons: readonly string[],
  isInterrupted = false,
): Verdict {
  if (isInterrupted) return { lines: ['SPEED: INTERRUPTED'], code: 130 };
  if (reasons.length > 0) {
    return { lines: [...reasons.map((it) => `- ${it}`), 'SPEED: FAILED'], code: 1 };
  }
  if (part) return { lines: [`SPEED: PARTIAL (${part}), not a release result`], code: 2 };
  return { lines: ['SPEED: PASSED'], code: 0 };
}
