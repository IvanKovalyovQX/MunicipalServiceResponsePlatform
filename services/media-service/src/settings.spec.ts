import { afterEach, expect, test, vi } from 'vitest';
import { readBuckets, readTimes, readTokens } from './settings.ts';

afterEach(() => vi.unstubAllEnvs());
const TIMES = [
  ...['MEDIA_RETRY_SECONDS', 'MEDIA_LEASE_SECONDS', 'MEDIA_SWEEP_SECONDS'],
  ...['MEDIA_CLEANUP_SECONDS', 'MEDIA_PHOTO_TIMEOUT_SECONDS', 'MEDIA_VIDEO_TIMEOUT_SECONDS'],
];

test('AC-57 DF-10: expired files are looked for every hour by default', () => {
  for (const name of TIMES) vi.stubEnv(name, '');
  expect(readTimes()).toEqual({
    ...{ retrySeconds: 30, leaseSeconds: 60, sweepSeconds: 60, cleanupSeconds: 3600 },
    timeoutSeconds: { PHOTO: 60, VIDEO: 1200 },
  });
});

test.each(TIMES)('%s must be a whole number of seconds', (name) => {
  for (const value of ['0', '-1', '1.5', 'soon', '86401']) {
    vi.stubEnv(name, value);
    expect(() => readTimes()).toThrow(name);
  }
});

test('AC-48 DF-08: the gateway and complaint-service cannot share a token', () => {
  vi.stubEnv('MEDIA_GATEWAY_TOKEN', 'one');
  vi.stubEnv('MEDIA_COMPLAINT_TOKEN', 'one');
  expect(() => readTokens()).toThrow('must differ');
  vi.stubEnv('MEDIA_COMPLAINT_TOKEN', 'two');
  expect(readTokens()).toEqual({ gatewayToken: 'one', complaintToken: 'two' });
});

test('AC-24 D-01: uploads, results and the public map never share a bucket', () => {
  const set = (upload: string, result: string, tiles: string) => {
    vi.stubEnv('MEDIA_UPLOAD_BUCKET', upload);
    vi.stubEnv('MEDIA_BUCKET', result);
    vi.stubEnv('TILES_BUCKET', tiles);
  };
  for (const [a = '', b = '', c = ''] of ['aab', 'aba', 'baa'].map((it) => it.split(''))) {
    set(a, b, c);
    expect(() => readBuckets()).toThrow('must differ');
  }
  set('a', 'b', 'c');
  expect(readBuckets()).toEqual({ uploadBucket: 'a', resultBucket: 'b' });
});
