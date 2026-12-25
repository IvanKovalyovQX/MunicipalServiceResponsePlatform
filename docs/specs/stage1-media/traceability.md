# Traceability: stage1-media

Made on 2026-12-25 from the criterion IDs in the test files of commit `a08b0da`. Files shared with earlier steps may use the same number for a criterion of that step. Results: all suites pass on the committed code; acceptance in `reviews/acceptance.stage1-media.md`. AC-15 is partly verified: files of a real phone are still to be looked at.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | CMP-02, CMP-03, DF-02, DF-12 | `tests/api/src/media.spec.ts` |
| AC-02 | P1 | CMP-03, DF-03 | `services/media-service/test/integration/upload-limits.spec.ts` |
| AC-03 | P1 | CMP-03, DF-03, DF-12 | `services/media-service/test/integration/upload.spec.ts` |
| AC-04 | P2 | CMP-03 | `services/media-service/test/integration/upload.spec.ts`, `tests/api/src/media.spec.ts` |
| AC-05 | P2 | DF-12 | `services/media-service/test/integration/upload.spec.ts` |
| AC-06 | P1 | DF-03, ADM-08, invariant 9 | `services/catalog-service/test/integration/file-limits.spec.ts`, `services/media-service/test/integration/upload-limits.spec.ts` |
| AC-07 | P2 | OI-04 | `services/catalog-service/test/integration/file-limits.spec.ts`, `services/media-service/test/integration/upload-limits.spec.ts` |
| AC-08 | P2 | OI-03 | `services/catalog-service/src/settings.spec.ts`, `services/media-service/src/domain/limits.spec.ts`, `services/media-service/test/integration/upload-limits.spec.ts` |
| AC-09 | P1 | ROLE-02, DF-01 | `services/api-gateway/src/app.spec.ts`, `tests/api/src/media-access.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-10 | P1 | ROLE-02, PRV-01, DF-08 | `services/media-service/src/domain/ownership.spec.ts`, `tests/api/src/media-access.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-11 | P1 | DF-04, OI-07 | `services/media-service/src/domain/cap.spec.ts`, `services/media-service/test/integration/cap.spec.ts` |
| AC-12 | P1 | DF-04, OI-07 | `services/catalog-service/test/integration/database-outage.spec.ts`, `services/media-service/test/integration/cap.spec.ts` |
| AC-13 | P2 | CMP-09, DF-12 | `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/media-service/test/integration/complete.spec.ts` |
| AC-14 | P2 | CMP-03, D-04 | `services/media-service/test/integration/upload.spec.ts` |
| AC-15 | P1 | CMP-03, DF-02 | `services/media-service/src/domain/video.spec.ts`, `services/media-service/test/integration/formats.spec.ts` |
| AC-16 | P1 | CMP-03, DF-02 | `services/media-service/src/domain/formats.spec.ts`, `services/media-service/test/integration/formats.spec.ts` |
| AC-17 | P2 | DF-02, DF-17 | `services/media-service/test/integration/formats.spec.ts` |
| AC-18 | P1 | PRV-05, DF-02 | `services/media-service/test/integration/metadata.spec.ts` |
| AC-19 | P1 | DF-02, D-03 | `services/media-service/test/integration/metadata.spec.ts` |
| AC-20 | P1 | PRV-05, D-02 | `services/media-service/src/domain/video.spec.ts`, `services/media-service/test/integration/metadata.spec.ts` |
| AC-21 | P1 | DF-02, D-03 | `services/media-service/src/domain/video.spec.ts`, `services/media-service/test/integration/metadata.spec.ts` |
| AC-22 | P2 | D-03, DF-17 | `services/media-service/src/domain/limits.spec.ts`, `services/media-service/src/domain/video.spec.ts`, `services/media-service/test/integration/geometry.spec.ts` |
| AC-23 | P1 | D-01, PRV-05 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/test/integration/originals.spec.ts` |
| AC-24 | P1 | D-01, DF-12, PRV-05 | `services/media-service/src/settings.spec.ts`, `services/media-service/test/integration/originals.spec.ts` |
| AC-25 | P1 | spec 4.8, DF-16 | `services/media-service/test/integration/sweep.spec.ts` |
| AC-67 | P1 | spec 4.2, PRV-05, DF-06 | `services/media-service/test/integration/originals.spec.ts` |
| AC-26 | P1 | CMP-03, D-03, DF-05 | `services/media-service/src/domain/limits.spec.ts`, `services/media-service/test/integration/content-limits.spec.ts` |
| AC-27 | P1 | CMP-03, D-03, OI-01 | `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/media-service/src/domain/limits.spec.ts`, `services/media-service/src/domain/video.spec.ts`, `services/media-service/test/integration/content-limits.spec.ts` |
| AC-28 | P1 | CMP-03, D-03, OI-02 | `services/media-service/src/domain/limits.spec.ts`, `services/media-service/src/domain/video.spec.ts`, `services/media-service/test/integration/content-limits.spec.ts` |
| AC-29 | P1 | DF-05, CMP-04 | `services/media-service/src/domain/video.spec.ts`, `services/media-service/src/infrastructure/cut-off.spec.ts`, `services/media-service/test/integration/content-limits.spec.ts` |
| AC-30 | P1 | DF-05, DF-06, DF-18 | `scripts/env-file.spec.mjs`, `services/media-service/test/integration/scan.spec.ts`, `tests/api/src/media.spec.ts` |
| AC-31 | P1 | DF-06 | `services/media-service/src/infrastructure/clamd-reply.spec.ts`, `services/media-service/test/integration/scan.spec.ts` |
| AC-32 | P2 | DF-06, OI-03 | `services/media-service/test/integration/scan.spec.ts`, `tests/api/stack/env.spec.ts` |
| AC-33 | P2 | DF-06, D-04 | `services/media-service/src/infrastructure/clamd-reply.spec.ts`, `services/media-service/test/integration/scanner-limits.spec.ts` |
| AC-34 | P1 | DF-06, spec 5.7 | `services/catalog-service/test/integration/database-outage.spec.ts`, `services/media-service/test/integration/scanner-limits.spec.ts` |
| AC-35 | P1 | D-04, spec 5.8 | `services/media-service/src/dependencies.spec.ts`, `services/media-service/src/infrastructure/container-args.spec.ts`, `services/media-service/src/infrastructure/container-tools.spec.ts`, `services/media-service/src/infrastructure/result-file.spec.ts`, `services/media-service/test/integration/isolation.spec.ts` |
| AC-36 | P1 | DF-06, DF-14, NFR-06 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/src/infrastructure/clamd-reply.spec.ts`, `services/media-service/test/integration/scanner-outage.spec.ts` |
| AC-37 | P1 | DF-06, DF-14 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/test/integration/tools-outage.spec.ts` |
| AC-38 | P1 | DF-06, DF-10 | `services/media-service/src/application/upkeep.spec.ts`, `services/media-service/test/integration/cleanup.spec.ts` |
| AC-39 | P1 | DF-14 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/src/application/work-folder.spec.ts`, `services/media-service/test/integration/crash.spec.ts`, `services/media-service/test/integration/instances.spec.ts`, `services/media-service/test/integration/isolation.spec.ts`, `services/media-service/test/integration/sweep.spec.ts` |
| AC-40 | P1 | DF-14, DF-05 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/src/infrastructure/clamd-reply.spec.ts`, `services/media-service/test/integration/crash.spec.ts` |
| AC-41 | P2 | DF-14 | `services/media-service/test/integration/tools-outage.spec.ts` |
| AC-42 | P2 | DF-14 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/test/integration/instances.spec.ts` |
| AC-43 | P1 | invariant 6, NFR-06 | `services/api-gateway/src/app.spec.ts`, `services/media-service/test/integration/broker-outage.spec.ts` |
| AC-44 | P1 | DF-06, DF-14 | `services/media-service/src/application/upkeep.spec.ts`, `services/media-service/test/integration/storage-outage.spec.ts` |
| AC-45 | P2 | DF-13, DF-14 | `services/media-service/test/integration/catalog-down.spec.ts` |
| AC-46 | P2 | NFR-06 | `services/media-service/src/application/attempts.spec.ts`, `services/media-service/test/integration/database-outage.spec.ts`, `services/media-service/test/integration/lost-answer.spec.ts` |
| AC-47 | P2 | DF-15 | `services/media-service/test/integration/fairness.spec.ts` |
| AC-48 | P1 | DF-08, PRV-02, ROLE-02 | `services/api-gateway/src/app.spec.ts`, `services/media-service/src/settings.spec.ts`, `services/media-service/test/integration/links.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |
| AC-49 | P1 | DF-07, DF-11 | `services/media-service/src/domain/attach.spec.ts`, `services/media-service/test/integration/attach.spec.ts` |
| AC-50 | P1 | DF-07, DF-10, DF-11, LIF-06 | `services/media-service/src/domain/attach.spec.ts`, `services/media-service/test/integration/attach.spec.ts` |
| AC-51 | P1 | DF-07, LIF-05, LIF-06 | `services/media-service/src/domain/ownership.spec.ts`, `services/media-service/test/integration/attach.spec.ts` |
| AC-52 | P2 | DF-07 | `services/media-service/test/integration/attach.spec.ts` |
| AC-53 | P1 | DF-19, OI-08, CMP-04 | `services/media-service/src/domain/release.spec.ts`, `services/media-service/test/integration/release.spec.ts` |
| AC-54 | P1 | DF-08, PRV-06, invariant 3 | `services/media-service/test/integration/links.spec.ts` |
| AC-55 | P1 | DF-08, spec 5.6 | `services/media-service/test/integration/links.spec.ts` |
| AC-56 | P1 | CMP-04, DF-11 | `services/media-service/src/infrastructure/clamd-reply.spec.ts`, `services/media-service/src/infrastructure/container-tools.spec.ts`, `services/media-service/test/integration/removal.spec.ts` |
| AC-57 | P1 | DF-10, LIF-09 | `services/media-service/src/settings.spec.ts`, `services/media-service/test/integration/cleanup.spec.ts` |
| AC-58 | P1 | DF-10, DF-07 | `services/media-service/test/integration/cleanup.spec.ts` |
| AC-59 | P1 | PRV-07, DF-09, D-05 | `services/media-service/test/integration/account-events.spec.ts`, `services/media-service/test/integration/sweep.spec.ts`, `tests/api/src/media-deletion.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-60 | P1 | PRV-07, D-05, invariant 6 | `services/identity-service/test/integration/media-queue.spec.ts`, `services/media-service/test/integration/account-events.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-61 | P2 | D-05, spec 5.5 | `services/media-service/test/integration/account-events.spec.ts` |
| AC-62 | P1 | D-05 | `services/api-gateway/src/app.spec.ts`, `services/identity-service/test/integration/media-queue.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-63 | P1 | DF-16, D-05, spec 5.10 | `scripts/env-file.spec.mjs` |
| AC-64 | P1 | DF-16, spec 5.10 | `tests/api/stack/env.spec.ts` |
| AC-65 | P2 | PRV-05, TESTING API-18 | `services/api-gateway/src/app.spec.ts`, `tests/api/src/media-metadata.spec.ts` |
| AC-66 | P2 | D-06, spec 3.3 | No automated test names it; see the acceptance reports |
| AC-NFR-01 | P2 | NFR-04 | `services/catalog-service/test/integration/file-limits.spec.ts`, `tests/perf/media-reads.mjs` |
| AC-NFR-02 | P2 | DF-06, OI-06, DF-15 | `services/api-gateway/src/app.spec.ts`, `services/catalog-service/src/settings.spec.ts`, `tests/api/src/gateway-bypass.spec.ts` |
| AC-NFR-03 | P1 | ROLE-02, spec 4.4 | `services/api-gateway/test/integration/dependency-down.spec.ts`, `services/media-service/test/integration/hostile.spec.ts`, `tests/api/src/log-scan.spec.ts` |
| AC-NFR-04 | P1 | invariant 8, spec 5.11 | `services/media-service/src/application/upkeep.spec.ts` |
| AC-NFR-05 | P2 | CMP-03, D-03, OI-06 | No automated test names it; see the acceptance reports |
