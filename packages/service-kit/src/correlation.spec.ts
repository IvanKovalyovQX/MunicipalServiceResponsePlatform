import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { expect, test, vi } from 'vitest';
import { CORRELATION_HEADER, correlationMiddleware } from './correlation.ts';

function run(header?: string) {
  const lines: string[] = [];
  const headers: Record<string, string | undefined> = { [CORRELATION_HEADER]: header };
  const req = {
    headers,
    header: (name: string) => headers[name],
    method: 'GET',
    path: '/cities',
    originalUrl: '/cities?email=resident@example.com',
  } as unknown as Request;
  const res = Object.assign(new EventEmitter(), { statusCode: 200, setHeader: vi.fn() });
  const next = vi.fn();
  correlationMiddleware('test', (line) => lines.push(line))(req, res as unknown as Response, next);
  res.emit('finish');
  expect(next).toHaveBeenCalledOnce();
  return { id: headers[CORRELATION_HEADER], lines };
}

test('keeps a valid correlation ID', () => {
  const id = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
  expect(run(id).id).toBe(id);
});

test('replaces a missing or malformed correlation ID', () => {
  expect(run().id).toMatch(/^[0-9a-f-]{36}$/);
  expect(run('x\n{"forged":true}').id).toMatch(/^[0-9a-f-]{36}$/);
});

test('does not log query strings', () => {
  const { lines } = run();
  expect(lines).toHaveLength(1);
  expect(lines[0]).not.toContain('resident@example.com');
});
