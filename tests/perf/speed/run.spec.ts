/* The stages as the command runs them, with stand-ins for the system and the programs. */
import { EventEmitter } from 'node:events';
import { describe, expect, test, vi } from 'vitest';
import type { Reading } from './history.ts';
import { orchestrate } from './orchestrate.ts';
import { verdictOf, type Part } from './plan.ts';
import { WORKERS, type Group, type ReadyRead } from './reads.ts';
import { Run, type Tools } from './run.ts';
import { ENOUGH, healthy, healthyMap } from './stand-in.ts';

const PAGES = ['page 1', 'page 10'].map((it) => `GET /staff/moderation, ${it}`);
const AMOUNTS = { complaints: 100_004, closings: 40_000, overdue: 500 };
interface Fault {
  readonly check?: string;
  readonly mainSet?: number;
  readonly history?: Partial<Reading>;
  readonly waiting?: { readonly complaints: number; readonly figures: object[] };
  readonly slowRead?: number;
  readonly answers?: { readonly alone?: string; readonly mixed?: string };
  readonly connections?: number;
  readonly database?: string;
  readonly services?: string;
  readonly map?: ReturnType<typeof healthyMap>;
  readonly weak?: ReturnType<typeof healthyMap>;
}

function toolsWith(fault: Fault): Tools {
  let isMix = false;
  const none = () => Promise.resolve();
  const ready = (Object.keys(WORKERS) as Group[]).map((group): ReadyRead => {
    const send = async () => {
      // Like a real request, it lets timers run.
      await new Promise((resolve) => setImmediate(resolve));
      const error = isMix ? fault.answers?.mixed : fault.answers?.alone;
      const isBad = group === 'C';
      return { ms: (isBad && fault.slowRead) || 5, ...(isBad && error && { error }) };
    };
    const name = `GET /${group}`;
    return { name, group, isOnlyMixed: false, variants: [{ name, send }] };
  });
  const system = {
    ...{ name: 'speed-test', gateway: 'http://127.0.0.1:9', ports: new Set(), tilesPort: 7 },
    ...{ emptyComplaints: none, keepSignedIn: none, restart: none },
    build: (beside: () => Promise<void>) => beside(),
    file: (name: string) => `/run/${name}`,
    headers: () => ({ cookie: 'x' }),
    scenario: { source: { env: {} }, world: { parts: { postgres: { url: () => 'x' } } } },
    logs: () =>
      Promise.resolve({
        database: fault.database ?? 'ready',
        services: { complaint: fault.services ?? '{}' },
      }),
    remove: () => Promise.resolve([]),
  };
  const programs = {
    ...{ build: none, stop: none },
    measure: (file: string, _result: string, env: Record<string, string>) => {
      if (file !== 'map-open.mjs') {
        const good = { complaints: ENOUGH, figures: PAGES.map((name) => healthy(name)) };
        return Promise.resolve(fault.waiting ?? good);
      }
      const isWeak = env.PROFILE === 'weak';
      return Promise.resolve(
        isWeak ? (fault.weak ?? healthyMap({ profile: 'weak' })) : (fault.map ?? healthyMap()),
      );
    },
  };
  const pool = {
    query: () => Promise.resolve({ rows: [{ count: fault.connections ?? 60 }] }),
  };
  return {
    ...{ system, programs },
    checkAll: () => Promise.resolve(fault.check ? [fault.check] : []),
    makeMainSet: () => Promise.resolve({ facts: {}, count: fault.mainSet ?? ENOUGH }),
    readHistory: () =>
      Promise.resolve({
        ...{ wanted: AMOUNTS, found: AMOUNTS, history: 'complete', seconds: 27 },
        ...fault.history,
      }),
    objectOf: () => Promise.resolve({ id: 'x' }),
    readyReads: () => Promise.resolve(ready),
    withPool: (_url: string, work: (it: unknown) => Promise<unknown>) => {
      isMix = true;
      return work(pool);
    },
  } as unknown as Tools;
}

async function verdictWith(fault: Fault, part?: Part) {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const run = new Run(part, toolsWith(fault));
  const { reasons } = await orchestrate(run.stages(), run.remove, { signals: new EventEmitter() });
  return { ...verdictOf(part, reasons), found: run.found };
}

describe('stage1-speed: the command as a whole', () => {
  test('AC-01 a healthy system passes and has all figures', async () => {
    const { lines, code, found } = await verdictWith({});
    expect(lines).toEqual(['SPEED: PASSED']);
    expect(code).toBe(0);
    expect(Object.keys(found).sort()).toEqual(
      ['mainSet', 'map', 'mix', 'reads', 'statistics', 'waiting', 'weak'].sort(),
    );
    expect(found.mix?.connections).toBe(60);
  });

  const figures = PAGES.map((name) => healthy(name));
  const [, ...nine] = healthyMap().districts;
  const fast = { page: 5, worker: 990, fastest: 889 };
  const faults: [string, Fault, RegExp][] = [
    ['a failed check', { check: 'the image x is missing' }, /image x/],
    ['99,999 in the main set', { mainSet: 99_999 }, /main set: 99999/],
    ['99,999 waiting', { waiting: { complaints: 99_999, figures } }, /waiting list: 99999/],
    [
      'a page of the waiting list without a result',
      { waiting: { complaints: ENOUGH, figures: figures.slice(1) } },
      /page 1: no result/,
    ],
    ['a wrong answer', { answers: { alone: 'status 500' } }, /^- GET \/C: 200 of 200/],
    ['a wrong answer in the mix', { answers: { mixed: 'status 500' } }, /mix: GET \/C: .*failed/],
    ['a slow read', { slowRead: 500 }, /GET \/C: p95 500 ms/],
    ['connections that nobody counted', { connections: 0 }, /were not counted/],
    [
      'a full database',
      { database: 'FATAL: sorry, too many clients already' },
      /PostgreSQL refused/,
    ],
    ['a refused service', { services: '{"code":"53300"}' }, /complaint was refused/],
    ['nine districts', { map: healthyMap({ districts: nine }) }, /9 districts/],
    ['a fast connection', { map: healthyMap({ probes: fast }) }, /page was not slowed/],
    [
      'a fast weak connection',
      { weak: healthyMap({ profile: 'weak', probes: fast }) },
      /\(weak\).*not slowed/,
    ],
  ];
  test.each(faults)('AC-03 AC-05 AC-NFR-02 %s makes the command fail', async (_, fault, reason) => {
    const { lines, code } = await verdictWith(fault);
    expect(code).toBe(1);
    expect(lines.at(-1)).toBe('SPEED: FAILED');
    expect(lines[0]).toMatch(reason);
  });

  test.each<[string, Partial<Reading>, RegExp]>([
    [
      'a missing complaint',
      { found: { ...AMOUNTS, complaints: 100_003 } },
      /100003 complaints in the facts instead of 100004/,
    ],
    ['a missing closing', { found: { ...AMOUNTS, closings: 39_999 } }, /39999 closings/],
    ['a missing overdue one', { found: { ...AMOUNTS, overdue: 0 } }, /0 overdue/],
    ['a refused event', { history: 'incomplete' }, /history is incomplete/],
    ['a history not read in time', { history: 'not read' }, /history is not read/],
  ])('stage2-speed AC-02 NFR-04 %s ends the run unmeasured', async (_, history, reason) => {
    const { lines, code, found } = await verdictWith({ history });
    expect(code).toBe(1);
    expect(lines[0]).toMatch(reason);
    expect(lines).toHaveLength(2);
    expect(lines.at(-1)).toBe('SPEED: FAILED');
    expect(found).not.toHaveProperty('reads');
    expect(found).not.toHaveProperty('mix');
  });

  test('AC-07 one part measures only that part', async () => {
    const { found, code } = await verdictWith({}, 'mix');
    expect(Object.keys(found).sort()).toEqual(['mainSet', 'mix', 'statistics']);
    expect(code).toBe(2);
  });
});
