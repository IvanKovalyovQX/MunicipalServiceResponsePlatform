# Traceability: stage1-admin-settings

Made on 2026-12-26 from the criteria and the tests that name them. Results: the regression of 2026-12-26 on the accepted code and acceptance round 1, see `reviews/acceptance.stage1-admin-settings.md`. Testers checked every criterion by hand except AC-10 and the automated parts listed there.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | ADM-08, ROLE-01, ROLE-02, ROLE-04, D-06, D-07, D-14 | `tests/api/src/permissions/permissions.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `services/catalog-service/test/integration/admin-settings-change.spec.ts`, `services/catalog-service/test/integration/admin-settings-reads.spec.ts`, `apps/admin-panel/src/session.spec.ts`, `apps/admin-panel/src/settings.stories.tsx` |
| AC-02 | P2 | ADM-08, D-03, D-07, D-12, D-15 | `services/catalog-service/test/integration/admin-settings-reads.spec.ts`, `services/catalog-service/test/integration/admin-settings-change.spec.ts`, `apps/admin-panel/src/settings-form.spec.ts`, `apps/admin-panel/src/settings.stories.tsx` |
| AC-03 | P1 | ADM-08, D-02, D-08, D-09, D-11 | `services/catalog-service/test/integration/admin-settings-change.spec.ts`, `apps/admin-panel/src/settings-form.spec.ts`, `apps/admin-panel/src/settings.stories.tsx` |
| AC-04 | P1 | ADM-08, D-02, D-08, D-09, D-16 | `services/catalog-service/test/integration/admin-settings-change.spec.ts`, `services/catalog-service/src/domain/city-settings.spec.ts`, `apps/admin-panel/src/settings-form.spec.ts`, `apps/admin-panel/src/settings.stories.tsx` |
| AC-05 | P1 | SLA-05, SLA-01, SLA-04, D-13, D-17 | `tests/api/src/admin-settings.spec.ts` |
| AC-06 | P2 | LIF-09, D-13, D-17 | `tests/api/src/admin-settings.spec.ts`, `services/complaint-service/test/integration/service/moderation/reopen-window.spec.ts` |
| AC-07 | P2 | CMP-10, CMP-03, LIF-05, D-03, D-13, D-17 | `tests/api/src/admin-settings.spec.ts` |
| AC-08 | P2 | CMP-03, LIF-05, D-13, D-17 | `tests/api/src/admin-settings.spec.ts` |
| AC-09 | P2 | ADM-08, D-10 | `services/catalog-service/test/integration/admin-settings-change.spec.ts`, `services/catalog-service/test/integration/admin-settings-races.spec.ts`, `services/catalog-service/src/domain/city-settings.spec.ts`, `apps/admin-panel/src/settings.stories.tsx` |
| AC-10 | P2 | ADM-10, D-11, invariant 7 | `services/catalog-service/test/integration/admin-settings-change.spec.ts`, `services/catalog-service/test/integration/upgrade-rows.spec.ts`, `services/catalog-service/src/domain/city-settings.spec.ts` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, DOC-05, D-15 | `apps/admin-panel/src/settings.stories.tsx`, `packages/ui/src/forms.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs` |
| AC-NFR-02 | P2 | CMP-03, D-02, D-18 | none, as planned: the performance pass, `reviews/nfr-performance.stage1-admin-settings.md` |

Beside the criteria: the contracts between panel, gateway and `catalog-service` (`consumer.spec.ts`, `catalog.consumer.spec.ts`, `provider.spec.ts`).

## Not verified

A real screen reader or phone; browsers other than Chromium; the Ukrainian texts by a native speaker; the help articles by anybody except their author; several large files at once, HEIC at 50 MB, a slower server; the order of the deployment and a rollback. No test proves that the focused button stays in the window in a browser that does not keep the place by itself.
