import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterEach, expect, test, vi } from 'vitest';
import { readGoogleConfig } from '../../src/start.ts';

const GOOGLE = {
  GOOGLE_CLIENT_ID: 'client',
  GOOGLE_CLIENT_SECRET: 'not-a-secret',
  GOOGLE_ISSUER: 'https://accounts.google.com',
  GOOGLE_CALLBACK_URL: 'https://msrp.example/api/v1/auth/google/callback',
};
const configure = (changes: Partial<typeof GOOGLE> = {}) => {
  for (const [name, value] of Object.entries({ ...GOOGLE, ...changes })) vi.stubEnv(name, value);
};
afterEach(() => void vi.unstubAllEnvs());

test('AUTH-06: production accepts only Google itself, over https', () => {
  configure();
  expect(readGoogleConfig(false)).toMatchObject({ allowHttp: false });
  configure({ GOOGLE_ISSUER: 'http://localhost:3099' });
  expect(() => readGoogleConfig(false)).toThrow('Only https://accounts.google.com');
  expect(readGoogleConfig(true)).toMatchObject({ issuer: 'http://localhost:3099' });
  configure({ GOOGLE_CALLBACK_URL: 'http://msrp.example/api/v1/auth/google/callback' });
  expect(() => readGoogleConfig(false)).toThrow('https callback');
});

test('AC-22 DF-30: without a client ID Google is off; half a configuration is an error', () => {
  configure({ GOOGLE_CLIENT_ID: '' });
  expect(readGoogleConfig(false)).toBeNull();
  configure({ GOOGLE_CLIENT_SECRET: '' });
  expect(() => readGoogleConfig(false)).toThrow('GOOGLE_CLIENT_SECRET');
});

test('AUTH-06: the production entry point does not start with the stand-in', async () => {
  const entry = new URL('../../src/main.ts', import.meta.url).pathname;
  const env = { ...process.env, ...GOOGLE, GOOGLE_ISSUER: 'http://localhost:3099' };
  await expect(
    promisify(execFile)(process.execPath, ['--import', 'tsx', entry], { env, timeout: 20_000 }),
  ).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining('Only https://accounts.google.com') as string,
  });
}, 30_000);
