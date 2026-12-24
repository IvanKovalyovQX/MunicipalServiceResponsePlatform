import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const CORRELATION_HEADER = 'x-correlation-id';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Accepts a caller's correlation ID or creates one, returns it in the response and writes one
 * JSON log line per request. Only the route pattern is logged: an address can hold anything that a
 * client puts there, for example an email address or a link token.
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

    const { method } = req;
    const startedAt = performance.now();
    res.on('finish', () => {
      const durationMs = Math.round(performance.now() - startedAt);
      write(
        JSON.stringify({
          service,
          correlationId,
          method,
          // Known only after routing. A request that matches no route has none.
          route: (req.route as { path?: string } | undefined)?.path ?? null,
          status: res.statusCode,
          durationMs,
        }),
      );
    });
    next();
  };
}
