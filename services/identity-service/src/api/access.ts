import type { KeyObject } from 'node:crypto';
import {
  ASSERTION_HEADER,
  CLIENT_IP_HEADER,
  CORRELATION_HEADER,
  isServiceToken,
  SERVICE_TOKEN_HEADER,
  verifyAssertion,
  type Actor,
  type Clock,
  type ResidentActor,
  type StaffActor,
} from '@msrp/service-kit';
import {
  createParamDecorator,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import type { RequestInfo } from '../application/context.ts';
import { forbidden, unauthenticated } from '../application/problems.ts';

/**
 * Who may call an endpoint. `open` is for health checks, `gateway` for public operations that
 * must come through api-gateway, the last two for internal calls of these services.
 */
export type AccessKind = 'open' | 'gateway' | 'resident' | 'staff' | 'notification' | 'complaint';

const ACCESS = Symbol('ACCESS');
const SERVICE_NAME = 'identity-service';
export const Access = (kind: AccessKind) => SetMetadata(ACCESS, kind);

type AuthenticatedRequest = Request & { actor?: Actor };
const requestOf = (context: ExecutionContext) =>
  context.switchToHttp().getRequest<AuthenticatedRequest>();

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly notificationToken: string;
  readonly complaintToken: string;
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
    const req = requestOf(context);
    const own = {
      notification: this.options.notificationToken,
      complaint: this.options.complaintToken,
    };
    const expected = kind === 'notification' || kind === 'complaint' ? own[kind] : gatewayToken;
    if (!isServiceToken(req.header(SERVICE_TOKEN_HEADER), expected)) throw unauthenticated();
    if (kind !== 'resident' && kind !== 'staff') return true;
    const assertion = req.header(ASSERTION_HEADER);
    const actor = verifyAssertion(assertion, SERVICE_NAME, assertionKey, clock);
    if (actor?.type !== (kind === 'staff' ? 'STAFF' : 'RESIDENT')) throw unauthenticated();
    req.actor = actor;
    return true;
  }
}

/** Set by the guard: `CurrentStaff` only works with `@Access('staff')`, and so on. */
const currentActor = (type: Actor['type']) =>
  createParamDecorator((_data: unknown, context: ExecutionContext) => {
    const { actor } = requestOf(context);
    if (actor?.type !== type) throw unauthenticated();
    return actor;
  });
export const CurrentResident = currentActor('RESIDENT');
export const CurrentStaff = currentActor('STAFF');
export type { ResidentActor, StaffActor };

/** The client address comes from the gateway, whose credential the guard has checked. */
export const Info = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const req = requestOf(context);
  const info: RequestInfo = {
    ip: req.header(CLIENT_IP_HEADER) ?? '',
    correlationId: req.header(CORRELATION_HEADER) ?? '',
  };
  return info;
});
