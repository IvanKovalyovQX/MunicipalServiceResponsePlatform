import type { RecoveryCodes, StaffLoginResult, StaffMe, TwoFactorSetup } from '@msrp/contracts';
import { COOKIES, cookie, expiredCookie, readCookie } from '@msrp/service-kit';
import { Body, Controller, Get, HttpCode, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Context, RequestInfo } from '../application/context.ts';
import { invalidToken } from '../application/problems.ts';
import type { SignedIn } from '../application/resident-accounts.ts';
import { StaffSignIn } from '../application/staff-sign-in.ts';
import { CHALLENGE_MS } from '../domain/challenge.ts';
import { SESSION_MS } from '../domain/session-policy.ts';
import { Access, CurrentStaff, Info, type StaffActor } from './access.ts';
import { BodyReader, readCredentials, readEmail, readLocale, readTokenPassword } from './input.ts';
import { CONTEXT } from './tokens.ts';

function challengeOf(req: Request): string {
  const token = readCookie(req.header('cookie'), COOKIES.challenge);
  if (!token) throw invalidToken();
  return token;
}

function openSession(res: Response, { token, me }: SignedIn<StaffMe>): StaffMe {
  res.append('Set-Cookie', cookie(COOKIES.staff, token, SESSION_MS.STAFF / 1000));
  res.append('Set-Cookie', expiredCookie(COOKIES.challenge));
  return me;
}

@Controller('api/v1/staff')
export class StaffAuthController {
  private readonly signIn: StaffSignIn;

  constructor(@Inject(CONTEXT) context: Context) {
    this.signIn = new StaffSignIn(context);
  }

  @Post('auth/login')
  @HttpCode(200)
  @Access('gateway')
  async login(
    @Body() body: unknown,
    @Info() info: RequestInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffLoginResult> {
    const { email, password } = readCredentials(body);
    const { token, result } = await this.signIn.start(email, password, info);
    res.append('Set-Cookie', cookie(COOKIES.challenge, token, CHALLENGE_MS / 1000));
    return result;
  }

  @Post('auth/2fa/setup')
  @HttpCode(200)
  @Access('gateway')
  setUp(@Req() req: Request): Promise<TwoFactorSetup> {
    return this.signIn.setUp(challengeOf(req));
  }

  @Post('auth/2fa/confirm')
  @HttpCode(200)
  @Access('gateway')
  async confirm(
    @Req() req: Request,
    @Body() body: unknown,
    @Info() info: RequestInfo,
  ): Promise<RecoveryCodes> {
    const token = challengeOf(req);
    const reader = new BodyReader(body);
    const code = reader.done(reader.string('code', 20));
    return { codes: await this.signIn.confirmSetUp(token, code, info) };
  }

  @Post('auth/2fa/recovery-codes/acknowledge')
  @HttpCode(200)
  @Access('gateway')
  async acknowledge(
    @Req() req: Request,
    @Info() info: RequestInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffMe> {
    return openSession(res, await this.signIn.acknowledgeCodes(challengeOf(req), info));
  }

  @Post('auth/2fa')
  @HttpCode(200)
  @Access('gateway')
  async verify(
    @Req() req: Request,
    @Body() body: unknown,
    @Info() info: RequestInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StaffMe> {
    const token = challengeOf(req);
    const reader = new BodyReader(body);
    const factor = reader.done({
      code: reader.optionalString('code', 20),
      recoveryCode: reader.optionalString('recoveryCode', 40),
    });
    return openSession(res, await this.signIn.verify(token, factor, info));
  }

  @Post('auth/logout')
  @HttpCode(204)
  @Access('staff')
  async logout(
    @CurrentStaff() actor: StaffActor,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.signIn.signOut(actor);
    res.append('Set-Cookie', expiredCookie(COOKIES.staff));
  }

  @Post('auth/password/forgot')
  @HttpCode(202)
  @Access('gateway')
  forgot(@Body() body: unknown, @Info() info: RequestInfo): Promise<void> {
    return this.signIn.requestPasswordReset(readEmail(body), info);
  }

  @Post('auth/password/reset')
  @HttpCode(204)
  @Access('gateway')
  reset(@Body() body: unknown): Promise<void> {
    const { token, password } = readTokenPassword(body);
    return this.signIn.resetPassword(token, password);
  }

  @Get('me')
  @Access('staff')
  me(@CurrentStaff() actor: StaffActor): Promise<StaffMe> {
    return this.signIn.me(actor);
  }

  @Patch('me')
  @Access('staff')
  setLocale(@CurrentStaff() actor: StaffActor, @Body() body: unknown): Promise<StaffMe> {
    return this.signIn.setLocale(actor, readLocale(body));
  }
}
