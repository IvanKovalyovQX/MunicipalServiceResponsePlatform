import 'reflect-metadata';
import { requirePort, systemClock } from '@msrp/service-kit';
import { createNotificationApp } from './app.ts';
import { readConfig } from './config.ts';

const app = await createNotificationApp({ ...readConfig(), clock: systemClock });
app.enableShutdownHooks();
await app.listen(requirePort('NOTIFICATION_SERVICE_PORT'));
