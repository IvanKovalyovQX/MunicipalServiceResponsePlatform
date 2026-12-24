import type { FieldError, Problem, ProblemCode } from '@msrp/contracts';
import { HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CORRELATION_HEADER } from './correlation.ts';
import { describeError } from './safe-error.ts';

export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: ProblemCode,
    readonly title: string,
    readonly detail?: string,
    /** Seconds until the client may try again, sent as `Retry-After`. */
    readonly retryAfter?: number,
    readonly errors?: readonly FieldError[],
  ) {
    super(title);
  }
}

const FRAMEWORK_PROBLEMS: Partial<Record<number, [ProblemCode, string]>> = {
  401: ['UNAUTHENTICATED', 'Sign in to continue'],
  403: ['FORBIDDEN', 'Not allowed'],
  404: ['NOT_FOUND', 'Not found'],
  429: ['RATE_LIMITED', 'Too many requests'],
  503: ['SERVICE_UNAVAILABLE', 'Service is temporarily unavailable'],
};

/** The status of a NestJS exception, or of a client error raised by an Express body parser. */
function frameworkStatus(error: unknown): number | undefined {
  if (error instanceof HttpException) return error.getStatus();
  if (!(error instanceof Error)) return undefined;
  const { status, expose } = error as { status?: unknown; expose?: unknown };
  return expose === true && typeof status === 'number' && status < 500 ? status : undefined;
}

function toProblemError(error: unknown): ProblemError {
  if (error instanceof ProblemError) return error;
  const status = frameworkStatus(error);
  if (status !== undefined) {
    const known = FRAMEWORK_PROBLEMS[status];
    if (known) return new ProblemError(status, ...known);
    if (status < 500) return new ProblemError(status, 'VALIDATION_FAILED', 'Invalid request');
  }
  return new ProblemError(500, 'INTERNAL_ERROR', 'Internal error');
}

/** Turns every error into `application/problem+json` without exposing internal details. */
export class ProblemFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const correlationId = req.header(CORRELATION_HEADER);
    const { status, code, title, detail, retryAfter, errors } = toProblemError(error);
    if (status === 500) {
      console.error(JSON.stringify({ level: 'error', correlationId, error: describeError(error) }));
    }
    const body: Problem = { type: 'about:blank', title, status, code };
    if (detail) body.detail = detail;
    if (errors) body.errors = [...errors];
    if (correlationId) body.correlationId = correlationId;
    if (retryAfter !== undefined) res.setHeader('Retry-After', String(retryAfter));
    res.status(status).type('application/problem+json').send(JSON.stringify(body));
  }
}
