import { describeError } from '@msrp/service-kit';

export const logInfo = (message: string, details: object): void =>
  console.log(JSON.stringify({ service: 'analytics-service', level: 'info', message, ...details }));

/** `details` hold IDs and names of rules only, never a value of an event. */
export function logError(message: string, error?: unknown, details: object = {}): void {
  const entry = { service: 'analytics-service', level: 'error', message, ...details };
  const described = error === undefined ? {} : { error: describeError(error) };
  console.error(JSON.stringify({ ...entry, ...described }));
}
