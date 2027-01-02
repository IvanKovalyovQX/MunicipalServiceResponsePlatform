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
const CALLERS = Symbol('CALLERS');
const ROLES = Symbol('ROLES');
/** For residents, public reads of other services and health checks: without any credential. */
export const AllowEveryone = () => SetMetadata(OPEN, true);
/** For these services only, each with its own credential. */
export const AllowCaller = (...callers: [Caller, ...Caller[]]) => SetMetadata(CALLERS, callers);
/** Through the gateway only, and for staff with one of these roles. */
export const AllowStaff = (...roles: [StaffRole, ...StaffRole[]]) => SetMetadata(ROLES, roles);

export interface CallerTokens {
  readonly analytics: string;
  readonly identity: string;
  readonly complaint: string;
  readonly catalog: string;
}
export type Caller = keyof CallerTokens;

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly callerTokens: CallerTokens;
  readonly assertionKey: KeyObject;
  /** For the age of an assertion. */
  readonly clock: Clock;
}

/** Before anything is read, so that a refusal tells nothing about a city. */
export function staffWith(
  { gatewayToken, assertionKey, clock }: AccessOptions,
  roles: readonly StaffRole[],
  req: Pick<GeoRequest, 'header'>,
): string {
  if (!isServiceToken(req.header(SERVICE_TOKEN_HEADER), gatewayToken)) throw unauthenticated();
  const actor = verifyAssertion(req.header(ASSERTION_HEADER), 'geo-service', assertionKey, clock);
  if (actor?.type !== 'STAFF') throw unauthenticated();
  if (!roles.includes(actor.role)) throw forbidden();
  return actor.accountId;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class CallerGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const roles = Reflect.getMetadata(ROLES, handler) as StaffRole[] | undefined;
    if (roles) {
      const req = context.switchToHttp().getRequest<GeoRequest>();
      req.staffId = staffWith(this.options, roles, req);
      return true;
    }
    if (Reflect.getMetadata(OPEN, handler) === true) return true;
    const callers = (Reflect.getMetadata(CALLERS, handler) ?? []) as Caller[];
    const token = context.switchToHttp().getRequest<GeoRequest>().header(SERVICE_TOKEN_HEADER);
    const { callerTokens } = this.options;
    if (callers.some((caller) => isServiceToken(token, callerTokens[caller]))) return true;
    throw unauthenticated();
  }
}

export const StaffId = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { staffId } = context.switchToHttp().getRequest<GeoRequest>();
  if (!staffId) throw unauthenticated();
  return staffId;
});
