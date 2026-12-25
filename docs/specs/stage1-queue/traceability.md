# Traceability: stage1-queue

Made on 2026-12-25 from the criterion IDs in the test lines that commit `8c279c4` added. Tests of earlier steps that use the same number for another criterion are left out. Results: all suites pass on the committed code; acceptance in `reviews/acceptance.stage1-queue.md`. AC-46 and AC-47 were also checked with a real upgrade from the previous commit, and AC-62 (no timer refreshes a list) by watching.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | ROLE-02, D-02 | `services/api-gateway/src/app.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `tests/api/src/staff-complaints-access.spec.ts` |
| AC-02 | P1 | ROLE-01, ROLE-02, B-5 | `services/complaint-service/test/integration/service/staff/take.spec.ts`, `tests/api/src/permissions/permissions.spec.ts`, `tests/api/src/staff-unrouted.spec.ts` |
| AC-03 | P1 | ROLE-02, ROLE-03, T-8 | `services/complaint-service/src/domain/staff-access.spec.ts`, `services/complaint-service/test/integration/service/staff/card.spec.ts`, `tests/api/src/permissions/permissions.spec.ts`, `tests/api/src/staff-complaints-access.spec.ts`, `tests/api/src/staff-unrouted.spec.ts` |
| AC-04 | P1 | D-04, ROLE-05 | `services/complaint-service/test/integration/service/staff/release.spec.ts` |
| AC-05 | P2 | ROLE-02 | `services/api-gateway/src/app.spec.ts`, `services/complaint-service/test/integration/service/staff/take.spec.ts`, `tests/api/src/staff-complaints-access.spec.ts` |
| AC-06 | P1 | PRT-01, B-5 | `services/complaint-service/src/domain/staff-access.spec.ts`, `services/complaint-service/test/integration/service/staff/list-scope.spec.ts`, `tests/api/src/staff-complaints-access.spec.ts` |
| AC-07 | P1 | PRT-02, B-2 | `services/complaint-service/test/integration/service/staff/list-order.spec.ts` |
| AC-08 | P1 | PRT-01, B-1 | `services/complaint-service/src/domain/local-day.spec.ts`, `services/complaint-service/test/integration/service/staff/list-filters.spec.ts` |
| AC-09 | P2 | PRT-01 | `services/complaint-service/src/domain/local-day.spec.ts`, `services/complaint-service/src/domain/staff-cursor.spec.ts`, `services/complaint-service/test/integration/service/staff/list-input.spec.ts`, `services/complaint-service/test/integration/service/staff/list-order.spec.ts` |
| AC-10 | P1 | LIF-02, B-3 | `services/complaint-service/test/integration/service/staff/list-scope.spec.ts` |
| AC-11 | P1 | PRT-03, PRV-03, B-6 | `services/complaint-service/test/integration/service/staff/card.spec.ts` |
| AC-12 | P1 | LIF-10, D-08 | `services/complaint-service/test/integration/service/staff/card.spec.ts`, `tests/api/src/staff-history.spec.ts` |
| AC-13 | P2 | NFR-06, D-08 | `services/complaint-service/test/integration/service/staff/card-degraded.spec.ts` |
| AC-14 | P1 | LIF-03, LIF-10 | `services/complaint-service/test/integration/service/staff/take.spec.ts` |
| AC-15 | P1 | LIF-04 | `services/complaint-service/test/integration/service/staff/races-take.spec.ts`, `tests/api/src/staff-actions.spec.ts` |
| AC-16 | P1 | CMP-09 (staff actions), DF-01 | `services/complaint-service/src/domain/repeat.spec.ts`, `services/complaint-service/test/integration/service/staff/repeats-actions.spec.ts` |
| AC-17 | P1 | LIF-04, DF-01 | `services/complaint-service/src/domain/repeat.spec.ts`, `services/complaint-service/test/integration/service/staff/repeats-actions.spec.ts` |
| AC-18 | P1 | LIF-03, D-02 | `services/complaint-service/src/domain/transitions.spec.ts`, `services/complaint-service/test/integration/service/staff/release.spec.ts` |
| AC-19 | P1 | LIF-03, LIF-07 | `services/complaint-service/test/integration/service/staff/release.spec.ts` |
| AC-20 | P1 | LIF-08, B-10, B-11 | `services/complaint-service/test/integration/service/staff/transfer.spec.ts`, `tests/api/src/staff-actions.spec.ts` |
| AC-21 | P2 | LIF-08, B-11 | `services/complaint-service/test/integration/service/staff/transfer.spec.ts` |
| AC-22 | P1 | LIF-08, D-03 | `services/catalog-service/test/integration/submission-rules.spec.ts`, `services/complaint-service/test/integration/service/staff/transfer-refusals.spec.ts` |
| AC-23 | P2 | B-10 | `services/complaint-service/test/integration/service/staff/transfer.spec.ts` |
| AC-24 | P1 | LIF-02, D-03 | `services/complaint-service/src/domain/transitions.spec.ts`, `services/complaint-service/test/integration/service/staff/transfer.spec.ts`, `tests/api/src/staff-unrouted.spec.ts` |
| AC-25 | P1 | LIF-07, B-7, HIS-06, HIS-07 | `services/complaint-service/test/integration/service/staff/reject.spec.ts` |
| AC-26 | P1 | LIF-07, invariant 9 | `services/catalog-service/test/integration/rejection-reasons.spec.ts`, `services/complaint-service/test/integration/service/staff/reject.spec.ts` |
| AC-27 | P2 | D-04 | `services/complaint-service/test/integration/service/staff/transfer.spec.ts` |
| AC-28 | P1 | LIF-05, LIF-06, PRV-06, HIS-02, HIS-04 | `services/complaint-service/test/integration/service/staff/close-refusals.spec.ts`, `tests/api/src/staff-close.spec.ts` |
| AC-29 | P1 | LIF-06, invariant 1, B-13 | `services/complaint-service/test/integration/service/staff/close-refusals.spec.ts`, `tests/api/src/staff-close.spec.ts` |
| AC-30 | P1 | ROLE-02, CMP-03 | `services/complaint-service/test/integration/service/staff/close-refusals.spec.ts`, `tests/api/src/staff-close.spec.ts` |
| AC-31 | P1 | CMP-09, DF-01 | `services/complaint-service/test/integration/faults/close-repeats.spec.ts` |
| AC-32 | P1 | LIF-06 | `services/complaint-service/test/integration/faults/close-crash.spec.ts` |
| AC-33 | P1 | invariant 1 | `services/complaint-service/test/integration/faults/close-release-job.spec.ts` |
| AC-34 | P1 | invariant 1 | `services/complaint-service/test/integration/faults/close-release-job.spec.ts` |
| AC-35 | P1 | invariant 1 | `services/complaint-service/test/integration/faults/close-release-job.spec.ts` |
| AC-36 | P1 | LIF-04 | `services/complaint-service/test/integration/faults/close-late-attach.spec.ts` |
| AC-37 | P2 | NFR-06, invariant 9 | `services/complaint-service/test/integration/faults/close-outages.spec.ts` |
| AC-38 | P1 | STF-06, D-02 | `services/complaint-service/test/integration/service/staff/staff-access.spec.ts`, `services/identity-service/test/integration/staff-access-event.spec.ts`, `tests/api/src/staff-access-change.spec.ts` |
| AC-39 | P1 | STF-06, D-02 | `services/complaint-service/src/domain/staff-access.spec.ts`, `services/complaint-service/test/integration/service/staff/staff-access.spec.ts`, `services/identity-service/test/integration/staff-access-event.spec.ts`, `tests/api/src/staff-access-change.spec.ts` |
| AC-40 | P2 | D-02 | `services/complaint-service/src/domain/staff-access.spec.ts`, `services/complaint-service/test/integration/service/staff/staff-access.spec.ts`, `services/identity-service/test/integration/staff-access-event.spec.ts` |
| AC-41 | P1 | STF-06 | `services/complaint-service/test/integration/service/staff/races-access.spec.ts`, `tests/api/src/staff-access-change.spec.ts` |
| AC-42 | P1 | STF-06 | `services/complaint-service/test/integration/service/staff/staff-access-order.spec.ts` |
| AC-43 | P1 | STF-06 | `services/complaint-service/test/integration/service/staff/staff-access-order.spec.ts` |
| AC-44 | P1 | ROLE-02, STF-06 | `services/complaint-service/test/integration/faults/close-late-attach.spec.ts`, `services/complaint-service/test/integration/service/staff/staff-access.spec.ts`, `services/identity-service/test/integration/staff-access-event.spec.ts` |
| AC-45 | P1 | B-21 | `services/catalog-service/test/integration/rejection-reasons.spec.ts`, `services/catalog-service/test/integration/submission-rules.spec.ts`, `services/complaint-service/test/integration/service/staff/city-off.spec.ts` |
| AC-46 | P1 | DOC-05, spec 5.4 | `scripts/env-file.spec.mjs`, `services/complaint-service/test/integration/service/staff/upgrade-rows.spec.ts` |
| AC-47 | P1 | STF-06, T-6 | `services/complaint-service/test/integration/service/first-start.spec.ts`, `services/identity-service/test/integration/staff-queue.spec.ts` |
| AC-48 | P1 | ROLE-01, ROLE-02 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/complaints-pages.stories.tsx`, `apps/service-portal/src/complaints/complaints.stories.tsx` |
| AC-49 | P1 | PRT-01, PRT-02, SLA-03 | `apps/service-portal/src/complaints/complaints.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts`, `packages/ui/src/complaints/paged.spec.ts` |
| AC-50 | P2 | PRT-01 | `apps/service-portal/src/complaints/complaints.stories.tsx`, `apps/service-portal/src/complaints/filters.spec.ts`, `apps/service-portal/test/contract/complaints.spec.ts` |
| AC-51 | P2 | NFR-06 | `apps/service-portal/src/complaints/complaints.stories.tsx`, `apps/service-portal/src/complaints/filters.spec.ts`, `packages/ui/src/complaints/paged.spec.ts` |
| AC-52 | P1 | PRT-03 | `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts`, `tests/e2e/src/resolve-complaint.spec.ts` |
| AC-53 | P1 | ROLE-01, D-04 | `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `services/complaint-service/src/domain/staff-access.spec.ts` |
| AC-54 | P1 | LIF-04, B-12 | `apps/service-portal/src/complaints/complaint-actions.stories.tsx` |
| AC-55 | P1 | B-12 | `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts`, `services/catalog-service/test/integration/submission-rules.spec.ts` |
| AC-56 | P1 | LIF-07, B-7, B-9 | `apps/service-portal/src/complaints/action-form.spec.ts`, `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts` |
| AC-57 | P1 | LIF-08, D-03 | `apps/service-portal/src/complaints/action-form.spec.ts`, `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts` |
| AC-58 | P1 | LIF-05, B-13 | `apps/service-portal/src/complaints/action-form.spec.ts`, `apps/service-portal/src/complaints/complaint-close.stories.tsx`, `apps/service-portal/test/contract/complaints.spec.ts`, `tests/e2e/src/resolve-complaint.spec.ts` |
| AC-59 | P2 | CMP-04, CMP-11 | `apps/service-portal/src/complaints/complaint-close.stories.tsx`, `apps/service-portal/src/work.spec.ts`, `apps/service-portal/test/contract/complaints.spec.ts`, `packages/ui/src/complaints/file-check.spec.ts` |
| AC-60 | P1 | CMP-09, DF-01 | `apps/service-portal/src/complaints/action-form.spec.ts`, `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/src/complaints/complaint-close.stories.tsx` |
| AC-61 | P1 | B-12, DF-03 | `apps/service-portal/src/complaints-pages.stories.tsx`, `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/src/complaints/complaint-drafts.stories.tsx`, `apps/service-portal/src/work.spec.ts` |
| AC-62 | P2 | T-13, DF-04 | `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/src/complaints/complaint-close.stories.tsx`, `apps/service-portal/src/complaints/complaints.stories.tsx`, `packages/ui/src/complaints/draft-files.spec.ts` |
| AC-63 | P2 | DOC-02, DOC-03, DOC-05 | `apps/service-portal/src/access.spec.ts`, `scripts/help.spec.mjs` |
| AC-64 | P1 | PRV-07, spec 5.2 | `services/complaint-service/test/integration/faults/deletion-staff-actions.spec.ts`, `tests/api/src/complaint-deletion.spec.ts` |
| AC-65 | P1 | D-08, ROLE-02 | `services/identity-service/test/integration/staff-names.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |
| AC-66 | P1 | ROLE-02, LIF-04 | `services/complaint-service/test/integration/service/staff/races-transfer.spec.ts` |
| AC-67 | P1 | LIF-10, STF-06, invariant 6 | `services/complaint-service/test/integration/service/staff/save-failure-actions.spec.ts` |
| AC-68 | P1 | B-8, D-10 | `services/complaint-service/src/domain/comment.spec.ts`, `services/complaint-service/test/integration/service/staff/comment-limits.spec.ts`, `tests/api/src/staff-actions.spec.ts` |
| AC-NFR-01 | P1 | NFR-04 | `tests/perf/complaint-staff-reads.mjs` |
| AC-NFR-02 | P1 | PRV-01, invariants 3 and 8 | `services/complaint-service/test/integration/faults/close-crash.spec.ts`, `tests/api/src/staff-disclosure.spec.ts` |
| AC-NFR-03 | P1 | NFR-03 | `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/src/complaints/complaint-close.stories.tsx`, `apps/service-portal/src/complaints/complaints.stories.tsx` |
| AC-NFR-04 | P1 | NFR-03 | `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/src/complaints/complaints.stories.tsx`, `packages/ui/src/complaints/story-list.spec.ts` |
| AC-NFR-05 | P2 | NFR-02 | `apps/service-portal/src/complaints/complaint-actions.stories.tsx`, `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `apps/service-portal/src/complaints/complaints.stories.tsx` |
| AC-NFR-06 | P2 | NFR-01 | `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts` |
