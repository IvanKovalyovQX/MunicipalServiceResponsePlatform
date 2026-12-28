import { afterEach, describe, expect, test } from 'vitest';
import { judgeCount, judgeLogs, judgeReads } from './judge.ts';
import { alone, figuresOf, timed, type Check } from './measure.ts';
import { ENOUGH, healthy, json, standIn, type Answer } from './stand-in.ts';

const closers: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});
const some: Check = ({ items }) => Array.isArray(items) && items.length > 0;
const good = json({ items: [1], filesUnavailable: false });

async function measured(answer: Answer) {
  const server = await standIn(answer);
  closers.push(server.close);
  const send = () => timed(server.url, { headers: {}, noAnswerMs: 300 }, some);
  const figures = await alone(send, { warmUp: 0 });
  return judgeReads(['GET /x'], [{ name: 'GET /x', ...figures }]);
}

describe('stage1-speed: judging reads', () => {
  test('AC-03 healthy answers pass', async () => {
    expect(await measured(good)).toEqual([]);
  });

  const bad: [string, Answer, RegExp][] = [
    ['an answer 500', json({}, 500), /status 500/],
    ['an answer 401', json({}, 401), /status 401/],
    ['an answer 404', json({}, 404), /status 404/],
    ['an empty list', json({ items: [] }), /not the expected content/],
    ['no JSON', (_, response) => response.end('<html>'), /not the expected content/],
    ['missing files', json({ items: [1], filesUnavailable: true }), /filesUnavailable/],
    ['a lost connection', (request) => request.socket.destroy(), /no connection/],
    ['no answer', () => undefined, /no answer in 0.3 s/],
  ];
  test.each(bad)(
    'AC-03 %s fails and names the read',
    { timeout: 20_000 },
    async (_, answer, reason) => {
      const reasons = await measured(answer);
      expect(reasons[0]).toMatch(/^GET \/x: 200 of 200 failed/);
      expect(reasons[0]).toMatch(reason);
    },
  );

  test('AC-03 only the 150th of 200 answers being wrong fails', async () => {
    const reasons = await measured((request, response, count) =>
      (count === 150 ? json({}, 500) : good)(request, response, count),
    );
    expect(reasons).toEqual(['GET /x: 1 of 200 failed (status 500)']);
  });

  test('AC-03 a refused connection fails', async () => {
    const { url, close } = await standIn(good);
    await close();
    const figures = await alone(() => timed(url, { headers: {} }, some), { warmUp: 0 });
    expect(judgeReads(['GET /x'], [{ name: 'GET /x', ...figures }])[0]).toMatch(/200 of 200/);
  });

  test('AC-03 a read without a result, without requests or with too few fails', () => {
    expect(judgeReads(['a', 'b'], [healthy('a')])).toEqual(['b: no result']);
    expect(judgeReads(['a'], [{ name: 'a', ...figuresOf([]) }])).toEqual([
      'a: 0 requests instead of 200',
      'a: p95 none, limit under 500 ms',
    ]);
    expect(judgeReads(['a'], [healthy('a', { requests: 199 })])).toHaveLength(1);
    expect(judgeReads([], [])).toHaveLength(1);
  });

  test('AC-03 99,999 complaints fail in either set', () => {
    expect(judgeCount('main set', ENOUGH)).toEqual([]);
    for (const set of ['main set', 'waiting list']) {
      expect(judgeCount(set, 99_999)).toEqual([`${set}: 99999 complaints instead of 100000`]);
    }
  });

  const withSlow = (ms: number, slow: number) =>
    figuresOf(Array.from({ length: 200 }, (_, index) => ({ ms: index < slow ? ms : 10 })));
  test('AC-NFR-01 190th of 200: 499 passes, 500 fails, and nothing is rounded', () => {
    const judged = (ms: number, slow = 11) =>
      judgeReads(['a'], [{ name: 'a', ...withSlow(ms, slow) }]);
    expect(judged(499)).toEqual([]);
    expect(judged(499.6)).toEqual([]);
    expect(judged(500)).toEqual(['a: p95 500 ms, limit under 500 ms']);
    // Ten of 200 may be slow.
    expect(judged(9000, 10)).toEqual([]);
  });

  test('AC-NFR-02 a refused connection to the database fails', () => {
    const clean = { complaint: '{"error":"db"}' };
    expect(judgeLogs('LOG: ready', clean)).toEqual([]);
    for (const line of [
      'FATAL:  sorry, too many clients already',
      'FATAL:  remaining connection slots are reserved for roles with the SUPERUSER attribute',
    ]) {
      expect(judgeLogs(line, clean)).toEqual(['mix: PostgreSQL refused a connection']);
    }
    const refused = { complaint: '{"type":"error","code":"53300"}' };
    expect(judgeLogs('', refused)).toEqual(['mix: complaint was refused a connection']);
  });
});
