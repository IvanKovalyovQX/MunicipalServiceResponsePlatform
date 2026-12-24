import type { AccountType, IntrospectRequest, IntrospectResult } from '@msrp/contracts/internal';
import { COOKIES, ProblemError, readCookie, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { Upstream } from './upstream.ts';

const unauthenticated = () => new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');

/** Exchanges session cookies for signed assertions. There is no cache: blocking acts at once. */
export class SessionGate {
  constructor(
    private readonly identity: Upstream,
    private readonly serviceToken: string,
  ) {}

  async assertionFor(
    access: 'resident' | 'staff',
    cookieHeader: string | undefined,
    audience: string,
    correlationId: string,
  ): Promise<string> {
    const token = readCookie(cookieHeader, COOKIES[access]);
    if (!token) throw unauthenticated();
    const accountType: AccountType = access === 'staff' ? 'STAFF' : 'RESIDENT';
    const body: IntrospectRequest = { token, accountType, audience };
    const response = await this.identity.send({
      method: 'POST',
      path: '/internal/sessions/introspect',
      query: '',
      correlationId,
      headers: { [SERVICE_TOKEN_HEADER]: this.serviceToken, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.status !== 200) throw unauthenticated();
    return (JSON.parse(response.body) as IntrospectResult).assertion;
  }
}
