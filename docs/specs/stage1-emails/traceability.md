# Traceability: stage1-emails

Made on 2026-12-26 from the criterion IDs in the test lines that this slice adds. IDs of other slices are left out. Results: the full regression of 2026-12-25 and the acceptance round, see `reviews/acceptance.stage1-emails.md`. Acceptance testers checked AC-01 to AC-09 by hand; AC-10 was also checked with a real upgrade from `475f306` and a rollback.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P2 | NOT-01, NOT-06, D-03, D-05, D-15 | `services/complaint-service/test/integration/service/notification-recipients.spec.ts`, `services/notification-service/src/domain/complaint-templates.spec.ts`, `services/notification-service/test/integration/complaint-emails.spec.ts`, `tests/api/src/complaint-emails.spec.ts` |
| AC-02 | P1 | NOT-02, NOT-06, HIS-07, D-03, D-05, D-11, D-14, D-15 | `services/complaint-service/test/integration/service/notification-recipients.spec.ts`, `services/notification-service/test/contract/complaint.consumer.spec.ts`, `services/notification-service/test/integration/complaint-emails.spec.ts`, `tests/api/src/complaint-emails.spec.ts` |
| AC-03 | P1 | NOT-03, NOT-06, HIS-07, D-03, D-05, D-15 | `services/complaint-service/test/integration/service/notification-recipients.spec.ts`, `services/notification-service/src/domain/complaint-notice.spec.ts`, `services/notification-service/src/domain/complaint-templates.spec.ts`, `services/notification-service/test/contract/complaint.consumer.spec.ts`, `services/notification-service/test/integration/complaint-emails.spec.ts`, `tests/api/src/complaint-emails.spec.ts` |
| AC-04 | P2 | NOT-08, D-10 | `services/identity-service/test/integration/contact.spec.ts`, `services/notification-service/test/integration/complaint-emails.spec.ts` |
| AC-05 | P1 | CMP-06, PRV-07, NOT-02, D-06, D-07, D-13 | `services/complaint-service/test/integration/service/notification-recipients.spec.ts`, `services/identity-service/test/integration/contact.spec.ts`, `services/notification-service/test/contract/complaint.consumer.spec.ts`, `services/notification-service/test/integration/complaint-state.spec.ts` |
| AC-06 | P2 | NOT-02, LIF-09, D-04, D-11 | `services/complaint-service/test/integration/service/notification-recipients.spec.ts`, `services/notification-service/test/contract/complaint.consumer.spec.ts`, `services/notification-service/test/integration/complaint-state.spec.ts` |
| AC-07 | P1 | NOT-07, NFR-06, invariant 6 | `services/complaint-service/test/integration/service/broker-outage.spec.ts`, `services/notification-service/test/integration/complaint-retry.spec.ts` |
| AC-08 | P2 | NOT-07, D-14 | `services/notification-service/test/integration/complaint-retry.spec.ts` |
| AC-09 | P2 | D-16 | `services/notification-service/test/integration/complaint-isolation.spec.ts` |
| AC-10 | P2 | NOT-05, NOT-07, D-12, D-17, spec 5.5 | `services/complaint-service/test/integration/service/broker-outage.spec.ts`, `services/identity-service/test/integration/complaint-queue.spec.ts`, `services/notification-service/test/integration/migration.spec.ts` |
| AC-NFR-01 | P1 | PRV-07, PRV-01, invariant 8, D-06 | `services/notification-service/test/integration/complaint-erasure.spec.ts`, `tests/api/src/log-scan.spec.ts` |
| AC-NFR-02 | P1 | invariant 4, D-01, spec 5.3 | `services/complaint-service/src/settings.spec.ts`, `services/complaint-service/test/integration/service/notification-recipients.spec.ts`, `services/identity-service/test/integration/contact.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |

Without a criterion: the help sentences (NOT-02, NOT-03) in `scripts/help.spec.mjs`; NOT-05 (emails about access decisions) was built in step 1 and is covered here by AC-10. The time limits of AC-01 to AC-03 and AC-07 were checked by the testers, the part of AC-09 with 200 followers by `tests/perf/complaint-emails.mjs`.

## Not verified

Real mail programs; a native reader's view of the Ukrainian texts; more than 200 followers; two instances under load; long or URL-like object names seen in a mail program.
