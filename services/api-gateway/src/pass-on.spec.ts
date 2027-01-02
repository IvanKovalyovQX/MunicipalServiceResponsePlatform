import type { Request, Response } from 'express';
import { expect, test, vi } from 'vitest';
import { passOn } from './pass-on.ts';

/** Node.js 24 cannot write as many levels as it can read. Node.js 26 can. */
test('stage3-boundary-drafts AC-NFR-03 (gateway only) NFR-06 G-5: a body that cannot be written is the fault of its sender', async () => {
  const send = vi.fn();
  const from = (error: Error) => {
    const body = {
      toJSON: () => {
        throw error;
      },
    };
    const req = { method: 'PUT', originalUrl: '/x', path: '/x', body, header: () => undefined };
    const upstream = { send, get: send };
    return passOn(req as unknown as Request, {} as Response, upstream, {});
  };
  await expect(from(new RangeError('stack'))).rejects.toMatchObject({
    ...{ status: 400, code: 'VALIDATION_FAILED' },
  });
  const other = new Error('other');
  await expect(from(other)).rejects.toBe(other);
  expect(send).not.toHaveBeenCalled();
});
