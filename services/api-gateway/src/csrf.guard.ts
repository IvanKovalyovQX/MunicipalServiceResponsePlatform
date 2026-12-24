import { ProblemError } from '@msrp/service-kit';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/** A page of another site can neither send this header nor use an allowed `Origin`. */
export class CsrfGuard implements CanActivate {
  constructor(private readonly allowedOrigins: readonly string[]) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.includes(req.method)) return true;
    const origin = req.header('origin');
    if (origin && this.allowedOrigins.includes(origin) && req.header('x-msrp-csrf') === '1') {
      return true;
    }
    throw new ProblemError(403, 'CSRF_REJECTED', 'The request did not come from the application');
  }
}
