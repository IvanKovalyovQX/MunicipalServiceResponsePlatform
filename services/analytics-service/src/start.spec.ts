import { generateKeyPairSync } from 'node:crypto';
import { NOTIFICATION_THRESHOLDS_QUEUE } from '@msrp/contracts/events';
import { systemClock } from '@msrp/service-kit';
import { expect, test, vi } from 'vitest';

const relays: { queues: unknown; started: boolean }[] = [];
vi.mock('@msrp/service-kit/events', () => ({
  EventConsumer: class {
    start() {}
    stop() {
      return Promise.resolve();
    }
  },
  OutboxRelay: class {
    readonly own;
    constructor({ queues }: { queues: unknown }) {
      this.own = { queues, started: false };
      relays.push(this.own);
    }
    start() {
      this.own.started = true;
    }
    stop() {
      return Promise.resolve();
    }
  },
}));
vi.mock('./app.ts', () => ({
  createAnalyticsApp: () =>
    Promise.resolve({ listen: () => Promise.resolve(), close: () => Promise.resolve() }),
}));
vi.mock('./application/check-thresholds.ts', () => ({
  ThresholdCheck: class {},
  keepCheckingThresholds: () => Promise.resolve(),
}));
const { startAnalyticsService } = await import('./start.ts');

// In the running stack notification-service declares the same queue, so only this shows it.
test('stage2-threshold-email AC-08 D-10: the relay declares the queue of the emails before it publishes', async () => {
  const nowhere = 'http://127.0.0.1:1';
  const service = await startAnalyticsService(
    {
      ...{ databaseUrl: 'postgres://127.0.0.1:1/none', rabbitUrl: 'amqp://127.0.0.1:1' },
      ...{ complaintUrl: nowhere, geoUrl: nowhere, geoToken: 'x', catalogUrl: nowhere, port: 1 },
      ...{ complaintToken: 'a', catalogToken: 'b', gatewayToken: 'c', thresholdSeconds: 60 },
      assertionKey: generateKeyPairSync('ed25519').publicKey,
    },
    systemClock,
  );
  await service.stop();
  expect(relays).toEqual([{ queues: [NOTIFICATION_THRESHOLDS_QUEUE], started: true }]);
});
