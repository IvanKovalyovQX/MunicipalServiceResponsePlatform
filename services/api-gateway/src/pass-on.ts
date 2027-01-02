import { CORRELATION_HEADER, ProblemError } from '@msrp/service-kit';
import type { Request, Response } from 'express';
import type { Upstream } from './upstream.ts';

/** Reading has no limit of depth, but writing has. */
function written(body: unknown): string {
  try {
    return JSON.stringify(body);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', 'Too many levels');
  }
}

/** Sends a request on with headers chosen by the gateway, and its answer back uncached. */
export async function passOn(
  req: Request,
  res: Response,
  upstream: Upstream,
  headers: Record<string, string>,
): Promise<void> {
  // An empty body with a JSON content type is parsed as `{}`, but a GET cannot carry one.
  const body = req.method === 'GET' ? undefined : (req.body as unknown);
  const queryStart = req.originalUrl.indexOf('?');
  const response = await upstream.send({
    method: req.method,
    path: req.path,
    query: queryStart === -1 ? '' : req.originalUrl.slice(queryStart),
    correlationId: req.header(CORRELATION_HEADER) ?? '',
    headers: { ...headers, ...(body !== undefined && { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: written(body) }),
  });

  res.status(response.status).setHeader('Cache-Control', 'no-store');
  for (const [name, value] of Object.entries(response.headers ?? {})) {
    if (name !== 'cache-control') res.setHeader(name, value);
  }
  if (response.setCookie) res.setHeader('Set-Cookie', [...response.setCookie]);
  if (response.body === '') res.end();
  else res.type(response.contentType).send(response.body);
}
