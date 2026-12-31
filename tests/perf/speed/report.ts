/* What a person reads: the summary on the screen, and the record for `docs/app-core/SPEED.md`. */
import { execFile } from 'node:child_process';
import { cpus, loadavg, platform, release, totalmem } from 'node:os';
import { promisify } from 'node:util';
import { REPOSITORY } from './checks.ts';
import { median, MOST_CONNECTIONS, shown, slowest, type Amounts, type MapResult } from './judge.ts';
import type { Figures, Measured } from './measure.ts';
import type { Part, Verdict } from './plan.ts';

const run = promisify(execFile);
const ask = (file: string, ...args: string[]) =>
  run(file, args, { cwd: REPOSITORY }).then(
    ({ stdout }) => stdout.trim(),
    () => '',
  );

export interface Computer {
  readonly commit: string;
  readonly isChanged: boolean;
  readonly machine: string;
  readonly power: string;
}
export const loadNow = () => loadavg().map((it) => it.toFixed(1))[0] ?? '';
export async function computerNow(): Promise<Computer> {
  const power = platform() === 'darwin' ? await ask('pmset', '-g', 'batt') : '';
  const processors = cpus();
  return {
    commit: await ask('git', 'rev-parse', '--short', 'HEAD'),
    isChanged: (await ask('git', 'status', '--porcelain')) !== '',
    machine: `${processors[0]?.model}, ${processors.length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${platform()} ${release()}`,
    power: /'(.+?)'/.exec(power)?.[1] ?? 'unknown',
  };
}

export interface Report {
  readonly computer: Computer;
  readonly part?: Part | undefined;
  readonly startedAt: Date;
  readonly load: { readonly before: string; readonly after: string };
  readonly waiting?: { readonly complaints: number; readonly figures: readonly Figures[] };
  readonly mainSet?: number;
  /** What the statistics knew, and how long reading the history took. */
  readonly statistics?: Amounts & { readonly seconds: number };
  readonly reads?: readonly Figures[];
  readonly mix?: {
    readonly figures: readonly Figures[];
    readonly total: Measured;
    readonly connections: number;
  };
  readonly map?: MapResult;
  readonly weak?: MapResult;
  readonly seconds: Readonly<Record<string, number>>;
  readonly verdict: Verdict;
}

/** Nothing that opens a door or names a person, whatever an error message has brought along. */
export const clean = (text: string) =>
  text
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s"'|)]+/gi, '<address>')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
    .replace(/\/(Users|home|private|var|tmp)\/[^\s"'|)]+/g, '<path>')
    .replace(/\b(cookie|password|secret|token|authorization)(["']?\s*[:=]\s*)\S+/gi, '$1$2<hidden>')
    .replace(/\b[\w-]*session[\w-]*=[^\s;]+/gi, '<cookie>')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, (it) =>
      /^msrp-(bktest|test-clamav)-/.test(it) ||
      /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-/.test(it) ||
      /^[A-Z_]+$/.test(it)
        ? it
        : '<hidden>',
    );

const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const speed = ({ name, requests, p50, p95, max, errors }: Figures) => [
  ...[name.replaceAll('|', '\\|'), requests, shown(p50), shown(p95), shown(max), errors],
];
const HEAD = ['Read', 'Requests', 'p50', 'p95', 'Slowest', 'Errors'];
const seconds = (ms?: number) =>
  ms === undefined || !Number.isFinite(ms) ? 'over 30 s' : `${(ms / 1000).toFixed(2)} s`;

function districts({ map, weak }: Report) {
  const weakOf = new Map(weak?.districts.map(({ name, loads }) => [name, loads[0]?.moved]));
  return (map?.districts ?? []).map((district) => {
    const { name, loads } = district;
    const all = (key: 'drawn' | 'moved' | 'kB') => loads.map((it) => it[key] ?? NaN);
    return [
      ...[name, seconds(median(all('drawn'))), seconds(median(all('moved')))],
      ...[seconds(slowest(district)), median(all('kB')), seconds(weakOf.get(name))],
    ];
  });
}

/** In Markdown, so that the same text is the summary and the record. */
export function reportOf(report: Report): string {
  const {
    computer,
    startedAt,
    load,
    waiting,
    mainSet,
    statistics: facts,
    reads,
    mix,
    map,
    verdict,
  } = report;
  const date = startedAt.toISOString().slice(0, 16).replace('T', ' ');
  const changes = computer.isChanged ? 'with uncommitted changes' : 'no uncommitted changes';
  const parts = [
    table(
      ['What', 'Value'],
      [
        ['Date', `${date} UTC`],
        ['Commit', `${computer.commit}, ${changes}`],
        ['Measured', report.part ? `only ${report.part}: not a release result` : 'everything'],
        ['Computer', computer.machine],
        ['Power', computer.power],
        ['Load at the start and the end', `${load.before} and ${load.after}`],
        ['Complaints, all waiting', waiting?.complaints ?? 'not made'],
        ['Complaints, main set', mainSet ?? 'not made'],
        [
          'Facts of the statistics',
          facts
            ? `${facts.complaints} complaints, ${facts.closings} closings, ${facts.overdue} overdue`
            : 'not read',
        ],
        ['Reading the history, no limit', facts ? `${facts.seconds.toFixed(1)} s` : 'not read'],
      ],
    ),
  ];
  const alone = [...(waiting?.figures ?? []), ...(reads ?? [])];
  if (alone.length > 0) {
    parts.push('**Each read on its own**, 10 at a time', table(HEAD, alone.map(speed)));
  }
  if (mix) {
    const { figures, total, connections } = mix;
    const rows = [...figures, { name: 'All together (judges nothing)', ...total }];
    parts.push('**All reads mixed**, 30 at a time', table(HEAD, rows.map(speed)));
    const allowed = `${MOST_CONNECTIONS} are allowed and 110 possible`;
    parts.push(`Most connections to the database at one moment: ${connections}; ${allowed}.`);
  }
  if (map) {
    const head = ['District', 'Drawn', 'Usable', 'Slowest', 'kB', 'Weak connection'];
    parts.push('**District maps**, the middle one of five loads', table(head, districts(report)));
  }
  const times = Object.entries(report.seconds).map(([name, it]) => [name, `${it.toFixed(0)} s`]);
  parts.push('**Time of each stage**', table(['Stage', 'Time'], times));
  return clean(`${parts.join('\n\n')}\n\n${verdict.lines.join('\n')}`);
}
