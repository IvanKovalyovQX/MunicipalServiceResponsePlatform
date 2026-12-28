import { describe, expect, test } from 'vitest';
import { judgeMap, type Load } from './judge.ts';
import { orchestrate, type Stage } from './orchestrate.ts';
import { verdictOf } from './plan.ts';
import { healthyMap } from './stand-in.ts';

const stage = (name: string, run: Stage['run'], isNeeded = false): Stage => ({
  name,
  isNeeded,
  run,
});
const none = () => Promise.resolve([]);

describe('stage1-speed: the run', () => {
  test('AC-01 one line for each reason, exit 1, and the other figures are still taken', async () => {
    const done: string[] = [];
    const step = (name: string, ...reasons: string[]) =>
      stage(name, () => (done.push(name), Promise.resolve(reasons)));
    const { reasons } = await orchestrate([step('a', 'one'), step('b', 'two'), step('c')], none);
    expect(done).toEqual(['a', 'b', 'c']);
    expect(verdictOf(undefined, reasons)).toEqual({
      ...{ lines: ['- one', '- two', 'SPEED: FAILED'], code: 1 },
    });
    expect(verdictOf(undefined, [])).toEqual({ lines: ['SPEED: PASSED'], code: 0 });
  });

  test('AC-03 a measuring stage that breaks is a reason, and the next one still runs', async () => {
    const broken = stage('a', () => Promise.reject(new Error('wrote no figures')));
    let isDone = false;
    const { reasons } = await orchestrate(
      [broken, stage('b', () => ((isDone = true), none()))],
      none,
    );
    expect(reasons).toEqual(['a: wrote no figures']);
    expect(isDone).toBe(true);
  });
});

describe('stage1-speed: judging the maps', () => {
  const withLoads = (loads: Load[], count = 10) => {
    const { districts } = healthyMap();
    return healthyMap({
      districts: [{ name: 'Podil', loads }, ...districts.slice(1, count)],
    });
  };
  const loads = (...times: number[]) => times.map((moved) => ({ drawn: 900, moved, kB: 1 }));

  test('AC-05 a healthy map passes, and 0 or 9 districts or four loads fail', () => {
    expect(judgeMap(healthyMap())).toEqual([]);
    for (const count of [0, 9]) {
      const districts = healthyMap().districts.slice(0, count);
      expect(judgeMap(healthyMap({ districts }))).toEqual([
        `district map: ${count} districts instead of 10`,
      ]);
    }
    expect(judgeMap(withLoads(loads(1, 1, 1, 1)))).toEqual(['Podil: 4 loads instead of 5']);
  });

  test('AC-05 a load that is not drawn or does not move fails, however fast the others are', () => {
    for (const error of ['was never drawn', 'did not move on the tap']) {
      expect(judgeMap(withLoads([...loads(1, 1, 1, 1), { error }]))).toEqual([
        `Podil: the map ${error}`,
      ]);
    }
  });

  test('AC-05 a connection that is not slowed fails, also for the weak one', () => {
    for (const profile of ['4g', 'weak']) {
      const page = judgeMap(
        healthyMap({ profile, probes: { page: 5, worker: 990, fastest: 889 } }),
      );
      expect(page).toEqual([
        `district map (${profile}): the connection of the page was not slowed`,
      ]);
      const worker = healthyMap({ profile, probes: { page: 990, worker: 5, fastest: 889 } });
      expect(judgeMap(worker)[0]).toMatch('worker was not slowed');
    }
  });

  test('AC-NFR-03 median 3000 passes, 3001 fails, the weak connection never fails', () => {
    expect(judgeMap(withLoads(loads(1, 9000, 3000, 9000, 1)))).toEqual([]);
    expect(judgeMap(withLoads(loads(1, 9000, 3001, 9000, 1)))).toEqual([
      'Podil: the middle load took 3001 ms, limit 3000 ms',
    ]);
    const slow = { ...withLoads([{ error: 'was never drawn' }]), profile: 'weak' };
    expect(judgeMap(slow, { loads: 1 })).toEqual([]);
  });
});
