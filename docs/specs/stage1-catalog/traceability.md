# Traceability: stage1-catalog

Made from the criterion IDs in the test files changed by this feature, on 2026-12-25. Files shared with earlier steps may use the same number for a criterion of that step. Results: all suites pass on the accepted build; acceptance in `reviews/test-a.stage1-catalog.md` and `reviews/pipeline.stage1-catalog.md`.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | ADM-06, LIF-01, section 7.3, A9, D-03, D-06, DF-01 | `services/catalog-service/src/domain/initial-data.spec.ts`, `services/catalog-service/test/integration/initial-data.spec.ts` |
| AC-02 | P1 | ADM-08, SLA-05, CMP-03, CMP-10, LIF-07, D-04, D-06, DF-06, DF-07 | `services/catalog-service/src/domain/initial-data.spec.ts`, `services/catalog-service/test/integration/initial-data.spec.ts` |
| AC-03 | P1 | STF-01, ROLE-03, ADM-06 | `services/catalog-service/src/domain/ids.spec.ts`, `services/catalog-service/test/integration/public-reads.spec.ts`, `tests/api/src/catalog.spec.ts` |
| AC-04 | P1 | CMP-02, ADM-07, section 7.3, NFR-01, DF-05 | `services/catalog-service/test/integration/public-reads.spec.ts`, `tests/api/src/catalog.spec.ts` |
| AC-05 | P2 | ADM-06, DF-14 | `services/catalog-service/test/integration/public-reads.spec.ts`, `tests/api/src/catalog.spec.ts` |
| AC-06 | P2 | OI-01, ADM-07 | `services/catalog-service/test/integration/sync.spec.ts`, `tests/api/src/catalog-sync.spec.ts` |
| AC-07 | P2 | D-01, ROLE-02, DF-05 | `tests/api/src/catalog.spec.ts` |
| AC-08 | P1 | D-03, ADM-06, LIF-01, DF-02 | `services/catalog-service/src/settings.spec.ts`, `services/catalog-service/test/integration/sync.spec.ts` |
| AC-09 | P1 | ADM-04, ROLE-03, DF-02 | `services/catalog-service/test/integration/sync.spec.ts`, `services/identity-service/test/integration/catalog-names.spec.ts` |
| AC-10 | P1 | D-02, ADM-04 | `services/catalog-service/test/integration/sync.spec.ts`, `tests/api/src/catalog-sync.spec.ts` |
| AC-11 | P2 | D-02, DF-04 | `services/catalog-service/src/domain/sync-rules.spec.ts`, `services/catalog-service/test/integration/sync.spec.ts` |
| AC-12 | P1 | D-02, DF-04 | `services/catalog-service/src/domain/sync-rules.spec.ts`, `services/catalog-service/test/integration/database-outage.spec.ts`, `services/catalog-service/test/integration/sync-failures.spec.ts` |
| AC-13 | P1 | STF-01, DF-03 | `apps/service-portal/src/screens/request-access.stories.tsx`, `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/catalog-service/test/integration/readiness.spec.ts`, `services/catalog-service/test/integration/sync-failures.spec.ts` |
| AC-14 | P1 | DF-03 | `services/catalog-service/test/integration/readiness.spec.ts` |
| AC-15 | P1 | DF-01, SLA-05, D-01 | `services/catalog-service/test/integration/initial-data.spec.ts` |
| AC-16 | P2 | DF-01 | `services/catalog-service/test/integration/initial-data.spec.ts` |
| AC-17 | P3 | DF-01, DF-16 | `services/catalog-service/test/integration/sync-concurrency.spec.ts` |
| AC-18 | P1 | D-02, ROLE-03, NFR-01 | `apps/service-portal/src/screens/home.stories.tsx`, `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/src/domain/staff-units.spec.ts`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-19 | P1 | D-02, STF-03 | `apps/service-portal/src/screens/staff.stories.tsx`, `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/src/domain/role-rules.spec.ts`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-20 | P1 | D-02, DF-10, DF-11 | `apps/service-portal/src/screens/staff.stories.tsx`, `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/src/domain/role-rules.spec.ts`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-21 | P1 | D-02, STF-01, ROLE-02 | `apps/service-portal/src/screens/request-access.stories.tsx`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-22 | P1 | D-02, STF-03 | `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-23 | P1 | D-02, ROLE-02, DF-12 | `services/identity-service/src/domain/role-rules.spec.ts`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-24 | P2 | D-02, DF-12 | `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/test/integration/inactive-units-concurrency.spec.ts` |
| AC-25 | P1 | D-02, OI-02 | `apps/service-portal/src/screens/home.stories.tsx`, `apps/service-portal/src/screens/staff.stories.tsx`, `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/src/domain/staff-units.spec.ts`, `services/identity-service/src/infrastructure/catalog-directory.spec.ts`, `services/identity-service/test/contract/catalog.consumer.spec.ts`, `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-26 | P1 | D-02, DF-09, DF-10 | `apps/service-portal/src/queries.spec.ts`, `apps/service-portal/src/screens/home.stories.tsx`, `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/src/screens/staff.stories.tsx`, `apps/service-portal/src/unit-options.spec.ts`, `services/identity-service/src/domain/staff-units.spec.ts`, `services/identity-service/src/infrastructure/catalog-directory.spec.ts`, `services/identity-service/test/contract/catalog.consumer.spec.ts`, `services/identity-service/test/integration/catalog-down.spec.ts` |
| AC-27 | P1 | DF-09, NFR-04 | `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/identity-service/test/integration/catalog-down.spec.ts` |
| AC-28 | P2 | D-02, OI-03 | `services/identity-service/test/integration/inactive-units.spec.ts` |
| AC-29 | P2 | DF-09, DF-03 | `services/catalog-service/test/integration/readiness.spec.ts`, `services/identity-service/test/integration/geo-down.spec.ts` |
| AC-34 | P2 | DF-03, DF-09 | `services/catalog-service/test/integration/database-outage.spec.ts` |
| AC-30 | P1 | STF-03, ROLE-03, sign-in D-02, D-02 | `scripts/env-file.spec.mjs`, `services/catalog-service/src/domain/ids.spec.ts`, Upgrade of a copy with staff and `pnpm env:start`, `reviews/pipeline.stage1-catalog.md` |
| AC-31 | P2 | DF-01 | `apps/service-portal/src/screens/request-access.stories.tsx`, `apps/service-portal/test/contract/consumer.spec.ts`, `services/catalog-service/test/integration/sync.spec.ts`, `tests/api/src/staff.spec.ts`, `pnpm env:start` twice, `reviews/pipeline.stage1-catalog.md` |
| AC-32 | P1 | DF-16, DF-17 | `apps/service-portal/src/assignment.spec.ts`, `apps/service-portal/src/screens/request-access.stories.tsx`, `tests/api/src/staff.spec.ts`, `tests/api/stack/env.spec.ts`, Rows compared around `pnpm test:api`, `reviews/pipeline.stage1-catalog.md` |
| AC-33 | P3 | DOC-05, DOC-03, OI-04 | `tests/api/src/staff.spec.ts`, `docs/help/{uk,en}/staff-management.md`, read in the review and by Tester B |
| AC-NFR-01 | P2 | NFR-04 | `services/identity-service/test/integration/catalog-down.spec.ts`, `tests/perf/catalog-reads.mjs` |
| AC-NFR-02 | P1 | ROLE-02, DF-05 | `services/api-gateway/src/app.spec.ts`, `services/catalog-service/src/settings.spec.ts`, `services/catalog-service/test/integration/public-reads.spec.ts`, `services/identity-service/test/integration/access.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |
| AC-NFR-03 | P1 | invariant 8 | `packages/ui/src/forms.stories.tsx`, `services/catalog-service/test/integration/sync-failures.spec.ts`, `tests/api/src/log-scan.spec.ts` |
| AC-NFR-04 | P1 | NFR-01, DF-15 | `apps/service-portal/src/screens/home.stories.tsx`, Storybook in both languages; accessibility pass |
| AC-NFR-05 | P1 | NFR-03 | `apps/service-portal/src/screens/request-access.stories.tsx`, `apps/service-portal/src/screens/requests.stories.tsx`, `apps/service-portal/src/screens/staff.stories.tsx`, `packages/ui/src/forms.stories.tsx` |
| AC-NFR-06 | P2 | NFR-02 | Storybook at 360 px; accessibility pass |
