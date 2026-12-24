import type { Problem, ProblemCode } from '@msrp/contracts';
import { HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CORRELATION_HEADER } from './correlation.ts';

export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: ProblemCode,
    readonly title: string,
    readonly detail?: string,
  ) {
    super(title);
  }
}

function toProblemError(error: unknown): ProblemError {
  if (error instanceof ProblemError) return error;
  if (error instanceof HttpException) {
    const status = error.getStatus();
    if (status === 404) return new ProblemError(404, 'NOT_FOUND', 'Not found');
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
    const { status, code, title, detail } = toProblemError(error);
    if (status === 500) {
      const stack = error instanceof Error ? error.stack : String(error);
      console.error(JSON.stringify({ level: 'error', correlationId, stack }));
    }
    const body: Problem = { type: 'about:blank', title, status, code };
    if (detail) body.detail = detail;
    if (correlationId) body.correlationId = correlationId;
    res.status(status).type('application/problem+json').send(JSON.stringify(body));
  }
}
