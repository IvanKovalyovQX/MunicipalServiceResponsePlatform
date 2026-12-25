import { expect, test, vi } from 'vitest';
import { ApiError } from './api.ts';
import { submitPatiently } from './submit-patiently.ts';

const running = () => new ApiError(409, 'CONFLICT', { retryAfter: 1 });
function clock() {
  let time = 0;
  const wait = vi.fn((ms: number) => {
    time += ms;
    return Promise.resolve();
  });
  return { wait, now: () => time };
}

test('stage1-complaints AC-64 CMP-09: waits for an earlier request with the same key', async () => {
  const { wait, now } = clock();
  const send = vi.fn(() => Promise.resolve('saved'));
  send.mockRejectedValueOnce(running()).mockRejectedValueOnce(running());
  expect(await submitPatiently(send, undefined, wait, now)).toBe('saved');
  expect(wait.mock.calls).toEqual([[1000], [1000]]);
});

test('AC-64: gives up after ten seconds', async () => {
  const { wait, now } = clock();
  const send = vi.fn(() => Promise.reject(running()));
  await expect(submitPatiently(send, undefined, wait, now)).rejects.toMatchObject({ status: 409 });
  expect(now()).toBe(10_000);
});

test.each([
  ['a key used for other content', new ApiError(409, 'CONFLICT')],
  ['the daily limit', new ApiError(429, 'DAILY_LIMIT_REACHED', { retryAfter: 1 })],
  ['no connection', new TypeError('Failed to fetch')],
])('AC-64 AC-65: does not repeat after %s', async (_name, error) => {
  const { wait, now } = clock();
  const send = vi.fn(() => Promise.reject(error));
  await expect(submitPatiently(send, undefined, wait, now)).rejects.toBe(error);
  expect(send).toHaveBeenCalledOnce();
});

test('AC-66 CMP-04: does not repeat for a complaint that was discarded meanwhile', async () => {
  const { wait, now } = clock();
  const send = vi.fn(() => Promise.reject(running()));
  await expect(submitPatiently(send, () => now() === 0, wait, now)).rejects.toMatchObject({
    status: 409,
  });
  expect(send).toHaveBeenCalledOnce();
});
