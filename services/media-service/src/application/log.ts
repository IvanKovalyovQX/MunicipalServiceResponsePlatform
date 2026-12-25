import { describeError } from '@msrp/service-kit';

export interface LogFields {
  readonly mediaId?: string;
  readonly attempt?: number;
  readonly status?: string;
  readonly reason?: string;
  readonly code?: string;
  readonly dependency?: string;
  readonly durationMs?: number;
  readonly count?: number;
}

const line = (level: string, message: string, fields: object) =>
  JSON.stringify({ service: 'media-service', level, message, ...fields });

/** IDs, codes and numbers only: never a link, a key, a tag of the file or output of a tool. */
export const logInfo = (message: string, fields: LogFields = {}) =>
  console.log(line('info', message, fields));

export const logError = (message: string, error?: unknown, fields: LogFields = {}) =>
  console.error(
    line('error', message, {
      ...fields,
      ...(error === undefined ? {} : { error: describeError(error) }),
    }),
  );
