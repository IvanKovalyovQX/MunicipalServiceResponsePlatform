import { isServiceToken, ProblemError, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';

/** Who may call an endpoint: `open` is for health checks, the others are services. */
export type Caller = 'open' | 'gateway' | 'identity' | 'media' | 'complaint';

interface Headers {
  header(name: string): string | undefined;
}

const CALLER = Symbol('CALLER');
export const AllowCaller = (caller: Caller) => SetMetadata(CALLER, caller);

export interface CallerTokens {
  readonly gateway: string;
  readonly identity: string;
  readonly media: string;
  readonly complaint: string;
}

/** Applies to every route. A route that does not say who may call it is refused. */
export class CallerGuard implements CanActivate {
  constructor(private readonly tokens: CallerTokens) {}

  canActivate(context: ExecutionContext): boolean {
    const caller = Reflect.getMetadata(CALLER, context.getHandler()) as Caller | undefined;
    if (caller === 'open') return true;
    const token = context.switchToHttp().getRequest<Headers>().header(SERVICE_TOKEN_HEADER);
    if (caller && isServiceToken(token, this.tokens[caller])) return true;
    throw new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
  }
}
