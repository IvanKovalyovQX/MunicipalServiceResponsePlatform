/* The run and its verdict, with stand-ins for the browser, the proxy and the programs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { childEnv, routes } from './programs.ts';
import { runWebKit, type Report, type Tools } from './run.ts';

type Status = 'expected' | 'unexpected' | 'flaky' | 'skipped' | 'none';
const spec = (title: string, isMain: boolean, status: Status = 'expected') => ({
  title,
  tags: isMain ? ['main'] : [],
  tests: [
    {
      projectName: 'webkit',
      status: status === 'none' ? 'skipped' : status,
      results: {
        expected: [{ status: 'passed' }],
        unexpected: [{ status: 'failed' }],
        flaky: [{ status: 'failed' }, { status: 'passed' }],
        skipped: [{ status: 'skipped' }],
        none: [],
      }[status],
    },
  ],
});
interface Journeys {
  readonly main?: number;
  readonly other?: number;
  readonly changed?: Readonly<Record<string, Status>>;
}
function reportOf({ main = 9, other = 8, changed = {} }: Journeys = {}): Report {
  const named = (kind: string, count: number) =>
    Array.from({ length: count }, (_, index) => `${kind} ${index + 1}`);
  const specs = [
    ...named('main', main).map((it) => spec(it, true, changed[it])),
    ...named('other', other).map((it) => spec(it, false, changed[it])),
  ];
  const setup = { ...spec('setup', false), tests: [{ projectName: 'setup' }] };
  const half = { specs: specs.slice(5) };
  return {
    errors: [],
    suites: [{ specs: [setup, ...specs.slice(0, 5)], suites: [half] }],
  } as never;
}

const fail = (message: string) => () => {
  throw new Error(message);
};
async function run(over: Partial<Tools> = {}, signals = new EventEmitter()) {
  const calls: string[] = [];
  const lines: string[] = [];
  const steps: Tools = {
    certificate: () => ({ cert: 'c', key: 'k', remove: () => calls.push('removed') }),
    browser: () => Promise.resolve('27.2'),
    proxy: () =>
      Promise.resolve({ ports: [], close: () => Promise.resolve(void calls.push('closed')) }),
    prepare: () => Promise.resolve(),
    journeys: () => Promise.resolve(reportOf()),
    ...over,
  };
  const noted =
    <T extends unknown[], R>(name: string, step: (...args: T) => R) =>
    (...args: T) => {
      calls.push(name);
      return step(...args);
    };
  const tools: Tools = {
    certificate: noted('certificate', steps.certificate),
    browser: noted('browser', steps.browser),
    proxy: noted('proxy', steps.proxy),
    prepare: noted('prepare', steps.prepare),
    journeys: noted('journeys', steps.journeys),
  };
  const code = await runWebKit(tools, (line) => lines.push(line), signals);
  assert.equal(signals.eventNames().length, 0);
  return { code, calls, output: lines.join('\n') };
}
const withJourneys = (journeys?: Journeys) =>
  run({ journeys: () => Promise.resolve(reportOf(journeys)) });

void test('stage1-browsers AC-02 AC-06: all journeys pass, then everything is removed', async () => {
  const { code, calls, output } = await run();
  assert.equal(code, 0);
  assert.match(output, /^WebKit 27\.2: PASSED, main journeys 9 of 9, other 8 of 8$/m);
  assert.deepEqual(calls, [
    ...['certificate', 'browser', 'proxy', 'prepare', 'journeys'],
    ...['closed', 'removed'],
  ]);
});

void test('stage1-browsers AC-03: a failure among the other eight is named and does not fail the run', async () => {
  const { code, output } = await withJourneys({ changed: { 'other 3': 'unexpected' } });
  assert.equal(code, 0);
  assert.match(output, /PASSED, main journeys 9 of 9, other 7 of 8\n {2}failed \(other\): other 3/);
});

for (const [name, journeys, reason] of [
  ['a main journey failed', { changed: { 'main 2': 'unexpected' } }, /failed \(main\): main 2/],
  ['a main journey needed a retry', { changed: { 'main 2': 'flaky' } }, /failed \(main\): main 2/],
  ['a main journey was skipped', { changed: { 'main 2': 'skipped' } }, /not run: main 2/],
  ['another journey was skipped', { changed: { 'other 1': 'skipped' } }, /not run: other 1/],
  ['a journey has no result', { changed: { 'other 1': 'none' } }, /not run: other 1/],
  ['a main journey is missing', { main: 8 }, /Found 8 main and 8 other/],
  ['there is one main journey more', { main: 10 }, /Found 10 main and 8 other/],
  ['another journey is missing', { other: 7 }, /Found 9 main and 7 other/],
  ['there is another journey more', { other: 9 }, /Found 9 main and 9 other/],
] as const)
  void test(`stage1-browsers AC-04: FAILED when ${name}`, async () => {
    const { code, output } = await withJourneys(journeys);
    assert.equal(code, 1);
    assert.match(output, /WebKit 27\.2: FAILED/);
    assert.match(output, reason);
    assert.doesNotMatch(output, /PASSED/);
  });

for (const [name, over, reason, last] of [
  ['openssl is missing', { certificate: fail('openssl was not found') }, /openssl/, 'certificate'],
  ['the browser does not start', { browser: fail('no WebKit') }, /no WebKit[^]*install/, 'browser'],
  ['a port is taken', { proxy: fail('port 5373 is taken') }, /5373/, 'proxy'],
  ['the stack is not prepared', { prepare: fail('infra:up') }, /infra:up/, 'prepare'],
  ['there is no report', { journeys: () => Promise.resolve(undefined) }, /No journey/, 'journeys'],
] as const)
  void test(`stage1-browsers AC-04 AC-06: NOT RUN when ${name}`, async () => {
    const { code, calls, output } = await run(over);
    assert.equal(code, 1);
    assert.match(output, /WebKit.*: NOT RUN/);
    assert.match(output, reason);
    assert.doesNotMatch(output, /PASSED/);
    const steps = calls.filter((it) => it !== 'closed' && it !== 'removed');
    assert.equal(steps.at(-1), last);
    assert.equal(calls.includes('removed'), last !== 'certificate');
    assert.equal(calls.includes('closed'), last === 'prepare' || last === 'journeys');
  });

void test('stage1-browsers AC-04: NOT RUN when a server of the stack did not start', async () => {
  const report: Report = { suites: [], errors: [{ message: 'Port 4000 is used\nmore' }] };
  const { code, output } = await run({ journeys: () => Promise.resolve(report) });
  assert.equal(code, 1);
  assert.match(output, /NOT RUN\n {2}No journey was run\.\n {2}Port 4000 is used$/);
});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  void test(`stage1-browsers AC-06: ${signal} gives no result, and everything is removed`, async () => {
    const signals = new EventEmitter();
    const { code, calls, output } = await run(
      {
        journeys: (_certificate, stop) => {
          signals.emit(signal);
          signals.emit(signal);
          assert.ok(stop.aborted);
          return Promise.resolve(reportOf());
        },
      },
      signals,
    );
    assert.equal(code, 130);
    assert.deepEqual(calls.slice(-2), ['closed', 'removed']);
    assert.match(output, /INTERRUPTED/);
    assert.doesNotMatch(output, /PASSED/);
  });

void test('stage1-browsers AC-06: programs trust the certificate of the run, and no check is switched off', () => {
  const env: NodeJS.ProcessEnv = childEnv(
    { PATH: '/bin' },
    { cert: '/tmp/c', key: '/tmp/k', remove() {} },
  );
  assert.deepEqual(env, {
    PATH: '/bin',
    MSRP_TEST_HTTPS: 'true',
    NODE_EXTRA_CA_CERTS: '/tmp/c',
  });
});

void test('stage1-browsers AC-02: each https address leads to the server that is meant', () => {
  assert.deepEqual(routes('http://localhost:9000'), [
    { port: 5373, target: 'http://localhost:5273' },
    { port: 5374, target: 'http://localhost:5274' },
    { port: 5375, target: 'http://localhost:5275' },
    { port: 5379, target: 'http://localhost:9000' },
  ]);
});

void test('stage1-browsers AC-04: an argument is refused and nothing runs', () => {
  const cli = fileURLToPath(new URL('cli.ts', import.meta.url));
  const { status, stderr, stdout } = spawnSync(process.execPath, [cli, 'firefox'], {
    encoding: 'utf8',
  });
  assert.equal(status, 2);
  assert.match(stderr, /takes no arguments/);
  assert.equal(stdout, '');
});
