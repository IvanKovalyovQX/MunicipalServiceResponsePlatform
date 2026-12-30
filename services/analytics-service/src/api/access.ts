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

export interface Reader {
  /** The only city that this person may read. Null for a platform admin, who chooses one. */
  readonly cityId: string | null;
}

/** `open` is for health checks. `statistics` is for staff who see figures (ROLE-01). */
type AccessKind = 'open' | 'statistics';
const ACCESS = Symbol('ACCESS');
export const Access = (kind: AccessKind) => SetMetadata(ACCESS, kind);

const OF_ONE_CITY: readonly StaffRole[] = ['CONTROLLER', 'PORTAL_ADMIN'];

export interface AccessOptions {
  readonly gatewayToken: string;
  readonly assertionKey: KeyObject;
  /** Of the system, also in tests that move the clock of the statistics. */
  readonly clock: Clock;
}

interface StatisticsRequest {
  header(name: string): string | undefined;
  reader?: Reader;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class AccessGuard implements CanActivate {
  constructor(private readonly options: AccessOptions) {}

  canActivate(context: ExecutionContext): boolean {
    const { gatewayToken, assertionKey, clock } = this.options;
    const kind = Reflect.getMetadata(ACCESS, context.getHandler()) as AccessKind | undefined;
    if (!kind) throw forbidden();
    if (kind === 'open') return true;
    const req = context.switchToHttp().getRequest<StatisticsRequest>();
    if (!isServiceToken(req.header(SERVICE_TOKEN_HEADER), gatewayToken)) throw unauthenticated();
    const assertion = req.header(ASSERTION_HEADER);
    const actor = verifyAssertion(assertion, 'analytics-service', assertionKey, clock);
    if (actor?.type !== 'STAFF') throw unauthenticated();
    if (actor.role === 'PLATFORM_ADMIN') {
      req.reader = { cityId: null };
      return true;
    }
    if (!OF_ONE_CITY.includes(actor.role) || !actor.cityId) throw forbidden();
    req.reader = { cityId: actor.cityId };
    return true;
  }
}

export const StatisticsReader = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const { reader } = context.switchToHttp().getRequest<StatisticsRequest>();
    if (!reader) throw unauthenticated();
    return reader;
  },
);
