import type { EventEmitter } from 'node:events';
import type { JSONReport } from '@playwright/test/reporter';
import type { Certificate } from './certificate.ts';
import type { Proxy } from './proxy.ts';
import { notRun, verdictOf, type Verdict } from './verdict.ts';

export type Report = Pick<JSONReport, 'suites' | 'errors'>;
/** Everything outside this program, so that the tests can stand in for it. */
export interface Tools {
  readonly certificate: () => Certificate;
  /** Starts the browser once and gives its version. */
  readonly browser: () => Promise<string>;
  readonly proxy: (certificate: Certificate) => Promise<Proxy>;
  /** Empties the test stack. */
  readonly prepare: (stop: AbortSignal) => Promise<void>;
  /** Runs the journeys and gives the report, if there is one. */
  readonly journeys: (certificate: Certificate, stop: AbortSignal) => Promise<Report | undefined>;
}
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const HELP = ['Is WebKit installed? pnpm --filter e2e-tests exec playwright install webkit'];
const firstLines = (error: unknown) =>
  (error instanceof Error ? error.message : String(error))
    .split('\n')
    .filter((line) => line.trim())
    .slice(0, 5);

/**
 * One run of the journeys in WebKit. Whatever happens, the proxy is stopped and the certificate
 * removed, and a browser that did not run is never reported as passed.
 */
export async function runWebKit(
  tools: Tools,
  say: (line: string) => void = console.log,
  signals: EventEmitter = process,
): Promise<number> {
  const stopping = new AbortController();
  const stop = () => stopping.abort();
  // pnpm can pass a signal on twice. The second one must not cut the removal short.
  for (const name of SIGNALS) signals.on(name, stop);
  let name = 'WebKit';
  let certificate: Certificate | undefined;
  let proxy: Proxy | undefined;
  let verdict: Verdict;
  try {
    let step = 'certificate';
    try {
      certificate = tools.certificate();
      step = 'start of the browser';
      name = `WebKit ${await tools.browser()}`;
      step = 'proxy';
      proxy = await tools.proxy(certificate);
      step = 'test stack';
      if (!stopping.signal.aborted) await tools.prepare(stopping.signal);
      step = 'journeys';
      const report = stopping.signal.aborted
        ? undefined
        : await tools.journeys(certificate, stopping.signal);
      verdict = verdictOf(name, 'webkit', report);
    } catch (error) {
      const help = step === 'start of the browser' ? HELP : [];
      verdict = notRun(name, `${step}: failed`, ...firstLines(error), ...help);
    }
  } finally {
    await proxy?.close();
    certificate?.remove();
    for (const name of SIGNALS) signals.off(name, stop);
  }
  if (stopping.signal.aborted) {
    say(`\n${name}: INTERRUPTED, no result`);
    return 130;
  }
  say('');
  for (const line of verdict.lines) say(line);
  return verdict.result === 'PASSED' ? 0 : 1;
}
