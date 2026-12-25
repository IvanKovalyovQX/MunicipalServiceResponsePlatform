import 'reflect-metadata';
import { logError } from './application/log.ts';
import type { Clock } from '@msrp/service-kit';
import { readSettings } from './settings.ts';
import { startComplaintService } from './start.ts';

/** Starts the service and stops it in order when the process is asked to end. */
export async function runComplaintService(clock: Clock): Promise<void> {
  const { stop } = await startComplaintService(readSettings(), clock);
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
