import { correlationMiddleware, ProblemFilter } from '@msrp/service-kit';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AccessGuard, type AccessOptions } from './api/access.ts';
import { CATEGORY_USE, CategoryUseController } from './api/category-use.controller.ts';
import { OPEN_COMPLAINTS, OpenComplaintsController } from './api/open-complaints.controller.ts';
import {
  ComplaintsController,
  READS,
  REOPENING,
  SUBMISSIONS,
} from './api/complaints.controller.ts';
import { COMPLAINT_STORE, HealthController } from './api/health.controller.ts';
import { EVENT_HISTORY, EventHistoryController } from './api/event-history.controller.ts';
import { EMAIL_READS, InternalController } from './api/internal.controller.ts';
import { MODERATION, ModerationController } from './api/moderation.controller.ts';
import {
  STAFF_ACTIONS,
  STAFF_READS,
  StaffComplaintsController,
} from './api/staff-complaints.controller.ts';
import type { CategoryUseStore } from './application/category-use.ts';
import type { OpenComplaintStore } from './application/open-complaints.ts';
import type { ComplaintReads } from './application/complaint-reads.ts';
import type { ComplaintStore } from './application/complaint-store.ts';
import type { EmailReads } from './application/email-reads.ts';
import type { EventHistory } from './application/event-history.ts';
import type { Moderation } from './application/moderation.ts';
import type { Reopening } from './application/reopening.ts';
import type { StaffActions } from './application/staff-actions.ts';
import type { StaffReads } from './application/staff-reads.ts';
import type { Submissions } from './application/submissions.ts';

@Module({})
class ComplaintModule {}

export interface ComplaintAppOptions {
  readonly submissions: Submissions;
  readonly reads: ComplaintReads;
  readonly reopening: Reopening;
  readonly moderation: Moderation;
  readonly staffReads: StaffReads;
  readonly staffActions: StaffActions;
  readonly emailReads: EmailReads;
  readonly categoryUse: CategoryUseStore;
  readonly openComplaints: OpenComplaintStore;
  readonly eventHistory: EventHistory;
  readonly store: ComplaintStore;
  readonly access: AccessOptions;
}

export async function createComplaintApp(options: ComplaintAppOptions): Promise<INestApplication> {
  const app = await NestFactory.create(
    {
      module: ComplaintModule,
      controllers: [
        ComplaintsController,
        StaffComplaintsController,
        ModerationController,
        InternalController,
        CategoryUseController,
        OpenComplaintsController,
        EventHistoryController,
        HealthController,
      ],
      providers: [
        { provide: SUBMISSIONS, useValue: options.submissions },
        { provide: READS, useValue: options.reads },
        { provide: REOPENING, useValue: options.reopening },
        { provide: MODERATION, useValue: options.moderation },
        { provide: STAFF_READS, useValue: options.staffReads },
        { provide: STAFF_ACTIONS, useValue: options.staffActions },
        { provide: EMAIL_READS, useValue: options.emailReads },
        { provide: CATEGORY_USE, useValue: options.categoryUse },
        { provide: OPEN_COMPLAINTS, useValue: options.openComplaints },
        { provide: EVENT_HISTORY, useValue: options.eventHistory },
        { provide: COMPLAINT_STORE, useValue: options.store },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('complaint-service'));
  app.useGlobalGuards(new AccessGuard(options.access));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
