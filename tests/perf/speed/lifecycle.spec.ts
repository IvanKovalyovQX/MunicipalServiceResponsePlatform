import { EventEmitter } from 'node:events';
import { createServer, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { describe, expect, test, vi } from 'vitest';
import { withClient } from './data.ts';
import { orchestrate, type Stage } from './orchestrate.ts';
import { verdictOf } from './plan.ts';

const stage = (name: string, run: Stage['run'], isNeeded = false): Stage => ({
  name,
  isNeeded,
  run,
});
const none = () => Promise.resolve([]);

describe('stage1-speed: removal', () => {
  const endings: [string, Stage['run'], string[]][] = [
    ['a good run', none, []],
    ['a failed preparation', () => Promise.reject(new Error('no')), ['a: no']],
    ['a check that says no', () => Promise.resolve(['missing']), ['missing']],
  ];
  test.each(endings)('AC-06 removal runs after %s', async (_, run, expected) => {
    const done: string[] = [];
    const next = stage('b', () => (done.push('b'), none()));
    const remove = () => (done.push('removal'), none());
    const { reasons } = await orchestrate([stage('a', run, true), next], remove);
    expect(reasons).toEqual(expected);
    expect(done).toEqual(expected.length > 0 ? ['removal'] : ['b', 'removal']);
  });

  test.each(['SIGINT', 'SIGTERM', 'SIGHUP'])(
    'AC-06 %s, given again and again, ends the run after one whole removal',
    async (signal) => {
      const signals = new EventEmitter();
      const done: string[] = [];
      const endless = stage('a', () => {
        setTimeout(() => signals.emit(signal), 5);
        return new Promise(() => undefined);
      });
      const remove = async () => {
        done.push('begun');
        signals.emit('SIGINT');
        signals.emit('SIGTERM');
        await new Promise((resolve) => setTimeout(resolve, 20));
        done.push('ended');
        return [];
      };
      const next = stage('b', () => (done.push('b'), none()));
      const { isInterrupted, reasons } = await orchestrate([endless, next], remove, { signals });
      expect(done).toEqual(['begun', 'ended']);
      expect(isInterrupted).toBe(true);
      expect(verdictOf('map', reasons, isInterrupted)).toEqual({
        ...{ lines: ['SPEED: INTERRUPTED'], code: 130 },
      });
      expect(signals.listenerCount('SIGINT')).toBe(0);
    },
  );

  test('AC-06 something that is left behind is a reason', async () => {
    const { reasons } = await orchestrate([], () => Promise.resolve(['a volume is left']));
    expect(verdictOf(undefined, reasons).code).toBe(1);
  });

  test('AC-06 an error that nobody waits for is a reason, and the removal still runs', async () => {
    const signals = new EventEmitter();
    const remove = vi.fn(none);
    const run = () => {
      signals.emit('unhandledRejection', new Error('lost'));
      return none();
    };
    const { reasons } = await orchestrate([stage('a', run)], remove, { signals });
    expect(reasons).toEqual(['unexpected error: lost']);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(signals.listenerCount('uncaughtException')).toBe(0);
  });

  test('AC-06 a database that the removal ends does not end the program', async () => {
    // Enough of PostgreSQL to sign in. It never answers a statement.
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      sockets.push(socket);
      const ready = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49]);
      socket.once('data', () => socket.write(ready));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `postgres://x:x@127.0.0.1:${(server.address() as AddressInfo).port}/x`;
    const signals = new EventEmitter();
    const failed = vi.fn();
    const filling = stage('data', async () => {
      await withClient(url, async (client) => {
        setTimeout(() => signals.emit('SIGINT'), 20);
        // Between two statements: only the client itself can take the error.
        await new Promise((resolve) => client.once('end', resolve));
        await client.query('SELECT 1');
      }).catch(failed);
      return [];
    });
    const remove = async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      return [];
    };
    const { isInterrupted } = await orchestrate([filling], remove, { signals });
    server.close();
    expect(isInterrupted).toBe(true);
    expect(failed).toHaveBeenCalledTimes(1);
  });
});
