import {
  ANALYTICS_COMPLAINTS_QUEUE,
  COMPLAINT_ACCOUNTS_QUEUE,
  COMPLAINT_MEDIA_QUEUE,
  COMPLAINT_STAFF_QUEUE,
  NOTIFICATION_COMPLAINTS_QUEUE,
  type DomainEvent,
} from '@msrp/contracts/events';
import { readPublicKey, systemClock, type Clock } from '@msrp/service-kit';
import { EventConsumer, OutboxRelay } from '@msrp/service-kit/events';
import { createComplaintApp } from './app.ts';
import { syncCities } from './application/city-sync.ts';
import { ComplaintReads } from './application/complaint-reads.ts';
import { EmailReads } from './application/email-reads.ts';
import { markOverdueComplaints } from './application/mark-overdue.ts';
import { Moderation } from './application/moderation.ts';
import {
  receiveAccountEvent,
  receiveFileEvent,
  receiveStaffEvent,
} from './application/receive-event.ts';
import { runRecovery } from './application/recovery.ts';
import { releaseSpentEvidence } from './application/release-evidence.ts';
import { Reopening } from './application/reopening.ts';
import { StaffActions } from './application/staff-actions.ts';
import { StaffReads } from './application/staff-reads.ts';
import { Submissions } from './application/submissions.ts';
import { Background } from './infrastructure/background.ts';
import { openPool } from './infrastructure/database.ts';
import { HttpCatalog } from './infrastructure/http-catalog.ts';
import { HttpGeo } from './infrastructure/http-geo.ts';
import { HttpIdentity } from './infrastructure/http-identity.ts';
import { HttpMedia } from './infrastructure/http-media.ts';
import { outboxStore } from './infrastructure/outbox.ts';
import { PostgresCategoryUse } from './infrastructure/postgres-category-use.ts';
import { PostgresOpenComplaints } from './infrastructure/postgres-open-complaints.ts';
import { PostgresComplaintStore } from './infrastructure/postgres-complaint-store.ts';
import { PostgresEmailStore } from './infrastructure/postgres-email-store.ts';
import { PostgresEventHistory } from './infrastructure/postgres-event-history.ts';
import { PostgresModerationStore } from './infrastructure/postgres-moderation.ts';
import { overdueStore } from './infrastructure/postgres-overdue.ts';
import { PostgresReopeningStore } from './infrastructure/postgres-reopening.ts';
import { PostgresStaffActionStore } from './infrastructure/postgres-staff-actions.ts';
import { PostgresStaffReadStore } from './infrastructure/postgres-staff-reads.ts';
import { PostgresSubmissionStore } from './infrastructure/postgres-submission-store.ts';
import type { Settings } from './settings.ts';

const SERVICE = 'complaint-service';

/** Builds the service from its settings, without starting any regular work. */
export async function buildComplaintService(settings: Settings, clock: Clock) {
  const { rabbitUrl } = settings;
  const pool = openPool(settings.databaseUrl);
  const store = new PostgresComplaintStore(pool, clock);
  const submissionStore = new PostgresSubmissionStore(pool, clock);
  const geo = new HttpGeo(settings.geoUrl, settings.geoToken);
  const catalog = new HttpCatalog(settings.catalogUrl, settings.catalogToken);
  const media = new HttpMedia(settings.mediaUrl, settings.mediaToken);
  const identity = new HttpIdentity(settings.identityUrl, settings.identityToken);
  const staffReadStore = new PostgresStaffReadStore(pool);
  const staffActionStore = new PostgresStaffActionStore(pool, clock);
  const app = await createComplaintApp({
    submissions: new Submissions({ store: submissionStore, geo, catalog, media, clock }),
    reads: new ComplaintReads(store, media, clock),
    reopening: new Reopening(new PostgresReopeningStore(pool), catalog, clock),
    moderation: new Moderation(new PostgresModerationStore(pool), clock),
    staffReads: new StaffReads({ store: staffReadStore, media, catalog, identity }),
    staffActions: new StaffActions({ store: staffActionStore, catalog, media, clock }),
    emailReads: new EmailReads(new PostgresEmailStore(pool)),
    categoryUse: new PostgresCategoryUse(pool),
    openComplaints: new PostgresOpenComplaints(pool),
    eventHistory: new PostgresEventHistory(pool),
    store,
    access: {
      gatewayToken: settings.gatewayToken,
      notificationToken: settings.notificationToken,
      categoryToken: settings.categoryToken,
      analyticsToken: settings.analyticsToken,
      mapToken: settings.mapToken,
      assertionKey: readPublicKey(settings.assertionPublicKey),
      // Always real time: identity-service signs with it, whatever a test does to the other clock.
      clock: systemClock,
    },
  });
  const relay = new OutboxRelay({
    ...{ service: SERVICE, store: outboxStore(pool, clock), rabbitUrl },
    // Declared here too: events wait there for a service that has not started yet.
    queues: [NOTIFICATION_COMPLAINTS_QUEUE, ANALYTICS_COMPLAINTS_QUEUE],
  });
  const receiveStaff = (event: DomainEvent) => receiveStaffEvent(event, staffActionStore, clock);
  // One each: a file event that keeps failing must not hold up a deleted or a blocked account.
  const consumers = [
    new EventConsumer({
      ...{ service: SERVICE, url: rabbitUrl, queue: COMPLAINT_ACCOUNTS_QUEUE },
      receive: (event) => receiveAccountEvent(event, store),
    }),
    new EventConsumer({
      ...{ service: SERVICE, url: rabbitUrl, queue: COMPLAINT_MEDIA_QUEUE },
      receive: (event) => receiveFileEvent(event, store),
    }),
    new EventConsumer({
      ...{ service: SERVICE, url: rabbitUrl, queue: COMPLAINT_STAFF_QUEUE },
      receive: receiveStaff,
    }),
  ];
  return {
    ...{ app, pool, relay, consumers, receiveStaff },
    releaseEvidence: () =>
      releaseSpentEvidence(staffActionStore, media, settings.recoveryAfterSeconds),
    recover: () => runRecovery(submissionStore, media, settings.recoveryAfterSeconds),
    syncCities: () => syncCities(geo, store),
    markOverdue: (stopping?: AbortSignal) =>
      markOverdueComplaints(overdueStore(pool, clock), stopping),
  };
}

export async function startComplaintService(settings: Settings, clock: Clock) {
  const service = await buildComplaintService(settings, clock);
  const { app, pool, relay, consumers, recover, releaseEvidence, syncCities, markOverdue } =
    service;
  try {
    await app.listen(settings.port);
  } catch (error) {
    await pool.end();
    throw error;
  }
  const background = new Background();
  background.every(settings.citySyncSeconds, 'reading cities', syncCities);
  background.every(settings.recoverySeconds, 'recovery', recover);
  background.every(settings.recoverySeconds, 'releasing evidence', releaseEvidence);
  background.every(settings.overdueSeconds, 'marking overdue complaints', markOverdue);
  relay.start();
  for (const consumer of consumers) consumer.start();

  const stop = async () => {
    // First, so that no further batch starts while the last requests are answered.
    const backgroundStopped = background.stop();
    await app.close();
    await Promise.all([
      backgroundStopped,
      relay.stop(),
      ...consumers.map((consumer) => consumer.stop()),
    ]);
    await pool.end();
  };
  return { ...service, stop };
}
