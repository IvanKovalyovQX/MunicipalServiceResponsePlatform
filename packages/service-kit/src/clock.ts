/** The only source of time for domain and application code. Free of frameworks. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
