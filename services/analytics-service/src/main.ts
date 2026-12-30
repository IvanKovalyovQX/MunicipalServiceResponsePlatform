import { systemClock } from '@msrp/service-kit';
import { runAnalyticsService } from './run.ts';

await runAnalyticsService(systemClock);
