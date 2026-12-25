import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { padJpeg, photo } from './files.ts';
import { Harness, resident } from './harness.ts';
import { docker, OwnScanner } from './own-scanner.ts';

let h: Harness;
beforeAll(async () => {
  h = await Harness.create();
});
afterAll(() => h.close());

describe('AC-33 DF-06 D-04: a file that was not read to its end never becomes READY', () => {
  test.each([
    ['stream limit', ['StreamMaxLength 1M', 'MaxFileSize 100M', 'MaxScanSize 100M']],
    ['file limit', ['StreamMaxLength 100M', 'MaxFileSize 1M', 'MaxScanSize 100M']],
  ])('%s', async (_name, limits) => {
    const scanner = await OwnScanner.start([...limits, 'AlertExceedsMax yes']);
    const errors: string[] = [];
    try {
      const service = await h.instance({
        settings: { scanner: { host: '127.0.0.1', port: scanner.port } },
      });
      const actor = resident();
      const small = await service.process(actor, 'PHOTO', await photo('jpg'));
      expect(small.status).toBe('READY');
      const spy = vi
        .spyOn(console, 'error')
        .mockImplementation((line: string) => void errors.push(line));
      const big = padJpeg(await photo('jpg'), 2_000_000);
      const item = await service.process(actor, 'PHOTO', big);
      spy.mockRestore();
      expect(item).toMatchObject({ status: 'FAILED', reason: 'PROCESSING_FAILED' });
      expect(errors.filter((line) => line.includes('SCAN_LIMIT_EXCEEDED'))).toHaveLength(1);
      expect(errors.join()).toContain(item.id);
    } finally {
      await scanner.remove();
    }
  });
});

test('AC-34: the scanner that is shipped reads more than the largest file', async () => {
  const id = await docker('ps', '-q', '--filter', 'label=com.docker.compose.service=clamav');
  const text = await docker('exec', id, 'clamconf');
  const valueOf = (name: string) =>
    new RegExp(`^${name} = "?([^"\\n]+)"?$`, 'm').exec(text)?.[1] ?? '';
  for (const name of ['StreamMaxLength', 'MaxFileSize', 'MaxScanSize']) {
    expect(Number(valueOf(name)), name).toBeGreaterThan(268_435_456);
  }
  expect(valueOf('AlertExceedsMax')).toBe('yes');
});
