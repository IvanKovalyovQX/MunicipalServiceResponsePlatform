# Traceability: stage1-deadline

Made on 2026-12-26 from the criterion IDs in the test titles and the layer map of `test-plan.md`. Results: the full regression of 2026-12-26 and the acceptance round, see `reviews/acceptance.stage1-deadline.md`. Testers checked AC-01, AC-02, AC-04, AC-07 to AC-10 by hand; the 10,000 complaints of AC-NFR-02 were measured by the performance pass.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | SLA-01, SLA-02, D-01, D-02, D-09, D-10 | `services/complaint-service/src/domain/transitions.spec.ts`, `services/complaint-service/test/integration/service/overdue/job.spec.ts` |
| AC-02 | P1 | SLA-02, SLA-03, D-05, D-07 | `services/complaint-service/test/integration/service/overdue/upgrade-rows.spec.ts` |
| AC-03 | P2 | SLA-02, LIF-10, D-08, invariant 6, invariant 8 | `services/complaint-service/src/application/change-event.spec.ts`, `packages/contracts/src/events.spec.ts`, `services/complaint-service/test/integration/service/overdue/races.spec.ts` |
| AC-04 | P1 | D-01, LIF-05, LIF-08, LIF-10 | `services/complaint-service/src/domain/transitions.spec.ts`, `services/complaint-service/test/integration/service/overdue/races.spec.ts` |
| AC-05 | P2 | LIF-08, STF-06, D-02, D-09, D-10 | `services/complaint-service/test/integration/service/overdue/races.spec.ts` |
| AC-06 | P2 | D-06, D-13 | `services/complaint-service/src/application/mark-overdue.spec.ts`, `services/complaint-service/test/integration/service/overdue/failures.spec.ts` |
| AC-07 | P2 | PRT-02, SLA-03, D-11, D-12 | `services/complaint-service/test/integration/service/overdue/order.spec.ts`, `tests/api/src/complaint-overdue.spec.ts` |
| AC-08 | P2 | SLA-03, D-02, D-04 | `packages/ui/src/complaints/dates.spec.ts`, `apps/service-portal/src/complaints/complaints.stories.tsx`, `apps/service-portal/src/complaints/complaint-card.stories.tsx`, `services/complaint-service/test/integration/service/overdue/races.spec.ts` |
| AC-09 | P1 | PRV-01, D-03, D-14 | `tests/api/src/complaint-overdue.spec.ts` |
| AC-10 | P2 | SLA-04, PRT-02, D-02, D-10 | `services/complaint-service/src/domain/transitions.spec.ts`, `services/complaint-service/test/integration/service/overdue/reopen.spec.ts` |
| AC-NFR-01 | P2 | SLA-02, D-05 | `services/complaint-service/src/settings.spec.ts` |
| AC-NFR-02 | P2 | SLA-02, D-06, D-07, D-09 | `services/complaint-service/src/application/mark-overdue.spec.ts`, `services/complaint-service/test/integration/faults/overdue-stop.spec.ts` |

The stories of AC-08 and the cases of `events.spec.ts` carry no criterion ID in their titles. Default of `COMPLAINT_OVERDUE_SECONDS` in `.env.example`: `scripts/env-file.spec.mjs`.

## Not verified

Two instances of the service under load; a slow database near the 5 s statement timeout; the delay of emails behind a large backlog of events after a broker outage (estimated at about 10 s for 10,000); a larger or cold table when the index is built; production hardware.
