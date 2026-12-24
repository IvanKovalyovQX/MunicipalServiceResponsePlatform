import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const CORRELATION_HEADER = 'x-correlation-id';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Accepts a caller's correlation ID or creates one, returns it in the response and writes one
 * JSON log line per request. Only the path is logged: query strings can hold personal data.
 */
export function correlationMiddleware(
  service: string,
  write: (line: string) => void = console.log,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const received = req.header(CORRELATION_HEADER);
    const correlationId = received && UUID.test(received) ? received : randomUUID();
    req.headers[CORRELATION_HEADER] = correlationId;
    res.setHeader(CORRELATION_HEADER, correlationId);

    const { method, path } = req;
    const startedAt = performance.now();
    res.on('finish', () => {
      const durationMs = Math.round(performance.now() - startedAt);
      write(
        JSON.stringify({
          service,
          correlationId,
          method,
          path,
          status: res.statusCode,
          durationMs,
        }),
      );
    });
    next();
  };
}
