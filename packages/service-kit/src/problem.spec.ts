import {
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
  type ArgumentsHost,
} from '@nestjs/common';
import { afterEach, expect, test, vi } from 'vitest';
import { ProblemError, ProblemFilter } from './problem.ts';

const SECRETS = ['leak-check@example.test', '$argon2id$v=19$secret-hash'];

function run(error: unknown) {
  const logged: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((line: string) => logged.push(line));
  const headers: Record<string, string> = {};
  const sent = { status: 0, body: '' };
  const res = {
    status: (value: number) => ((sent.status = value), res),
    type: () => res,
    setHeader: (name: string, value: string) => ((headers[name.toLowerCase()] = value), res),
    send: (value: string) => ((sent.body = value), res),
  };
  const host = {
    switchToHttp: () => ({ getRequest: () => ({ header: () => 'id-1' }), getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new ProblemFilter().catch(error, host);
  return {
    status: sent.status,
    body: JSON.parse(sent.body) as Record<string, unknown>,
    headers,
    log: logged.join('\n'),
  };
}
afterEach(() => vi.restoreAllMocks());

/** The shape of a Drizzle error: the message holds the SQL parameters, the cause is from `pg`. */
function databaseError(message: string): Error {
  const cause = Object.assign(new Error(`Key (email)=(${SECRETS[0]}) already exists.`), {
    code: '23505',
    detail: `Key (email)=(${SECRETS[0]}) already exists.`,
  });
  return Object.assign(new Error(message, { cause }), { params: SECRETS });
}

test.each([
  ['one line', `Failed query: insert into citizen params: ${SECRETS.join(',')}`],
  ['several lines', `Failed query: insert\nparams: ${SECRETS.join('\n')}`],
  ['a line that looks like a stack frame', `Failed\n    at ${SECRETS.join(' ')} (x.ts:1:1)`],
])('AC-NFR-09: a server error never logs request values: %s', (_name, message) => {
  const { log, body } = run(databaseError(message));
  for (const secret of SECRETS) {
    expect(log).not.toContain(secret);
    expect(JSON.stringify(body)).not.toContain(secret);
  }
});

test('AC-NFR-09: a changed message or a thrown string does not reach the log', () => {
  const changed = new Error('first');
  changed.message = 'second';
  changed.stack = `Error: ${SECRETS[0]}\n    at real (file.ts:1:2)`;
  expect(run(changed).log).not.toContain(SECRETS[0]);
  expect(run(SECRETS[0]).log).not.toContain(SECRETS[0]);
});

test('a server error log still shows the type, database code, place and correlation ID', () => {
  const { log, status, body } = run(databaseError('Failed query'));
  expect(status).toBe(500);
  expect(body.code).toBe('INTERNAL_ERROR');
  expect(log).toContain('23505');
  expect(log).toContain('problem.spec.ts');
  expect(log).toContain('id-1');
});

test.each([
  [new UnauthorizedException(), 401, 'UNAUTHENTICATED'],
  [new ForbiddenException(), 403, 'FORBIDDEN'],
  [new NotFoundException(), 404, 'NOT_FOUND'],
  [new HttpException('slow down', 429), 429, 'RATE_LIMITED'],
  [new HttpException('bad', 400), 400, 'VALIDATION_FAILED'],
  // The shape of an error from the Express body parser.
  [Object.assign(new Error('too large'), { status: 413, expose: true }), 413, 'VALIDATION_FAILED'],
  [new HttpException('down', 503), 503, 'SERVICE_UNAVAILABLE'],
])('keeps the meaning of %s', (error, status, code) => {
  expect(run(error)).toMatchObject({ status, body: { status, code } });
});

test('a rate limit tells the client when to retry', () => {
  const error = new ProblemError(429, 'RATE_LIMITED', 'Too many attempts', undefined, 90);
  expect(run(error).headers['retry-after']).toBe('90');
  expect(run(new ProblemError(400, 'VALIDATION_FAILED', 'x')).headers).toEqual({});
});
