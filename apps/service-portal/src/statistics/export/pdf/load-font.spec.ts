import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { forgetFont, loadFont } from './load-font.ts';

const file = readFileSync(new URL('font/Roboto-Regular-cut.ttf', import.meta.url));
const good = () => Promise.resolve(new Response(new Uint8Array(file)));
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  forgetFont();
  request.mockReset();
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('stage2-report-pdf AC-08 AC-09 D-02 D-07: a good font is kept, and a failure is not', async () => {
  const page = '<!doctype html><title>MSRP</title><p>Statistics</p>';
  const wrong = [
    () => Promise.reject(new TypeError('Failed to fetch')),
    () => Promise.resolve(new Response(new Uint8Array(file), { status: 404 })),
    () => Promise.resolve(new Response(page, { headers: { 'content-type': 'text/html' } })),
  ];
  for (const answer of wrong) {
    forgetFont();
    request.mockReset();
    request.mockImplementationOnce(answer).mockImplementation(good);
    await expect(loadFont()).rejects.toThrow();
    expect(await loadFont()).toEqual(new Uint8Array(file));
    expect(request).toHaveBeenCalledTimes(2);
    await loadFont();
    expect(request).toHaveBeenCalledTimes(2);
  }
  forgetFont();
  await Promise.all([loadFont(), loadFont()]);
  expect(request).toHaveBeenCalledTimes(3);
});

test('stage2-report-pdf AC-09 D-07: after 30 seconds without the font it is a failure', async () => {
  vi.useFakeTimers();
  const endless = [
    () => new Promise<Response>(() => undefined),
    () => Promise.resolve(new Response(new ReadableStream())),
  ];
  for (const answer of endless) {
    request.mockImplementationOnce(answer);
    const settled = vi.fn();
    const failed = expect(loadFont().finally(settled)).rejects.toThrow('in time');
    await vi.advanceTimersByTimeAsync(29_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await failed;
    expect(request.mock.lastCall?.[1]?.signal?.aborted).toBe(true);
    request.mockImplementationOnce(good);
    await loadFont();
    expect(vi.getTimerCount()).toBe(0);
    forgetFont();
  }
});
