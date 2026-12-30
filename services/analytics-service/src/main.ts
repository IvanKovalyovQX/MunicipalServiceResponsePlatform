import 'reflect-metadata';
import { systemClock } from '@msrp/service-kit';
import { logError } from './application/log.ts';
import { readSettings } from './settings.ts';
import { startAnalyticsService } from './start.ts';

const { stop } = await startAnalyticsService(readSettings(), systemClock);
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
