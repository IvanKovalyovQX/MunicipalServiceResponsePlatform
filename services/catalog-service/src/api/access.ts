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

/** Who may call an endpoint: `open` is for health checks, the others are services. */
export type Caller = 'open' | 'gateway' | 'identity' | 'media' | 'complaint' | 'analytics';

interface CatalogRequest {
  header(name: string): string | undefined;
  staffId?: string;
}

const CALLER = Symbol('CALLER');
const ROLES = Symbol('ROLES');
export const AllowCaller = (...callers: Caller[]) => SetMetadata(CALLER, callers);
/** Through the gateway only, and for staff with one of these roles. */
export const AllowStaff = (...roles: [StaffRole, ...StaffRole[]]) => SetMetadata(ROLES, roles);

export interface CallerTokens {
  readonly gateway: string;
  readonly identity: string;
  readonly media: string;
  readonly complaint: string;
  readonly analytics: string;
}
export interface AccessOptions {
  readonly tokens: CallerTokens;
  readonly assertionKey: KeyObject;
  /** For the age of an assertion. */
  readonly clock: Clock;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class CallerGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const { tokens } = this.options;
    const req = context.switchToHttp().getRequest<CatalogRequest>();
    const token = req.header(SERVICE_TOKEN_HEADER);
    const roles = Reflect.getMetadata(ROLES, context.getHandler()) as StaffRole[] | undefined;
    if (roles) {
      if (!isServiceToken(token, tokens.gateway)) throw unauthenticated();
      req.staffId = this.staffWith(roles, req.header(ASSERTION_HEADER));
      return true;
    }
    const callers = (Reflect.getMetadata(CALLER, context.getHandler()) ?? []) as Caller[];
    if (callers.includes('open')) return true;
    if (callers.some((one) => one !== 'open' && isServiceToken(token, tokens[one]))) return true;
    throw unauthenticated();
  }

  /** Before anything is read, so that a refusal tells nothing about a city or a category. */
  private staffWith(roles: readonly StaffRole[], assertion: string | undefined): string {
    const { assertionKey, clock } = this.options;
    const actor = verifyAssertion(assertion, 'catalog-service', assertionKey, clock);
    if (actor?.type !== 'STAFF') throw unauthenticated();
    if (!roles.includes(actor.role)) throw forbidden();
    return actor.accountId;
  }
}

export const StaffId = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { staffId } = context.switchToHttp().getRequest<CatalogRequest>();
  if (!staffId) throw unauthenticated();
  return staffId;
});
