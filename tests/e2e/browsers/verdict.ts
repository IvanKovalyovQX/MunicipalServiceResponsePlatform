import type { JSONReport, JSONReportSuite } from '@playwright/test/reporter';

/** The journeys of the slice stage1-browsers. Another number means that one was lost or added. */
export const MAIN = 9;
export const OTHER = 8;
/** `@main` on a journey: it has to pass, or the browser has not passed. */
const TAG = 'main';

export interface Verdict {
  readonly result: 'PASSED' | 'FAILED' | 'NOT RUN';
  readonly lines: readonly string[];
}
interface Journey {
  readonly title: string;
  readonly isMain: boolean;
  /** Passed the first time. A retry, a skip or a missing result is not a pass. */
  readonly isPassed: boolean;
  readonly hasRun: boolean;
}

export const notRun = (name: string, ...reasons: string[]): Verdict => ({
  result: 'NOT RUN',
  lines: [`${name}: NOT RUN`, ...reasons.map((reason) => `  ${reason}`)],
});

function journeysOf(suites: readonly JSONReportSuite[], project: string): Journey[] {
  return suites.flatMap(({ specs, suites: inner = [] }) => [
    ...specs.flatMap(({ title, tags, tests }) =>
      tests
        .filter(({ projectName }) => projectName === project)
        .map(({ status, results }) => {
          const done = results.filter(({ status: it }) => it !== 'skipped' && it !== 'interrupted');
          const isPassed = status === 'expected' && results.length === 1;
          const isMain = tags.some((tag) => tag.replace('@', '') === TAG);
          return {
            title,
            isMain,
            isPassed: isPassed && done.length === 1,
            hasRun: done.length > 0,
          };
        }),
    ),
    ...journeysOf(inner, project),
  ]);
}

/** What the run has proved, from the report of Playwright and its exit code. */
export function verdictOf(
  name: string,
  project: string,
  report: Pick<JSONReport, 'suites' | 'errors'> | undefined,
): Verdict {
  const journeys = journeysOf(report?.suites ?? [], project);
  const errors = (report?.errors ?? []).map(({ message = '' }) => message.split('\n')[0] ?? '');
  if (!journeys.some(({ hasRun }) => hasRun)) {
    return notRun(name, 'No journey was run.', ...errors);
  }
  const [main, other] = [true, false].map((it) => journeys.filter(({ isMain }) => isMain === it));
  const passed = (list: readonly Journey[] = []) => list.filter(({ isPassed }) => isPassed).length;
  const reasons: string[] = [...errors];
  if (main?.length !== MAIN || other?.length !== OTHER) {
    reasons.push(`Found ${main?.length} main and ${other?.length} other journeys.`);
  }
  const missing = journeys.filter(({ hasRun }) => !hasRun);
  for (const { title } of missing) reasons.push(`not run: ${title}`);
  const failed = journeys.filter(({ hasRun, isPassed }) => hasRun && !isPassed);
  const isPassed = reasons.length === 0 && passed(main) === MAIN;
  const result = isPassed ? 'PASSED' : 'FAILED';
  return {
    result,
    lines: [
      `${name}: ${result}, main journeys ${passed(main)} of ${MAIN}, other ${passed(other)} of ${OTHER}`,
      ...failed.map(({ title, isMain }) => `  failed (${isMain ? 'main' : 'other'}): ${title}`),
      ...reasons.map((reason) => `  ${reason}`),
    ],
  };
}
