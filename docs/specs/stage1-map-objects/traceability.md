# Traceability: stage1-map-objects

Made from the criterion IDs in the test files changed by this feature, on 2026-12-24. Files shared with sign-in may also use the same number for a sign-in criterion. Results: all suites pass on the accepted build; acceptance in `reviews/acceptance.stage1-map-objects.md`.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | MAP-03, MAP-04 | `apps/citizen-web/test/contract/objects.spec.ts`, `packages/map/src/highlight.spec.ts`, `tests/api/src/objects.spec.ts`, `tests/e2e/src/map-object.spec.ts` |
| AC-02 | P1 | MAP-05 | `packages/map/src/pick-object.spec.ts`, `tests/e2e/src/map-object.spec.ts` |
| AC-03 | P1 | MAP-05, DF-01 | `packages/map/src/pick-object.spec.ts`, `packages/map/src/style.spec.ts` |
| AC-04 | P1 | NFR-02, MAP-02 | `tools/osm-import/test/tiles.spec.ts` |
| AC-05 | P1 | MAP-04, DF-02 | `packages/map/src/pick-object.spec.ts` |
| AC-06 | P2 | MAP-04, DF-03 | Acceptance only |
| AC-07 | P2 | MAP-04, DF-03 | `packages/map/src/pick-object.spec.ts`, `packages/map/src/selection.spec.ts` |
| AC-08 | P1 | MAP-04, NFR-03 | `packages/map/src/style.spec.ts`, `tests/e2e/src/map-object.spec.ts` |
| AC-09 | P1 | MAP-04 | `packages/ui/src/objects/object-window.stories.tsx` |
| AC-10 | P1 | MAP-04, DF-04 | `apps/citizen-web/src/map-location.spec.ts`, `packages/map/src/highlight.spec.ts`, `tests/e2e/src/map-object.spec.ts` |
| AC-11 | P1 | MAP-04, DF-04 | `apps/citizen-web/src/map-location.spec.ts`, `tests/e2e/src/map-object.spec.ts` |
| AC-12 | P1 | AUTH-05, DF-05 | `packages/ui/src/objects/object-window.stories.tsx`, `tests/e2e/src/map-object.spec.ts` |
| AC-13 | P2 | MAP-04 | `packages/ui/src/objects/object-window.stories.tsx` |
| AC-14 | P1 | MAP-04, DF-16 | `apps/citizen-web/src/map-location.spec.ts`, `apps/citizen-web/test/contract/objects.spec.ts`, `packages/ui/src/objects/object-window.stories.tsx`, `services/geo-service/test/integration/objects.spec.ts` |
| AC-15 | P2 | MAP-04, DF-04 | `apps/citizen-web/src/map-location.spec.ts` |
| AC-16 | P1 | MAP-04 | `services/geo-service/test/integration/objects.spec.ts` |
| AC-17 | P1 | MAP-07, D-01 | `tests/api/src/search.spec.ts`, `tools/osm-import/src/domain/labels.spec.ts`, `tools/osm-import/test/names.spec.ts` |
| AC-18 | P1 | MAP-06, D-02 | `tools/osm-import/src/domain/labels.spec.ts`, `tools/osm-import/test/names.spec.ts` |
| AC-19 | P2 | MAP-04, DF-12 | `tests/api/src/search.spec.ts`, `tools/osm-import/src/domain/labels.spec.ts`, `tools/osm-import/test/names.spec.ts` |
| AC-20 | P1 | NFR-01, D-03 | `services/geo-service/src/domain/transliterate.spec.ts`, `tools/osm-import/test/names.spec.ts` |
| AC-21 | P1 | MAP-06 | `apps/citizen-web/test/contract/objects.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-22 | P1 | MAP-06, DF-09 | `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-23 | P1 | MAP-06, D-05 | `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-24 | P2 | MAP-06, DF-09 | `apps/citizen-web/src/return-path.spec.ts`, `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts`, `tests/e2e/src/sign-in.spec.ts` |
| AC-25 | P2 | MAP-06, D-04 | `apps/citizen-web/src/return-path.spec.ts`, `packages/ui/src/objects/object-search.stories.tsx`, `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts`, `tests/e2e/src/sign-in.spec.ts` |
| AC-26 | P2 | MAP-06, DF-09 | `apps/citizen-web/src/return-path.spec.ts`, `services/geo-service/src/domain/search-text.spec.ts` |
| AC-27 | P1 | MAP-06, DF-08 | `packages/ui/src/objects/object-search.stories.tsx`, `services/geo-service/src/api/search-request.spec.ts`, `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-28 | P1 | MAP-06 | `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-29 | P1 | MAP-06, D-02 | `apps/citizen-web/src/map-location.spec.ts`, `apps/citizen-web/test/contract/objects.spec.ts`, `packages/map/src/highlight.spec.ts`, `packages/map/src/selection.spec.ts`, `packages/ui/src/objects/lists.stories.tsx`, `tests/api/src/objects.spec.ts`, `tests/api/src/search.spec.ts`, `tests/e2e/src/map-object.spec.ts` |
| AC-30 | P2 | MAP-06, DF-15 | `apps/citizen-web/src/map-location.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-31 | P2 | MAP-06, DF-07 | `packages/ui/src/objects/object-search.stories.tsx`, `services/geo-service/src/domain/search-text.spec.ts` |
| AC-32 | P2 | MAP-06, DF-06 | `apps/citizen-web/test/contract/objects.spec.ts`, `packages/ui/src/objects/object-search.stories.tsx` |
| AC-33 | P2 | MAP-06, DF-03 | `tests/api/src/search.spec.ts` |
| AC-34 | P1 | MAP-07, NFR-03, D-01 | `packages/ui/src/objects/object-window.stories.tsx`, `tests/e2e/src/keyboard-object.spec.ts` |
| AC-35 | P1 | MAP-07, DF-14 | `apps/citizen-web/src/map-location.spec.ts`, `apps/citizen-web/test/contract/objects.spec.ts`, `services/geo-service/test/integration/objects.spec.ts`, `tests/api/src/objects.spec.ts` |
| AC-36 | P2 | MAP-07 | `packages/ui/src/objects/object-window.stories.tsx`, `services/geo-service/test/integration/objects.spec.ts` |
| AC-37 | P2 | MAP-04, DF-03 | `tests/e2e/src/map-object.spec.ts` |
| AC-38 | P2 | MAP-07, MAP-06 | `packages/map/src/map-error.spec.ts` |
| AC-39 | P1 | MAP-08, D-07 | `packages/ui/src/objects/lists.stories.tsx` |
| AC-40 | P2 | MAP-08, D-07 | `packages/ui/src/objects/lists.stories.tsx` |
| AC-41 | P2 | MAP-03, D-06 | `apps/citizen-web/src/map-screen.stories.tsx` |
| AC-42 | P1 | MAP-06, D-03 (upgrade) | `tools/osm-import/test/upgrade.spec.ts` |
| AC-43 | P2 | MAP-06 | `services/api-gateway/src/app.spec.ts`, `tools/osm-import/test/upgrade.spec.ts` |
| AC-44 | P1 | NFR-04, DF-19, DF-20 | `services/geo-service/test/integration/old-data.spec.ts`, `tests/e2e/src/sign-in.spec.ts`, `tools/osm-import/test/upgrade.spec.ts` |
| AC-45 | P2 | MAP-06, DF-20 | `tools/osm-import/test/upgrade.spec.ts` |
| AC-46 | P1 | ADM-04, ROLE-03 (renamed district) | `tools/osm-import/test/districts.spec.ts` |
| AC-47 | P2 | ADM-04, ROLE-03 | `tools/osm-import/test/districts.spec.ts` |
| AC-48 | P2 | ADM-04 | `tools/osm-import/test/districts.spec.ts` |
| AC-49 | P1 | MAP-01, MAP-02, MAP-09 | `tests/e2e/src/map-object.spec.ts` |
| AC-50 | P2 | MAP-03, DF-02 | `tools/osm-import/src/domain/tile-check.spec.ts`, `tools/osm-import/test/tiles.spec.ts` |
| AC-NFR-01 | P1 | NFR-04 | `tests/perf/map-reads.mjs` |
| AC-NFR-02 | P1 | NFR-05, DF-24 | `tests/perf/map-open.mjs` |
| AC-NFR-03 | P1 | NFR-02 | `packages/ui/src/objects/object-window.stories.tsx` |
| AC-NFR-04 | P1 | NFR-03 | `packages/ui/src/objects/object-search.stories.tsx`, `packages/ui/src/objects/object-window.stories.tsx`, `tests/e2e/src/keyboard-object.spec.ts` |
| AC-NFR-05 | P1 | NFR-03, MAP-07, DF-11 | `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search.spec.ts` |
| AC-NFR-06 | P2 | NFR-01 | `packages/ui/src/objects/object-search.stories.tsx`, `packages/ui/src/objects/object-window.stories.tsx` |
| AC-NFR-07 | P1 | MAP-06, DF-07 (bounds) | `services/api-gateway/src/app.spec.ts`, `services/geo-service/src/api/search-request.spec.ts`, `services/geo-service/src/domain/search-text.spec.ts`, `tests/api/src/search-input.spec.ts` |
| AC-NFR-08 | P1 | MAP-06 (hostile input) | `packages/ui/src/objects/object-window.stories.tsx`, `services/api-gateway/src/app.spec.ts`, `services/geo-service/src/domain/search-text.spec.ts`, `services/geo-service/test/integration/objects.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `tests/api/src/search-input.spec.ts` |
| AC-NFR-09 | P1 | MAP-06, DF-17, app invariant 8 | `services/geo-service/test/integration/search-outage.spec.ts`, `tests/api/src/log-scan.spec.ts` |
| AC-NFR-10 | P1 | NFR-04, DF-18 | `services/api-gateway/src/app.spec.ts`, `services/geo-service/test/integration/search-outage.spec.ts` |
| AC-NFR-11 | P3 | MAP-06, DF-21 | Acceptance only |
| AC-NFR-12 | P2 | MAP-04, NFR-05 (tile failure) | `packages/map/src/map-error.spec.ts` |
