import type { Clock } from './domain/clock.ts';
import type { Values } from './domain/settings.ts';
import type { Settings } from './domain/settings.ts';

/** What a command gets from outside. */
export interface Host {
  readonly env: Values;
  /** The settings of the services. It may be missing. */
  readonly envFile: string;
  readonly home: string;
  readonly repository: string;
  readonly clock: Clock;
  /** One line that a person types. Empty when there is nobody. */
  readonly readLine: () => Promise<string>;
  readonly print: (line: string) => void;
  /** Aborted by Ctrl+C and SIGTERM. */
  readonly signal: AbortSignal;
}

export interface Context extends Host {
  readonly settings: Settings;
  /** Names what is being done, for the message if it fails. */
  readonly step: (name: string) => void;
}
