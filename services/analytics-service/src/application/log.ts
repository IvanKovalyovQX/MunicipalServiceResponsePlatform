import { describeError } from '@msrp/service-kit';

/** `details` hold IDs and names of rules only, never a value of an event. */
export function logError(message: string, error?: unknown, details: object = {}): void {
  const entry = { service: 'analytics-service', level: 'error', message, ...details };
  const described = error === undefined ? {} : { error: describeError(error) };
  console.error(JSON.stringify({ ...entry, ...described }));
}
