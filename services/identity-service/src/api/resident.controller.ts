import type { AuthProviders, Me } from '@msrp/contracts';
import { COOKIES, cookie, expiredCookie, ProblemError } from '@msrp/service-kit';
import { Body, Controller, Delete, Get, HttpCode, Inject, Patch, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { Context, RequestInfo } from '../application/context.ts';
import { ResidentAccounts } from '../application/resident-accounts.ts';
import { SESSION_MS } from '../domain/session-policy.ts';
import { Access, CurrentResident, Info, type ResidentActor } from './access.ts';
import {
  BodyReader,
  LOCALES,
  readCredentials,
  readEmail,
  readLocale,
  readTokenPassword,
} from './input.ts';
import { CONTEXT } from './tokens.ts';

export const residentCookie = (token: string) =>
  cookie(COOKIES.resident, token, SESSION_MS.RESIDENT / 1000);

@Controller('api/v1')
export class ResidentController {
  private readonly accounts: ResidentAccounts;

  constructor(@Inject(CONTEXT) private readonly context: Context) {
    this.accounts = new ResidentAccounts(context);
  }

  @Get('auth/providers')
  @Access('gateway')
  providers(): AuthProviders {
    return { google: this.context.google !== null, diia: false };
  }

  @Post('auth/register')
  @HttpCode(202)
  @Access('gateway')
  register(@Body() body: unknown, @Info() info: RequestInfo): Promise<void> {
    const reader = new BodyReader(body);
    const request = {
      email: reader.string('email'),
      password: reader.string('password'),
      locale: reader.oneOf('locale', LOCALES),
      returnTo: reader.optionalString('returnTo'),
    };
    return this.accounts.register(reader.done(request), info);
  }

  @Post('auth/email/confirm')
  @HttpCode(200)
  @Access('gateway')
  async confirm(@Body() body: unknown, @Info() info: RequestInfo) {
    const { token, password } = readTokenPassword(body);
    return { returnTo: await this.accounts.confirmEmail(token, password, info) };
  }

  @Post('auth/email/resend')
  @HttpCode(202)
  @Access('gateway')
  resend(@Body() body: unknown, @Info() info: RequestInfo): Promise<void> {
    return this.accounts.resendConfirmation(readEmail(body), info);
  }

  @Post('auth/login')
  @HttpCode(200)
  @Access('gateway')
  async login(
    @Body() body: unknown,
    @Info() info: RequestInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Me> {
    const { email, password } = readCredentials(body);
    const { token, me } = await this.accounts.signIn(email, password, info);
    res.append('Set-Cookie', residentCookie(token));
    return me;
  }

  @Post('auth/logout')
  @HttpCode(204)
  @Access('resident')
  async logout(
    @CurrentResident() actor: ResidentActor,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.accounts.signOut(actor);
    res.append('Set-Cookie', expiredCookie(COOKIES.resident));
  }

  @Post('auth/password/forgot')
  @HttpCode(202)
  @Access('gateway')
  forgot(@Body() body: unknown, @Info() info: RequestInfo): Promise<void> {
    return this.accounts.requestPasswordReset(readEmail(body), info);
  }

  @Post('auth/password/reset')
  @HttpCode(204)
  @Access('gateway')
  reset(@Body() body: unknown): Promise<void> {
    const { token, password } = readTokenPassword(body);
    return this.accounts.resetPassword(token, password);
  }

  /** AUTH-04: only the stub exists. The real provider will implement `IdentityProvider`. */
  @Post('auth/diia')
  @Access('gateway')
  diia(): never {
    throw new ProblemError(501, 'NOT_IMPLEMENTED', 'Diia sign-in is not available yet');
  }

  @Get('me')
  @Access('resident')
  me(@CurrentResident() actor: ResidentActor): Promise<Me> {
    return this.accounts.me(actor);
  }

  @Patch('me')
  @Access('resident')
  setLocale(@CurrentResident() actor: ResidentActor, @Body() body: unknown): Promise<Me> {
    return this.accounts.setLocale(actor, readLocale(body));
  }

  @Delete('me')
  @HttpCode(204)
  @Access('resident')
  async delete(
    @CurrentResident() actor: ResidentActor,
    @Info() info: RequestInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.accounts.delete(actor, info);
    res.append('Set-Cookie', expiredCookie(COOKIES.resident));
  }
}
