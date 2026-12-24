export interface LogFields {
  readonly eventId?: string | null;
  readonly [name: string]: unknown;
}
export type Log = (level: 'info' | 'warn' | 'error', message: string, fields?: LogFields) => void;

/** One JSON line. Callers pass IDs, codes and `describeError` results, never content. */
export const consoleLog: Log = (level, message, fields = {}) => {
  const line = JSON.stringify({ service: 'notification-service', level, message, ...fields });
  if (level === 'info') console.log(line);
  else console.error(line);
};
