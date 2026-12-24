/** Local development: allows the Google stand-in over plain HTTP. */
import { systemClock } from '@msrp/service-kit';
import { startIdentityService } from './start.ts';

await startIdentityService({ clock: systemClock, allowLocalIssuer: true });
