import * as oidc from 'openid-client';
import type {
  ExternalProfile,
  IdentityProvider,
  PendingSignIn,
} from '../application/identity-provider.ts';

export interface GoogleConfig {
  readonly issuer: string;
  readonly clientId: string;
  readonly clientSecret: string;
  /** From configuration, never from the `Host` header. */
  readonly callbackUrl: string;
  /** Only for the local stand-in: development and test entry points. */
  readonly allowHttp: boolean;
}

export const GOOGLE_ISSUER = 'https://accounts.google.com';

export class GoogleProvider implements IdentityProvider {
  readonly name = 'google';
  private discovered: Promise<oidc.Configuration> | undefined;

  constructor(private readonly config: GoogleConfig) {}

  async start(): Promise<{ url: string; pending: PendingSignIn }> {
    const pending: PendingSignIn = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
    };
    const url = oidc.buildAuthorizationUrl(await this.discover(), {
      redirect_uri: this.config.callbackUrl,
      scope: 'openid email',
      state: pending.state,
      nonce: pending.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(pending.codeVerifier),
      code_challenge_method: 'S256',
    });
    return { url: url.href, pending };
  }

  async finish(query: string, pending: PendingSignIn): Promise<ExternalProfile> {
    const url = new URL(this.config.callbackUrl);
    url.search = query;
    const tokens = await oidc.authorizationCodeGrant(await this.discover(), url, {
      expectedState: pending.state,
      expectedNonce: pending.nonce,
      pkceCodeVerifier: pending.codeVerifier,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (!claims || typeof claims.email !== 'string') throw new Error('No email in the ID token');
    return {
      subject: claims.sub,
      email: claims.email,
      emailVerified: claims.email_verified === true,
    };
  }

  private discover(): Promise<oidc.Configuration> {
    const { issuer, clientId, clientSecret, allowHttp } = this.config;
    this.discovered ??= oidc
      .discovery(
        new URL(issuer),
        clientId,
        clientSecret,
        undefined,
        allowHttp ? { execute: [oidc.allowInsecureRequests] } : undefined,
      )
      .catch((error: unknown) => {
        // The next sign-in tries again.
        this.discovered = undefined;
        throw error;
      });
    return this.discovered;
  }
}
