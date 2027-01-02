import type { IncomingMessage } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { staffWith, type AccessOptions } from './access.ts';

/** All districts of a city as large as Kyiv with room to spare. The gateway has the same limit. */
const DRAFT_BYTES = 262_144;
/** As the router reads an address: in any case, and with a slash at the end. */
const DRAFT = /^\/api\/v1\/admin\/cities\/[^/?]+\/boundary-draft\/?(\?|$)/i;
const isDraftSave = ({ method, url = '' }: IncomingMessage) => method === 'PUT' && DRAFT.test(url);
const isJson = ({ headers }: IncomingMessage) =>
  /^application\/json\s*(;|$)/i.test(headers['content-type'] ?? '');

/**
 * Saved drafts of boundaries are larger than any other body here. Such a body is read only for
 * those who may save one. Every other body keeps the usual limit.
 */
export function acceptBodies(app: NestExpressApplication, access: AccessOptions): void {
  app.use(
    (
      req: IncomingMessage & { header(name: string): string | undefined },
      _res: unknown,
      next: () => void,
    ) => {
      if (isDraftSave(req)) staffWith(access, ['PLATFORM_ADMIN'], req);
      next();
    },
  );
  app.useBodyParser('json', { limit: DRAFT_BYTES, type: (req) => isDraftSave(req) && isJson(req) });
  // The parser that the framework would add by itself if there were none yet.
  app.useBodyParser('json');
}
