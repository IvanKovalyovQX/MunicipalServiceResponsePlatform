import type { KeyObject } from 'node:crypto';
import type { StaffRole } from '@msrp/contracts';
import {
  ASSERTION_HEADER,
  isServiceToken,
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
import { forbidden, unauthenticated } from '../application/problems.ts';

interface GeoRequest {
  header(name: string): string | undefined;
  staffId?: string;
}

const OPEN = Symbol('OPEN');
const ROLES = Symbol('ROLES');
/** For residents, other services and health checks: without any credential. */
export const AllowEveryone = () => SetMetadata(OPEN, true);
/** Through the gateway only, and for staff with one of these roles. */
export const AllowStaff = (...roles: [StaffRole, ...StaffRole[]]) => SetMetadata(ROLES, roles);

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly assertionKey: KeyObject;
  /** For the age of an assertion. */
  readonly clock: Clock;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class CallerGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const roles = Reflect.getMetadata(ROLES, handler) as StaffRole[] | undefined;
    if (roles) {
      const req = context.switchToHttp().getRequest<GeoRequest>();
      req.staffId = this.staffWith(roles, req);
      return true;
    }
    if (Reflect.getMetadata(OPEN, handler) === true) return true;
    throw unauthenticated();
  }

  /** Before anything is read, so that a refusal tells nothing about a city. */
  private staffWith(roles: readonly StaffRole[], req: GeoRequest): string {
    const { gatewayToken, assertionKey, clock } = this.options;
    if (!isServiceToken(req.header(SERVICE_TOKEN_HEADER), gatewayToken)) throw unauthenticated();
    const actor = verifyAssertion(req.header(ASSERTION_HEADER), 'geo-service', assertionKey, clock);
    if (actor?.type !== 'STAFF') throw unauthenticated();
    if (!roles.includes(actor.role)) throw forbidden();
    return actor.accountId;
  }
}

export const StaffId = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { staffId } = context.switchToHttp().getRequest<GeoRequest>();
  if (!staffId) throw unauthenticated();
  return staffId;
});
