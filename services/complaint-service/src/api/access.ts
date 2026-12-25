import type { KeyObject } from 'node:crypto';
import {
  ASSERTION_HEADER,
  isServiceToken,
  ProblemError,
  SERVICE_TOKEN_HEADER,
  verifyAssertion,
  type Clock,
} from '@msrp/service-kit';
import {
  createParamDecorator,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { unauthenticated } from '../application/problems.ts';

/** `open` is for health checks, `public` for what the gateway shows to everybody. */
export type AccessKind = 'open' | 'public' | 'resident';

const ACCESS = Symbol('ACCESS');
export const Access = (kind: AccessKind) => SetMetadata(ACCESS, kind);

interface ComplaintRequest {
  header(name: string): string | undefined;
  citizenId?: string;
}

const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly assertionKey: KeyObject;
  readonly clock: Clock;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class AccessGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const { gatewayToken, assertionKey, clock } = this.options;
    const kind = Reflect.getMetadata(ACCESS, context.getHandler()) as AccessKind | undefined;
    if (kind === undefined) throw forbidden();
    if (kind === 'open') return true;
    const req = context.switchToHttp().getRequest<ComplaintRequest>();
    if (!isServiceToken(req.header(SERVICE_TOKEN_HEADER), gatewayToken)) throw unauthenticated();
    if (kind === 'public') return true;
    const assertion = req.header(ASSERTION_HEADER);
    const actor = verifyAssertion(assertion, 'complaint-service', assertionKey, clock);
    // ROLE-04: staff submit and read as residents only with a resident session.
    if (actor?.type !== 'RESIDENT') throw unauthenticated();
    if (!actor.emailConfirmed) throw forbidden();
    req.citizenId = actor.accountId;
    return true;
  }
}

export const CitizenId = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { citizenId } = context.switchToHttp().getRequest<ComplaintRequest>();
  if (!citizenId) throw unauthenticated();
  return citizenId;
});
