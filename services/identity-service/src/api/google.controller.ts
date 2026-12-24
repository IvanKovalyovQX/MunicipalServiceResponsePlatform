import type { Locale } from '@msrp/contracts';
import { COOKIES, cookie, describeError, expiredCookie, readCookie } from '@msrp/service-kit';
import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Context } from '../application/context.ts';
import { signInWithGoogle } from '../application/google-sign-in.ts';
import type { IdentityProvider, PendingSignIn } from '../application/identity-provider.ts';
import { notFound } from '../application/problems.ts';
import { safeReturnPath } from '../domain/return-path.ts';
import { Access } from './access.ts';
import { residentCookie } from './resident.controller.ts';
import { CONTEXT } from './tokens.ts';

const PENDING_SECONDS = 10 * 60;

/** Kept in the browser that started the sign-in, so another browser cannot finish it. */
interface PendingCookie extends PendingSignIn {
  readonly returnTo: string;
  readonly locale: Locale;
}

const encode = (value: PendingCookie) => Buffer.from(JSON.stringify(value)).toString('base64url');

function decode(value: string | undefined): PendingCookie | null {
  try {
    const parsed = JSON.parse(Buffer.from(value ?? '', 'base64url').toString()) as PendingCookie;
    return parsed.state && parsed.nonce && parsed.codeVerifier ? parsed : null;
  } catch {
    return null;
  }
}

@Controller('api/v1/auth/google')
export class GoogleController {
  constructor(@Inject(CONTEXT) private readonly context: Context) {}

  @Get()
  @Access('gateway')
  async start(@Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
    const google = this.provider();
    const returnTo = safeReturnPath(query.returnTo);
    const locale: Locale = query.locale === 'en' ? 'en' : 'uk';
    try {
      const { url, pending } = await google.start();
      const value = encode({ ...pending, returnTo, locale });
      res.append('Set-Cookie', cookie(COOKIES.oauth, value, PENDING_SECONDS));
      res.redirect(url);
    } catch (error) {
      this.fail(res, 'OAUTH_FAILED', returnTo, error);
    }
  }

  @Get('callback')
  @Access('gateway')
  async finish(@Req() req: Request, @Res() res: Response): Promise<void> {
    const google = this.provider();
    res.append('Set-Cookie', expiredCookie(COOKIES.oauth));
    const pending = decode(readCookie(req.header('cookie'), COOKIES.oauth));
    if (!pending) return this.fail(res, 'OAUTH_FAILED', '/');
    // Checked again: the cookie was in the hands of the browser.
    const returnTo = safeReturnPath(pending.returnTo);
    try {
      const query = req.originalUrl.slice(req.originalUrl.indexOf('?'));
      const profile = await google.finish(query, pending);
      const locale = pending.locale === 'en' ? 'en' : 'uk';
      const token = await signInWithGoogle(this.context, profile, locale);
      if (!token) return this.fail(res, 'GOOGLE_EMAIL_UNVERIFIED', returnTo);
      res.append('Set-Cookie', residentCookie(token));
      res.redirect(`${this.context.citizenWebUrl}${returnTo}`);
    } catch (error) {
      this.fail(res, 'OAUTH_FAILED', returnTo, error);
    }
  }

  private provider(): IdentityProvider {
    if (!this.context.google) throw notFound();
    return this.context.google;
  }

  /** Keeps the page the person came from, so that another way to sign in still leads there. */
  private fail(res: Response, code: string, returnTo: string, error?: unknown): void {
    if (error) {
      const entry = { service: 'identity-service', task: 'google', error: describeError(error) };
      console.error(JSON.stringify(entry));
    }
    const query = new URLSearchParams({ error: code, ...(returnTo === '/' ? {} : { returnTo }) });
    res.redirect(`${this.context.citizenWebUrl}/sign-in?${query.toString()}`);
  }
}
