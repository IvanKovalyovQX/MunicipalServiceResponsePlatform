import { systemClock } from '@msrp/service-kit';
import { startIdentityService } from './start.ts';

await startIdentityService({ clock: systemClock, allowLocalIssuer: false });
