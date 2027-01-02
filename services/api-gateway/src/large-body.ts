import type { IncomingMessage } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CORRELATION_HEADER } from '@msrp/service-kit';
import type { NextFunction, Request, Response } from 'express';
import { refuseForeign } from './csrf.guard.ts';
import type { SessionGate } from './session.ts';

/** As in geo-service, which has the same limit for it. */
const DRAFT_BYTES = 262_144;
const DRAFT =
  /^\/api\/v1\/admin\/cities\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/boundary-draft(\?|$)/i;
const isDraftSave = ({ method, url = '' }: IncomingMessage) => method === 'PUT' && DRAFT.test(url);
const isJson = ({ headers }: IncomingMessage) =>
  /^application\/json\s*(;|$)/i.test(headers['content-type'] ?? '');

/** What the session of a request was exchanged for before its body was read. */
const assertions = new WeakMap<Request, string>();
export const knownAssertion = (req: Request) => assertions.get(req);

/**
 * ADM-11: a draft of the boundaries of a city is larger than any other body. Only a signed-in
 * member of staff who uses the application gets it read, and every other address keeps its limit.
 */
export function acceptDrafts(
  app: NestExpressApplication,
  sessions: SessionGate,
  allowedOrigins: readonly string[],
): void {
  app.use(async (req: Request, _res: Response, next: NextFunction) => {
    if (isDraftSave(req)) {
      refuseForeign(req, allowedOrigins);
      const correlationId = req.header(CORRELATION_HEADER) ?? '';
      const cookie = req.header('cookie');
      assertions.set(
        req,
        await sessions.assertionFor('staff', cookie, 'geo-service', correlationId),
      );
    }
    next();
  });
  app.useBodyParser('json', { limit: DRAFT_BYTES, type: (req) => isDraftSave(req) && isJson(req) });
}
