import type { KeyObject } from 'node:crypto';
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
import type { StaffRole } from '../domain/complaint.ts';
import type { StaffMember } from '../domain/staff-access.ts';

/**
 * `open` is for health checks, `public` for what the gateway shows to everybody, `notification` for
 * the internal reads of notification-service, `catalog` for the one of catalog-service, `analytics`
 * for the one of analytics-service and `geo` for the one of geo-service. Their credentials open
 * nothing else.
 */
export type AccessKind =
  'open' | 'public' | 'resident' | 'staff' | 'notification' | 'catalog' | 'analytics' | 'geo';
/** The credential alone is enough: no person stands behind the call. */
const WITHOUT_PERSON: readonly AccessKind[] = [
  'public',
  'notification',
  'catalog',
  'analytics',
  'geo',
];

interface Rule {
  readonly kind: AccessKind;
  /** Of staff. Empty for every role. */
  readonly roles: readonly StaffRole[];
}
const ACCESS = Symbol('ACCESS');
export const Access = (kind: AccessKind, ...roles: StaffRole[]) =>
  SetMetadata(ACCESS, { kind, roles } satisfies Rule);

interface ComplaintRequest {
  header(name: string): string | undefined;
  citizenId?: string;
  staff?: StaffMember;
}

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly notificationToken: string;
  readonly categoryToken: string;
  readonly analyticsToken: string;
  readonly mapToken: string;
  readonly assertionKey: KeyObject;
  readonly clock: Clock;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class AccessGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const { assertionKey, clock } = this.options;
    const rule = Reflect.getMetadata(ACCESS, context.getHandler()) as Rule | undefined;
    if (!rule) throw forbidden();
    const { kind, roles } = rule;
    if (kind === 'open') return true;
    const req = context.switchToHttp().getRequest<ComplaintRequest>();
    const received = req.header(SERVICE_TOKEN_HEADER);
    if (!isServiceToken(received, this.credentialFor(kind))) throw unauthenticated();
    if (WITHOUT_PERSON.includes(kind)) return true;
    const assertion = req.header(ASSERTION_HEADER);
    const actor = verifyAssertion(assertion, 'complaint-service', assertionKey, clock);
    if (kind === 'staff') {
      if (actor?.type !== 'STAFF') throw unauthenticated();
      const { accountId: id, role, cityId, unitIds, revision = 0 } = actor;
      // Before any complaint is looked up, so that it tells nothing about one (spec 4.1).
      if (roles.length > 0 && !roles.includes(role)) throw forbidden();
      req.staff = { type: 'STAFF', id, role, cityId, unitIds, revision };
      return true;
    }
    // ROLE-04: staff submit and read as residents only with a resident session.
    if (actor?.type !== 'RESIDENT') throw unauthenticated();
    if (!actor.emailConfirmed) throw forbidden();
    req.citizenId = actor.accountId;
    return true;
  }

  /** Names every kind, so that a new one cannot be opened by the gateway unnoticed. */
  private credentialFor(kind: Exclude<AccessKind, 'open'>): string {
    const { gatewayToken, notificationToken, categoryToken, analyticsToken, mapToken } =
      this.options;
    switch (kind) {
      case 'notification':
        return notificationToken;
      case 'catalog':
        return categoryToken;
      case 'analytics':
        return analyticsToken;
      case 'geo':
        return mapToken;
      case 'public':
      case 'resident':
      case 'staff':
        return gatewayToken;
    }
  }
}

export const CitizenId = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { citizenId } = context.switchToHttp().getRequest<ComplaintRequest>();
  if (!citizenId) throw unauthenticated();
  return citizenId;
});

export const Staff = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { staff } = context.switchToHttp().getRequest<ComplaintRequest>();
  if (!staff) throw unauthenticated();
  return staff;
});
