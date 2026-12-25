# Traceability: stage1-complaints

Made on 2026-12-25 from the criterion IDs in the test files of commit `89b97a1`. Files of earlier steps that use the same number for another criterion are left out. Results: all suites pass on the committed code; acceptance in `reviews/acceptance.stage1-complaints.md`. AC-56 and AC-57 were checked by hand. AC-30 and AC-66 are read as decided in `reviews/human-review.stage1-complaints.md`.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | CMP-02, LIF-01, SLA-01, LIF-10 | `services/complaint-service/src/domain/submit.spec.ts`, `services/complaint-service/test/integration/service/submit-input.spec.ts`, `tests/api/src/complaints.spec.ts` |
| AC-02 | P1 | CMP-02, CMP-03 | `services/complaint-service/src/domain/submit.spec.ts`, `services/complaint-service/test/integration/service/submit-input.spec.ts` |
| AC-03 | P1 | CMP-09, ROLE-02 | `services/complaint-service/test/integration/service/submit-input.spec.ts`, `tests/api/src/complaints-input.spec.ts` |
| AC-04 | P1 | CMP-02, D-02, DF-03 | `services/complaint-service/src/domain/submit.spec.ts`, `services/complaint-service/test/integration/service/processing-files.spec.ts` |
| AC-05 | P1 | CMP-02, CMP-04, D-02 | `services/complaint-service/src/domain/submit.spec.ts`, `services/complaint-service/test/integration/service/submit-refusals.spec.ts`, `tests/api/src/complaints-files.spec.ts` |
| AC-06 | P1 | ROLE-02, PRV-01 | `services/complaint-service/test/integration/service/submit-refusals.spec.ts`, `tests/api/src/complaints-files.spec.ts` |
| AC-07 | P1 | CMP-03 | `services/complaint-service/test/integration/service/submit-refusals.spec.ts`, `tests/api/src/complaints-files.spec.ts` |
| AC-08 | P1 | ADM-07, DF-02, DF-03 | `services/catalog-service/test/integration/submission-rules.spec.ts`, `services/complaint-service/test/integration/service/submit-refusals.spec.ts` |
| AC-09 | P1 | CMP-02, DF-03, D-03 | `services/complaint-service/test/integration/service/submit-refusals.spec.ts` |
| AC-10 | P1 | LIF-02, D-03 | `services/catalog-service/test/integration/submission-rules.spec.ts`, `services/complaint-service/test/integration/service/routing.spec.ts` |
| AC-11 | P2 | SLA-05, invariant 9 | `services/complaint-service/test/integration/service/routing.spec.ts` |
| AC-12 | P1 | CMP-09, DF-06, D-03 | `services/catalog-service/test/integration/submission-rules.spec.ts`, `services/complaint-service/test/integration/service/dependencies-down.spec.ts` |
| AC-13 | P2 | NFR-06 | `services/complaint-service/test/integration/service/broker-outage.spec.ts` |
| AC-14 | P1 | CMP-09, DF-04 | `services/complaint-service/src/domain/request-hash.spec.ts`, `services/complaint-service/test/integration/service/repeats.spec.ts`, `tests/api/src/complaints.spec.ts` |
| AC-15 | P1 | CMP-09, DF-04 | `services/complaint-service/src/domain/request-hash.spec.ts`, `services/complaint-service/test/integration/service/repeats.spec.ts` |
| AC-16 | P1 | CMP-09 | `services/complaint-service/test/integration/service/concurrency.spec.ts` |
| AC-17 | P1 | CMP-09, spec 4.3 | `services/complaint-service/test/integration/faults/crash-before-attach.spec.ts` |
| AC-18 | P1 | CMP-09, spec 4.3 | `services/complaint-service/test/integration/faults/crash-after-attach.spec.ts`, `services/complaint-service/test/integration/faults/late-release.spec.ts` |
| AC-19 | P1 | CMP-09, spec 4.5 | `services/complaint-service/test/integration/faults/late-attach.spec.ts` |
| AC-20 | P1 | CMP-09, invariant 6 | `services/complaint-service/test/integration/service/save-failure.spec.ts` |
| AC-21 | P1 | CMP-09, spec 4.5 | `services/complaint-service/test/integration/faults/lost-commit.spec.ts`, `tests/api/src/complaint-lost-answer.spec.ts` |
| AC-22 | P2 | CMP-09, spec 4.3 | `services/complaint-service/src/application/time-budget.spec.ts`, `services/complaint-service/test/integration/faults/time-budget.spec.ts` |
| AC-23 | P2 | CMP-09, DF-04 | `services/complaint-service/test/integration/faults/unfinished.spec.ts` |
| AC-24 | P2 | CMP-09, spec 4.5 | `services/complaint-service/test/integration/faults/late-release.spec.ts`, `services/complaint-service/test/integration/faults/unfinished.spec.ts` |
| AC-25 | P1 | CMP-09, D-02 | `services/complaint-service/test/integration/service/concurrency.spec.ts` |
| AC-26 | P1 | CMP-10, DF-05 | `services/complaint-service/test/integration/service/daily-limit.spec.ts`, `tests/api/src/complaints.spec.ts` |
| AC-27 | P1 | CMP-10, ADM-08, invariant 9 | `services/complaint-service/test/integration/service/daily-limit.spec.ts` |
| AC-28 | P1 | CMP-10 | `services/complaint-service/src/domain/local-day.spec.ts`, `services/complaint-service/test/integration/service/daily-limit.spec.ts` |
| AC-29 | P1 | PRV-01, PRV-02, HIS-01 | `tests/api/src/complaints-public.spec.ts` |
| AC-30 | P1 | PRV-02, PRV-06 | `services/complaint-service/src/domain/visibility.spec.ts`, `services/complaint-service/test/integration/service/visibility.spec.ts` |
| AC-31 | P1 | HIS-07 | `services/complaint-service/src/domain/visibility.spec.ts`, `services/complaint-service/test/integration/service/visibility.spec.ts` |
| AC-32 | P1 | HIS-02, HIS-03, HIS-04 | `services/complaint-service/src/domain/history-cursor.spec.ts`, `services/complaint-service/test/integration/service/history.spec.ts`, `tests/api/src/complaints-public.spec.ts` |
| AC-33 | P2 | HIS-01 | `services/complaint-service/src/domain/history-cursor.spec.ts`, `services/complaint-service/test/integration/service/history.spec.ts` |
| AC-34 | P2 | DF-21, ADM-05, ADM-07 | `services/complaint-service/test/integration/service/snapshots.spec.ts` |
| AC-35 | P1 | HIS-05, HIS-06, ROLE-02 | `services/complaint-service/test/integration/service/own.spec.ts` |
| AC-36 | P1 | ROLE-02, ROLE-04, PRV-01 | `services/complaint-service/test/integration/service/access.spec.ts`, `tests/api/src/complaint-access.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-37 | P2 | HIS-06, LIF-07, OI-03 | `services/complaint-service/test/integration/service/own.spec.ts` |
| AC-38 | P1 | CMP-02, D-02 | `services/complaint-service/src/domain/visibility.spec.ts`, `services/complaint-service/test/integration/service/processing-files.spec.ts` |
| AC-39 | P1 | CMP-05, D-05, DF-12 | `services/complaint-service/test/integration/service/similar.spec.ts` |
| AC-40 | P1 | CMP-06, D-05, DF-22 | `services/complaint-service/test/integration/service/subscriptions.spec.ts`, `tests/api/src/complaints-public.spec.ts` |
| AC-41 | P2 | HIS-01, OI-02 | `services/complaint-service/test/integration/service/snapshots.spec.ts` |
| AC-42 | P2 | CMP-11, D-07 | `services/catalog-service/test/integration/limits.spec.ts`, `tests/api/src/catalog-sync.spec.ts`, `tests/api/src/complaints-public.spec.ts` |
| AC-43 | P1 | CMP-11, ROLE-02 | `services/media-service/test/integration/list.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-44 | P1 | NFR-06 | `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/complaint-service/test/integration/service/reads-degraded.spec.ts` |
| AC-45 | P1 | CMP-02, spec 4.3 | `services/complaint-service/test/integration/faults/event-race.spec.ts` |
| AC-46 | P2 | spec 4.6 | `services/complaint-service/test/integration/service/media-events.spec.ts` |
| AC-47 | P1 | PRV-07, STF-06, spec 5.5 | `services/complaint-service/test/integration/service/first-start.spec.ts`, `services/identity-service/test/integration/complaint-queue.spec.ts`, `services/media-service/test/integration/complaint-queue.spec.ts` |
| AC-48 | P1 | spec 5.5, D-12 | `tests/api/src/complaint-events.spec.ts` |
| AC-49 | P1 | PRV-07, NFR-06, DF-23 | `services/complaint-service/test/integration/service/account-events.spec.ts` |
| AC-50 | P1 | PRV-07, D-04, LIF-10 | `services/complaint-service/test/integration/service/account-events.spec.ts`, `tests/api/src/complaint-deletion.spec.ts` |
| AC-51 | P1 | PRV-07, DF-04 | `services/complaint-service/test/integration/service/account-events.spec.ts` |
| AC-52 | P1 | PRV-07 | `services/complaint-service/test/integration/faults/deletion-race.spec.ts`, `tests/api/src/complaint-deletion.spec.ts` |
| AC-53 | P1 | PRV-07, invariant 6 | `services/complaint-service/test/integration/faults/deletion-offline.spec.ts`, `services/identity-service/test/integration/complaint-queue.spec.ts` |
| AC-54 | P1 | invariant 7, LIF-10 | `services/complaint-service/test/integration/service/log-rules.spec.ts` |
| AC-55 | P1 | ROLE-02, D-07 | `services/catalog-service/test/integration/limits.spec.ts`, `services/catalog-service/test/integration/submission-rules.spec.ts`, `services/complaint-service/test/integration/service/access.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |
| AC-56 | P1 | spec 5.6 | `scripts/dev-start.spec.mjs`, `scripts/env-file.spec.mjs` |
| AC-57 | P2 | spec 5.6 | No automated test names it; see the acceptance reports |
| AC-58 | P1 | CMP-01, HIS-01, HIS-02, HIS-04 | `apps/citizen-web/src/complaint-wiring.stories.tsx`, `packages/ui/src/complaints/object-complaints.stories.tsx` |
| AC-59 | P2 | CMP-01, HIS-05, DF-01 | `apps/citizen-web/src/complaint-wiring.stories.tsx`, `packages/ui/src/complaints/object-complaints.stories.tsx`, `packages/ui/src/complaints/paged.spec.ts` |
| AC-60 | P1 | AUTH-05, CMP-07, CMP-08, DF-01 | `apps/citizen-web/src/report.stories.tsx`, `tests/e2e/src/submit-complaint.spec.ts` |
| AC-61 | P1 | CMP-02, DF-02 | `packages/ui/src/complaints/complaint-form.stories.tsx`, `packages/ui/src/complaints/form-problem.spec.ts` |
| AC-62 | P1 | CMP-03, CMP-04, CMP-11 | `packages/ui/src/complaints/complaint-files.stories.tsx`, `packages/ui/src/complaints/draft-files.spec.ts`, `packages/ui/src/complaints/file-check.spec.ts`, `packages/ui/src/complaints/form-problem.spec.ts` |
| AC-63 | P1 | CMP-02, CMP-04, D-02 | `packages/ui/src/complaints/complaint-files.stories.tsx`, `packages/ui/src/complaints/draft-files.spec.ts`, `packages/ui/src/complaints/form-problem.spec.ts` |
| AC-64 | P1 | CMP-09, DF-04 | `apps/citizen-web/src/report.stories.tsx`, `apps/citizen-web/src/submit-patiently.spec.ts`, `packages/ui/src/complaints/complaint-form.stories.tsx`, `packages/ui/src/complaints/form-problem.spec.ts` |
| AC-65 | P1 | DF-05, DF-06, CMP-10, DF-02 | `apps/citizen-web/src/report.stories.tsx`, `apps/citizen-web/src/submit-patiently.spec.ts`, `packages/ui/src/complaints/form-problem.spec.ts` |
| AC-66 | P1 | CMP-04, spec 4.10 | `apps/citizen-web/src/report-draft.spec.ts`, `apps/citizen-web/src/report.stories.tsx`, `apps/citizen-web/src/submit-patiently.spec.ts`, `packages/ui/src/complaints/complaint-form.stories.tsx`, `packages/ui/src/complaints/draft-files.spec.ts`, `tests/e2e/src/submit-complaint.spec.ts` |
| AC-67 | P2 | DF-25, OI-04 | `apps/citizen-web/src/report-draft.spec.ts`, `apps/citizen-web/src/report.stories.tsx`, `packages/ui/src/complaints/form-problem.spec.ts` |
| AC-68 | P2 | CMP-11, DF-11 | `apps/citizen-web/src/report.stories.tsx`, `packages/ui/src/complaints/complaint-files.stories.tsx`, `packages/ui/src/complaints/draft-files.spec.ts` |
| AC-69 | P1 | CMP-05, CMP-06, DF-12 | `packages/ui/src/complaints/complaint-form.stories.tsx` |
| AC-70 | P1 | HIS-06, CMP-02 | `apps/citizen-web/src/my-complaints.stories.tsx` |
| AC-71 | P1 | PRV-01, PRV-02, NOT-06, D-06 | `apps/citizen-web/src/complaint-page.stories.tsx`, `apps/citizen-web/src/complaint-wiring.stories.tsx` |
| AC-72 | P2 | PRV-07, D-04 | `apps/citizen-web/src/account.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts` |
| AC-73 | P2 | NFR-01 | `packages/i18n/src/complaint-texts.spec.ts`, `packages/ui/src/complaints/dates.spec.ts` |
| AC-74 | P2 | TESTING 5 | `packages/ui/src/complaints/complaint-form.stories.tsx`, `packages/ui/src/complaints/story-list.spec.ts` |
| AC-NFR-01 | P1 | PRV-07, invariant 8 | `services/complaint-service/test/integration/faults/crash-after-attach.spec.ts`, `tests/api/src/log-scan.spec.ts` |
| AC-NFR-02 | P1 | PRV-01, PRV-02, invariant 3 | `packages/contracts/src/public-answers.spec.ts`, `services/complaint-service/test/integration/contract.ts`, `tests/api/src/complaints-public.spec.ts` |
| AC-NFR-03 | P2 | NFR-04, OI-07 | `tests/perf/complaint-reads.mjs` |
| AC-NFR-04 | P2 | CMP-09 | `tests/perf/complaint-submit.mjs` |
| AC-NFR-05 | P1 | NFR-03 | `apps/citizen-web/src/complaint-wiring.stories.tsx`, `apps/citizen-web/src/report.stories.tsx`, `packages/ui/src/complaints/complaint-files.stories.tsx`, `packages/ui/src/complaints/object-complaints.stories.tsx`, `tests/e2e/src/submit-complaint.spec.ts` |
| AC-NFR-06 | P2 | NFR-02 | `apps/citizen-web/src/my-complaints.stories.tsx` |
