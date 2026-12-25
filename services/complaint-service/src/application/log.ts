import { describeError } from '@msrp/service-kit';

export interface LogFields {
  readonly complaintId?: string;
  readonly correlationId?: string;
  readonly dependency?: string;
  readonly count?: number;
}

const line = (level: string, message: string, fields: object) =>
  JSON.stringify({ service: 'complaint-service', level, message, ...fields });

/** Never the text of a complaint, who wrote it, a key of a request, a token or a link (spec 5.7). */
export const logInfo = (message: string, fields: LogFields = {}) =>
  console.log(line('info', message, fields));

export const logError = (message: string, error?: unknown, fields: LogFields = {}) =>
  console.error(
    line('error', message, {
      ...fields,
      ...(error === undefined ? {} : { error: describeError(error) }),
    }),
  );
