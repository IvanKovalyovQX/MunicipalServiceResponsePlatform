// Test entry point: the same service with a clock that tests control. main.ts never imports it.
import 'reflect-metadata';
import { requirePort } from '@msrp/service-kit';
import { createNotificationApp } from './app.ts';
import { readConfig } from './config.ts';
import { testClock, TestClockController } from './testing/test-clock.ts';

if (process.env.NODE_ENV === 'production') throw new Error('The test entry point is not allowed');

const app = await createNotificationApp({
  ...readConfig(),
  clock: testClock,
  testControllers: [TestClockController],
});
app.enableShutdownHooks();
await app.listen(requirePort('NOTIFICATION_SERVICE_PORT'), '127.0.0.1');
