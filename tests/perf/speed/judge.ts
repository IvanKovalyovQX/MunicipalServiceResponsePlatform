/* What is a pass. Every function gives the reasons why it is not one. */
import { SAMPLES, type Figures } from './measure.ts';

export const LIMIT_MS = 500;
export const MAP_LIMIT_MS = 3000;
export const COMPLAINTS = 100_000;
export const DISTRICTS = 10;
export const LOADS = 5;
export const MOST_CONNECTIONS = 200;

export interface Load {
  readonly drawn?: number;
  readonly moved?: number;
  readonly kB?: number;
  readonly error?: string;
}
export interface District {
  readonly name: string;
  readonly loads: readonly Load[];
}
export interface MapResult {
  readonly profile: string;
  /** Milliseconds of a file of known size, and the fastest that the set speed allows. */
  readonly probes: { readonly page: number; readonly worker: number; readonly fastest: number };
  readonly districts: readonly District[];
}

/** Written so that a figure is never shown on the other side of its limit. */
export const shown = (ms: number) => (Number.isFinite(ms) ? `${Number(ms.toFixed(1))} ms` : 'none');

/** `names`: what had to be measured. */
export function judgeReads(names: readonly string[], figures: readonly Figures[], where = '') {
  const made = new Map(figures.map((it) => [it.name, it]));
  const label = (name: string) => (where ? `${where}: ${name}` : name);
  if (names.length === 0) return [`${where || 'reads'}: nothing was measured`];
  return names.flatMap((name) => {
    const it = made.get(name);
    if (!it) return [`${label(name)}: no result`];
    const reasons: string[] = [];
    if (it.requests < SAMPLES) {
      reasons.push(`${label(name)}: ${it.requests} requests instead of ${SAMPLES}`);
    }
    if (it.errors > 0) {
      reasons.push(`${label(name)}: ${it.errors} of ${it.requests} failed (${it.firstError})`);
    }
    // Turned round, so that a missing figure is not a pass.
    if (!(it.p95 < LIMIT_MS)) {
      reasons.push(`${label(name)}: p95 ${shown(it.p95)}, limit under ${LIMIT_MS} ms`);
    }
    return reasons;
  });
}

export const judgeCount = (where: string, found: number) =>
  found >= COMPLAINTS ? [] : [`${where}: ${found} complaints instead of ${COMPLAINTS}`];

/** How much there is: in `complaint-service`, or as `analytics-service` knows it. */
export interface Amounts {
  readonly complaints: number;
  readonly closings: number;
  readonly overdue: number;
}
export type HistoryState = 'not read' | 'incomplete' | 'complete';

/** Statistics without all their facts would be read too fast. */
export function judgeFacts(wanted: Amounts, found: Amounts, history: HistoryState): string[] {
  const names = ['complaints', 'closings', 'overdue'] as const;
  return [
    ...(history === 'complete' ? [] : [`statistics: the history is ${history}`]),
    ...names
      .filter((name) => found[name] !== wanted[name])
      .map((name) => `statistics: ${found[name]} ${name} in the facts instead of ${wanted[name]}`),
  ];
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1] ?? NaN;
}
const movedOf = ({ loads }: District) => loads.map(({ moved }) => moved ?? NaN);
export const slowest = (district: District) => Math.max(...movedOf(district));

/** The weak connection is only written down, so no time of it is a reason. */
export function judgeMap({ profile, probes, districts }: MapResult, { loads = LOADS } = {}) {
  const reasons: string[] = [];
  for (const place of ['page', 'worker'] as const) {
    // Timers of the browser are rounded.
    if (!(probes[place] >= probes.fastest * 0.98)) {
      reasons.push(`district map (${profile}): the connection of the ${place} was not slowed`);
    }
  }
  if (districts.length !== DISTRICTS) {
    reasons.push(`district map: ${districts.length} districts instead of ${DISTRICTS}`);
  }
  if (profile === 'weak') return reasons;
  for (const district of districts) {
    const { name } = district;
    const failed = district.loads.find(({ error }) => error);
    if (failed) reasons.push(`${name}: the map ${failed.error}`);
    else if (district.loads.length < loads) {
      reasons.push(`${name}: ${district.loads.length} loads instead of ${loads}`);
    } else if (!(median(movedOf(district)) <= MAP_LIMIT_MS)) {
      const middle = shown(median(movedOf(district)));
      reasons.push(`${name}: the middle load took ${middle}, limit ${MAP_LIMIT_MS} ms`);
    }
  }
  return reasons;
}

const DATABASE_FULL = /too many clients|remaining connection slots/;
const SERVICE_REFUSED = /"53300"/;
/** Services never write the text of an error, only its code. The database writes the text. */
export function judgeLogs(database: string, services: Readonly<Record<string, string>>) {
  const reasons = DATABASE_FULL.test(database) ? ['mix: PostgreSQL refused a connection'] : [];
  for (const [name, text] of Object.entries(services)) {
    if (SERVICE_REFUSED.test(text)) reasons.push(`mix: ${name} was refused a connection`);
  }
  return reasons;
}
