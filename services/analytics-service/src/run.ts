import 'reflect-metadata';
import type { Clock } from '@msrp/service-kit';
import { logError } from './application/log.ts';
import { readSettings } from './settings.ts';
import { startAnalyticsService } from './start.ts';

/** Starts the service and stops it in order when the process is asked to end. */
export async function runAnalyticsService(clock: Clock): Promise<void> {
  const { stop } = await startAnalyticsService(readSettings(), clock);
  let isStopping = false;
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      if (isStopping) return;
      isStopping = true;
      stop()
        .catch((error: unknown) => logError('not stopped cleanly', error))
        .finally(() => process.exit());
    });
  }
}
