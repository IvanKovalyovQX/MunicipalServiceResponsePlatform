# Traceability: stage1-help-portal

Made on 2026-12-27 from the criteria and the tests that name them. Results: `reviews/pipeline.stage1-help-portal.md` (automated), `reviews/acceptance.stage1-help-portal.md` (by hand).

| Criterion | Priority | Requirement | Tests | Acceptance |
|---|---|---|---|---|
| AC-01 | P1 | DOC-01, DOC-02, ROLE-01, D-03, D-09, D-10, D-13 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/help-pages.stories.tsx`, `packages/ui/src/help/articles.spec.ts`, `packages/ui/src/help/help.stories.tsx` | tester A: PASS |
| AC-02 | P1 | DOC-01, DOC-03, D-02, D-11, D-12, D-15, D-16 | `apps/service-portal/src/help-pages.stories.tsx`, `packages/ui/src/help/articles.spec.ts`, `packages/ui/src/help/help.stories.tsx`, `packages/ui/src/help/markdown.spec.ts` | tester A: PASS |
| AC-03 | P2 | DOC-02, D-03, D-12 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/help-pages.stories.tsx`, `packages/ui/src/help/articles.spec.ts` | tester B: PASS |
| AC-04 | P1 | DOC-01, DOC-04, D-04, D-08 | `apps/service-portal/src/help-pages.stories.tsx` | tester A: PASS |
| AC-05 | P1 | DOC-03, DOC-02, D-05 | `packages/ui/src/help/help.stories.tsx`, `packages/ui/src/help/search.spec.ts` | tester A: PASS |
| AC-06 | P2 | DOC-03, DOC-02, D-03, D-05 | `apps/service-portal/src/help-pages.stories.tsx`, `packages/ui/src/help/help.stories.tsx`, `packages/ui/src/help/search.spec.ts` | tester A: PASS |
| AC-07 | P2 | DOC-04, ROLE-01, D-08 | `apps/service-portal/src/access.spec.ts`, `apps/service-portal/src/help-pages.stories.tsx`, `apps/service-portal/src/story-kit.tsx` | tester B: PASS |
| AC-08 | P2 | DOC-01, DOC-05, SLA-01, SLA-02, SLA-03, SLA-04, SLA-05, D-06 | `packages/ui/src/help/articles.spec.ts`, `scripts/help.spec.mjs` | tester B: PASS |
| AC-09 | P2 | DOC-05, D-06 | `scripts/help.spec.mjs` | tester B: PASS |
| AC-10 | P2 | DOC-05, D-02, D-16 | `packages/ui/src/help/markdown.spec.ts`, `scripts/help.spec.mjs` | build check: PASS |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, DOC-03, D-14 | `apps/service-portal/src/help-pages.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts`, `packages/ui/src/help/help.stories.tsx`, `packages/ui/src/help/markdown.spec.ts` | tester A, accessibility pass: PASS |

## Not verified

- By hand: the "Priority" mark and its order, "Show more" (more than 50 complaints), a session that ends by time on a help page (sign-out was used).
- A real screen reader or phone; Firefox and Safari; the new Ukrainian texts by a native speaker.
- The API and integration suites were not run: no service, endpoint or event changed.
