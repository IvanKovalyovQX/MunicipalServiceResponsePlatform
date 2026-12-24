# Traceability: stage1-sign-in

Made from the criterion IDs in test files on 2026-12-24. Results: all suites pass on the accepted build; acceptance in `reviews/acceptance.stage1-sign-in.md`. A criterion without a test was checked at acceptance.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | AUTH-01, AUTH-02, NOT-08 | `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/registration.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-02 | P1 | AUTH-01, DF-01 | `apps/citizen-web/src/registration.stories.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `packages/ui/src/app/problem-text.spec.ts`, `packages/ui/src/app/use-form.spec.ts`, `packages/ui/src/app/validation.spec.ts`, `services/identity-service/src/domain/password-policy.spec.ts`, `services/identity-service/test/integration/registration.spec.ts` |
| AC-03 | P1 | AUTH-02, DF-06 | `apps/citizen-web/src/registration.stories.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/registration.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-04 | P1 | AUTH-02, DF-06 | `apps/citizen-web/src/registration.stories.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/src/domain/one-time-link.spec.ts`, `services/identity-service/test/integration/registration.spec.ts` |
| AC-05 | P1 | AUTH-02, DF-06 | `services/identity-service/test/integration/registration.spec.ts` |
| AC-06 | P1 | AUTH-02, AUTH-03, DF-05 | `apps/citizen-web/src/sign-in.stories.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/registration.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-07 | P1 | AUTH-03, DF-08 | `services/identity-service/test/integration/registration.spec.ts` |
| AC-08 | P1 | AUTH-02, DF-09 | `services/identity-service/test/integration/registration.spec.ts` |
| AC-09 | P1 | AUTH-01, DF-08 | `apps/citizen-web/test/contract/account.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-10 | P1 | AUTH-01, DF-03 | `services/identity-service/src/domain/session-policy.spec.ts`, `services/identity-service/test/integration/registration.spec.ts` |
| AC-11 | P1 | AUTH-01, ROLE-02 | `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/registration.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-86 | P1 | AUTH-02, DF-32, DF-10, D-07 | `services/identity-service/test/integration/rate-limit.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts` |
| AC-12 | P1 | AUTH-03 | `apps/citizen-web/src/account.stories.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-13 | P1 | AUTH-03, DF-04 | `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts` |
| AC-14 | P1 | AUTH-03, DF-06 | `apps/citizen-web/src/account.stories.tsx`, `services/identity-service/src/domain/one-time-link.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts` |
| AC-15 | P2 | AUTH-03, DF-01 | `services/identity-service/test/integration/recovery.spec.ts` |
| AC-16 | P2 | AUTH-03, DF-10, DF-11 | `services/identity-service/test/integration/google.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts` |
| AC-17 | P1 | AUTH-01 | `services/identity-service/src/domain/google-linking.spec.ts`, `services/identity-service/test/integration/google.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-18 | P1 | AUTH-06 | `services/identity-service/src/domain/google-linking.spec.ts`, `services/identity-service/test/integration/google.spec.ts` |
| AC-19 | P1 | AUTH-06, DF-12 | `services/identity-service/src/domain/google-linking.spec.ts`, `services/identity-service/test/integration/google.spec.ts` |
| AC-20 | P1 | AUTH-06 | `services/identity-service/src/domain/google-linking.spec.ts`, `services/identity-service/test/integration/google.spec.ts` |
| AC-21 | P2 | AUTH-01 | `apps/citizen-web/src/account-pages.spec.tsx`, `services/identity-service/test/integration/google.spec.ts` |
| AC-22 | P2 | AUTH-01, DF-30 | `apps/citizen-web/src/sign-in.stories.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/google.spec.ts`, `services/identity-service/test/integration/start.spec.ts` |
| AC-23 | P2 | AUTH-04 | `apps/citizen-web/src/sign-in.stories.tsx`, `tests/api/src/resident.spec.ts` |
| AC-24 | P1 | AUTH-05, DF-27 | `apps/citizen-web/src/return-path.spec.ts`, `services/identity-service/src/domain/return-path.spec.ts`, `tests/e2e/src/sign-in.spec.ts` |
| AC-25 | P2 | AUTH-05, DF-27 | `apps/citizen-web/src/registration.stories.tsx`, `apps/citizen-web/src/return-path.spec.ts`, `tests/e2e/src/sign-in.spec.ts` |
| AC-26 | P1 | AUTH-05, DF-27 | `apps/citizen-web/src/return-path.spec.ts`, `services/identity-service/src/domain/return-path.spec.ts` |
| AC-27 | P1 | PRV-07, DF-13 | `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/test/integration/account-deletion.spec.ts`, `services/identity-service/test/integration/google.spec.ts`, `tests/api/src/resident.spec.ts` |
| AC-28 | P2 | PRV-07, DF-13 | `services/identity-service/test/integration/account-deletion.spec.ts`, `services/identity-service/test/integration/google.spec.ts` |
| AC-29 | P1 | PRV-07, DF-13 | `apps/citizen-web/src/account-pages.spec.tsx`, `apps/citizen-web/test/contract/account.spec.ts`, `services/identity-service/src/domain/session-policy.spec.ts`, `services/identity-service/test/integration/account-deletion.spec.ts` |
| AC-30 | P2 | PRV-07 | `apps/citizen-web/src/account.stories.tsx` |
| AC-83 | P1 | PRV-07, DF-13 | `services/identity-service/test/integration/account-deletion.spec.ts`, `services/notification-service/test/integration/cancelled-link.spec.ts` |
| AC-31 | P1 | STF-01, ROLE-03, D-01, D-02 | `apps/service-portal/src/screens/request-access.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/domain/units.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-32 | P2 | STF-01 | `apps/service-portal/src/assignment.spec.ts`, `apps/service-portal/src/screens/request-access.stories.tsx`, `packages/ui/src/app/validation.spec.ts`, `services/identity-service/src/domain/access-request.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-33 | P1 | STF-02, STF-04 | `services/identity-service/test/integration/access-requests.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-34 | P1 | STF-02, DF-08, DF-17 | `services/identity-service/test/integration/access-requests.spec.ts` |
| AC-35 | P1 | STF-03 | `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/access-requests.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-36 | P2 | STF-03, NOT-05, DF-17 | `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/access-requests.spec.ts`, `services/notification-service/src/domain/templates.spec.ts`, `services/notification-service/test/contract/events.consumer.spec.ts`, `services/notification-service/test/contract/identity.consumer.spec.ts`, `services/notification-service/test/integration/decision-email.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-37 | P2 | STF-03, DF-17 | `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/access-requests.spec.ts` |
| AC-38 | P1 | STF-03, ROLE-02, DF-15 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/access-requests.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-39 | P1 | STF-03, DF-16 | `apps/service-portal/src/assignment.spec.ts`, `apps/service-portal/src/screens/home.stories.tsx`, `apps/service-portal/src/screens/requests.stories.tsx`, `services/identity-service/src/domain/role-rules.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-40 | P2 | STF-03, ROLE-03, DF-15 | `services/identity-service/src/domain/role-rules.spec.ts` |
| AC-41 | P1 | NOT-05, D-03, STF-05 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/domain/one-time-link.spec.ts` |
| AC-42 | P1 | D-03, DF-06 | `apps/service-portal/src/screens/sign-in.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/domain/one-time-link.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts` |
| AC-43 | P1 | STF-04 | `services/api-gateway/src/app.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-44 | P1 | STF-05 | `apps/service-portal/src/screens/sign-in.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/infrastructure/crypto.spec.ts`, `tests/e2e/src/sign-in.spec.ts` |
| AC-45 | P2 | STF-05, DF-20 | `services/identity-service/test/integration/two-factor.spec.ts` |
| AC-46 | P1 | STF-04, DF-03 | `apps/service-portal/src/screens/home.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/infrastructure/crypto.spec.ts`, `services/identity-service/test/integration/two-factor.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-47 | P1 | STF-04, DF-20 | `services/identity-service/test/integration/two-factor.spec.ts` |
| AC-48 | P1 | STF-05 | `apps/service-portal/src/screens/sign-in.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/two-factor.spec.ts` |
| AC-49 | P1 | STF-04, DF-21 | `apps/service-portal/src/screens/sign-in.stories.tsx`, `services/identity-service/test/integration/two-factor.spec.ts` |
| AC-50 | P2 | STF-04, DF-21 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/domain/challenge.spec.ts` |
| AC-51 | P1 | STF-04, DF-03 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/src/domain/session-policy.spec.ts` |
| AC-52 | P1 | STF-04, DF-03 | `services/identity-service/src/domain/session-policy.spec.ts` |
| AC-53 | P2 | STF-04, DF-06 | `services/identity-service/src/domain/one-time-link.spec.ts`, `services/identity-service/test/integration/recovery.spec.ts` |
| AC-88 | P1 | STF-04, NFR-03, DF-03, DF-33 | `apps/service-portal/src/screens/session-warning.stories.tsx`, `apps/service-portal/src/session-clock.spec.ts`, `apps/service-portal/src/session.spec.ts`, `services/identity-service/src/domain/session-policy.spec.ts`, `services/identity-service/test/integration/two-factor.spec.ts` |
| AC-89 | P2 | STF-04, DF-03, DF-33 | `apps/service-portal/src/screens/session-warning.stories.tsx`, `apps/service-portal/src/session-clock.spec.ts`, `apps/service-portal/src/session.spec.ts`, `services/identity-service/src/domain/session-policy.spec.ts`, `services/identity-service/test/integration/two-factor.spec.ts` |
| AC-54 | P1 | STF-06, D-04, D-05 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/staff-admin.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-55 | P2 | STF-06, DF-18 | `services/identity-service/test/integration/staff-admin.spec.ts` |
| AC-56 | P1 | STF-06, D-04 | `services/identity-service/test/integration/staff-admin.spec.ts` |
| AC-57 | P1 | D-04, DF-22 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/staff-admin.spec.ts` |
| AC-58 | P1 | D-04, STF-03, ROLE-01, DF-18 | `apps/service-portal/src/assignment.spec.ts`, `apps/service-portal/src/screens/staff.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/staff-admin.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-59 | P1 | D-04, ROLE-02 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/staff-admin.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-60 | P1 | D-04 | `apps/service-portal/src/screens/staff.stories.tsx`, `services/identity-service/test/integration/staff-admin.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-61 | P1 | D-04, STF-08, DF-23 | `services/identity-service/test/integration/last-admin.spec.ts` |
| AC-84 | P1 | STF-03, STF-06, D-04 | `services/identity-service/test/integration/staff-admin.spec.ts` |
| AC-85 | P1 | STF-04, STF-06, D-04, DF-22 | `services/identity-service/test/integration/staff-admin.spec.ts` |
| AC-62 | P1 | ROLE-02 | `services/api-gateway/src/app.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-63 | P1 | ROLE-01 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/screens/home.stories.tsx` |
| AC-64 | P1 | ROLE-04, DF-14 | `tests/api/src/separation.spec.ts` |
| AC-65 | P1 | ROLE-04 | `apps/service-portal/test/contract/consumer.spec.ts`, `services/api-gateway/src/app.spec.ts`, `tests/api/src/separation.spec.ts` |
| AC-66 | P1 | STF-08, DF-23 | `services/identity-service/test/integration/admin-cli.spec.ts` |
| AC-67 | P1 | STF-08, DF-23 | `services/identity-service/test/integration/admin-cli.spec.ts` |
| AC-68 | P2 | STF-08, DF-01 | `services/identity-service/test/integration/admin-cli.spec.ts` |
| AC-80 | P1 | STF-04, STF-05, STF-08, DF-31 (proposed) | `services/identity-service/test/integration/admin-cli.spec.ts` |
| AC-81 | P2 | STF-08, DF-31 (proposed) | `services/identity-service/test/integration/admin-cli.spec.ts` |
| AC-69 | P1 | AUTH-01, D-07 | `apps/citizen-web/test/contract/account.spec.ts`, `packages/ui/src/app/problem-text.spec.ts`, `services/identity-service/test/integration/rate-limit.spec.ts` |
| AC-70 | P2 | AUTH-01, D-07 | `services/identity-service/test/integration/rate-limit.spec.ts` |
| AC-71 | P1 | AUTH-03, D-07 | `services/identity-service/test/integration/rate-limit.spec.ts` |
| AC-72 | P1 | STF-04, AUTH-01, D-07 | `services/api-gateway/test/integration/client-address.spec.ts`, `services/identity-service/test/integration/rate-limit.spec.ts` |
| AC-73 | P2 | AUTH-02, AUTH-03, DF-24 | `services/identity-service/test/integration/rate-limit.spec.ts` |
| AC-82 | P1 | AUTH-02, AUTH-03, STF-01, DF-24 | `services/identity-service/test/integration/rate-limit.spec.ts` |
| AC-74 | P1 | NOT-07 | `services/notification-service/src/domain/delivery.spec.ts`, `services/notification-service/test/integration/retry.spec.ts` |
| AC-75 | P2 | NOT-07 | `services/identity-service/test/integration/outages.spec.ts`, `services/notification-service/test/integration/dedupe.spec.ts` |
| AC-87 | P1 | NOT-07 | `services/notification-service/src/domain/backoff.spec.ts`, `services/notification-service/test/integration/database-outage.spec.ts` |
| AC-76 | P2 | NOT-05, NOT-08, DF-25 | `services/notification-service/test/integration/decision-email.spec.ts`, `tests/api/src/staff.spec.ts` |
| AC-77 | P2 | NOT-08, DF-25 | `apps/citizen-web/test/contract/account.spec.ts`, `apps/service-portal/src/session.spec.ts`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/identity-service/test/integration/access.spec.ts` |
| AC-78 | P1 | NOT-06 | `services/notification-service/src/domain/notice.spec.ts`, `services/notification-service/src/domain/templates.spec.ts`, `tests/api/src/email-links.spec.ts` |
| AC-79 | P2 | NOT-06, DF-06 | `apps/citizen-web/src/registration.stories.tsx`, `packages/ui/src/app/link-token.spec.ts`, `tests/api/src/email-links.spec.ts` |
| AC-NFR-01 | P1 | NFR-01 | `packages/ui/.storybook/test-runner.ts` |
| AC-NFR-02 | P2 | NFR-01, NOT-08 | `services/notification-service/src/domain/templates.spec.ts` |
| AC-NFR-03 | P1 | NFR-02 | `packages/ui/.storybook/test-runner.ts`, `packages/ui/src/forms.stories.tsx` |
| AC-NFR-04 | P1 | NFR-03 | Acceptance only |
| AC-NFR-05 | P2 | NFR-03 | `packages/ui/.storybook/test-runner.ts`, `packages/ui/src/forms.stories.tsx` |
| AC-NFR-06 | P1 | AUTH-01, STF-04 | `tests/api/src/cookies-csrf.spec.ts` |
| AC-NFR-07 | P1 | ROLE-02 | `services/api-gateway/src/app.spec.ts`, `tests/api/src/cookies-csrf.spec.ts` |
| AC-NFR-08 | P1 | ROLE-02 | `packages/service-kit/src/assertion.spec.ts`, `services/api-gateway/src/app.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |
| AC-NFR-09 | P1 | AUTH-03, STF-05 | `packages/service-kit/src/correlation.spec.ts`, `packages/service-kit/src/problem.spec.ts`, `services/identity-service/test/integration/database-outage.spec.ts`, `services/notification-service/test/integration/dead-letter.spec.ts`, `tests/api/src/log-scan.spec.ts` |
| AC-NFR-10 | P2 | AUTH-01, MAP-01 | `apps/citizen-web/src/sign-in.stories.tsx`, `packages/ui/src/app/problem-text.spec.ts`, `services/api-gateway/src/app.spec.ts`, `services/api-gateway/test/integration/identity-down.spec.ts` |
| AC-NFR-11 | P1 | AUTH-01, MAP-01, NOT-07 | `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/identity-service/test/integration/outages.spec.ts`, `services/notification-service/test/integration/entry-points.spec.ts` |
| AC-NFR-12 | P1 | AUTH-01, STF-08 | `scripts/env-file.spec.mjs` |
| AC-NFR-13 | P1 | AUTH-03, NOT-07, DF-32 | `packages/contracts/src/events.spec.ts`, `services/identity-service/test/integration/outages.spec.ts`, `services/identity-service/test/integration/rate-limit.spec.ts`, `services/notification-service/src/application/receive-event.spec.ts`, `services/notification-service/test/integration/dead-letter.spec.ts` |
| AC-NFR-14 | P2 | NFR-04 | Acceptance only |
