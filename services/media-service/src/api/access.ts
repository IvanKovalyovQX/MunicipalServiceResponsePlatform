import type { KeyObject } from 'node:crypto';
import {
  ASSERTION_HEADER,
  isServiceToken,
  ProblemError,
  SERVICE_TOKEN_HEADER,
  verifyAssertion,
  type Actor,
  type Clock,
} from '@msrp/service-kit';
import {
  createParamDecorator,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { unauthenticated } from '../application/problems.ts';
import type { Owner } from '../domain/media.ts';

/** `open` is for health checks, `complaint` for internal calls of complaint-service. */
export type AccessKind = 'open' | 'resident' | 'staff' | 'complaint';

const ACCESS = Symbol('ACCESS');
export const Access = (kind: AccessKind) => SetMetadata(ACCESS, kind);

/** Who uploads, and the city that the account itself decides (null for a resident). */
export interface Uploader {
  readonly owner: Owner;
  readonly cityId: string | null;
}

interface MediaRequest {
  header(name: string): string | undefined;
  uploader?: Uploader;
}

const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');

/** DF-01: residents with a confirmed email and executors. Nobody else uploads. */
function toUploader(actor: Actor): Uploader {
  if (actor.type === 'RESIDENT') {
    if (!actor.emailConfirmed) throw forbidden();
    return { owner: { type: 'RESIDENT', id: actor.accountId }, cityId: null };
  }
  if (actor.role !== 'EXECUTOR' || !actor.cityId) throw forbidden();
  return { owner: { type: 'STAFF', id: actor.accountId }, cityId: actor.cityId };
}

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly complaintToken: string;
  readonly assertionKey: KeyObject;
  readonly clock: Clock;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class AccessGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const { gatewayToken, complaintToken, assertionKey, clock } = this.options;
    const kind = Reflect.getMetadata(ACCESS, context.getHandler()) as AccessKind | undefined;
    if (kind === undefined) throw forbidden();
    if (kind === 'open') return true;
    const req = context.switchToHttp().getRequest<MediaRequest>();
    const expected = kind === 'complaint' ? complaintToken : gatewayToken;
    if (!isServiceToken(req.header(SERVICE_TOKEN_HEADER), expected)) throw unauthenticated();
    if (kind === 'complaint') return true;
    const actor = verifyAssertion(
      req.header(ASSERTION_HEADER),
      'media-service',
      assertionKey,
      clock,
    );
    if (actor?.type !== (kind === 'staff' ? 'STAFF' : 'RESIDENT')) throw unauthenticated();
    req.uploader = toUploader(actor);
    return true;
  }
}

export const CurrentUploader = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { uploader } = context.switchToHttp().getRequest<MediaRequest>();
  if (!uploader) throw unauthenticated();
  return uploader;
});
