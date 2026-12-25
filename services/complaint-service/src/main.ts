import { systemClock } from '@msrp/service-kit';
import { runComplaintService } from './run.ts';

await runComplaintService(systemClock);
