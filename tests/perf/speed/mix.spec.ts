import { expect, test } from 'vitest';
import { judgeReads } from './judge.ts';
import { mixed, type Send } from './measure.ts';
import { READS, WORKERS } from './reads.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('stage1-speed AC-NFR-02 every read gets 200 results, one slow read fails although the total passes', async () => {
  let [under, most] = [0, 0];
  const answer =
    (ms: number): Send =>
    async () => {
      most = Math.max(most, ++under);
      await wait(1);
      under--;
      return { ms };
    };
  const names = Array.from({ length: 24 }, (_, index) => `read ${index}`);
  const groups = [
    { workers: 29, reads: names.map((name) => ({ name, variants: [answer(5), answer(6)] })) },
    { workers: 1, reads: [{ name: 'slow', variants: [answer(700)] }] },
  ];
  const { figures, total } = await mixed(groups);
  expect(figures).toHaveLength(25);
  expect(Math.min(...figures.map(({ requests }) => requests))).toBeGreaterThanOrEqual(200);
  expect(most).toBe(30);
  // All requests together keep the limit, and the slow read still fails.
  expect(total.requests).toBe(figures.reduce((sum, { requests }) => sum + requests, 0));
  expect(total.p95).toBeLessThan(500);
  expect(judgeReads([...names, 'slow'], figures, 'mix')).toEqual([
    'mix: slow: p95 700 ms, limit under 500 ms',
  ]);
});

test('stage1-speed AC-NFR-02 a read that always fails counts as finished, so the mix ends', async () => {
  const send: Send = () => Promise.resolve({ ms: 1, error: 'no connection' });
  const {
    figures: [figures],
  } = await mixed([{ workers: 2, reads: [{ name: 'a', variants: [send] }] }]);
  expect(figures).toMatchObject({ requests: figures?.errors, firstError: 'no connection' });
});

test('stage1-speed AC-NFR-02 the 37 reads are in five groups with 30 workers', () => {
  expect(READS).toHaveLength(37);
  expect(Object.values(WORKERS).reduce((sum, it) => sum + it)).toBe(30);
  const sizes = Object.keys(WORKERS).map((it) => READS.filter(({ group }) => group === it).length);
  expect(sizes).toEqual([6, 10, 8, 6, 7]);
});
