# Traceability: stage1-help-admin

Made on 2026-12-27 from the criteria and the tests that name them. Results: `reviews/pipeline.stage1-help-admin.md` (automated), `reviews/acceptance.stage1-help-admin.md` (by hand). `story-kit.tsx` holds the check that runs after every story of the panel's pages.

| Criterion | Priority | Requirement | Tests | Acceptance |
|---|---|---|---|---|
| AC-01 | P1 | DOC-01, DOC-02, ROLE-01, D-09, D-10, D-13, P-1, P-4 | `apps/admin-panel/src/help-pages.stories.tsx`, `apps/admin-panel/src/story-kit.tsx`, `packages/ui/src/help/articles.spec.ts` | tester A: PASS |
| AC-02 | P1 | DOC-01, DOC-03, D-02, D-11, D-12, D-15, D-16 | `apps/admin-panel/src/help-pages.stories.tsx` | tester A: PASS |
| AC-03 | P2 | ROLE-01, ROLE-02, D-04, D-12, P-1, P-3, P-7 | `apps/admin-panel/src/help-pages.stories.tsx`, `apps/admin-panel/src/session.spec.ts`, `apps/admin-panel/src/story-kit.tsx` | tester B: PASS |
| AC-04 | P1 | DOC-04, D-08, P-2, P-7 | `apps/admin-panel/src/help-pages.stories.tsx`, `apps/admin-panel/src/story-kit.tsx` | tester A: PASS |
| AC-05 | P2 | DOC-03, D-05 | `packages/ui/src/help/search.spec.ts` | tester A: PASS |
| AC-06 | P2 | DOC-01, DOC-02, DOC-05, D-06, D-15, P-4 | `packages/ui/src/help/articles.spec.ts`, `packages/ui/src/help/help.stories.tsx`, `scripts/help.spec.mjs` | tester B: PASS |
| AC-07 | P3 | DOC-05, P-6, P-8 | `scripts/help.spec.mjs` | tester B: PASS |
| AC-08 | P2 | DOC-05, D-02 | `scripts/help.spec.mjs` | build check: PASS |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, D-14 | `apps/admin-panel/src/help-pages.stories.tsx` | tester A, accessibility pass: PASS |

## Not verified

- By hand: the texts changed after the acceptance testing (spec, section 8), the five-minute warning, and a session that ends by time on a help page.
- A real screen reader or phone; text at 200% in the panel; Firefox and Safari; the Ukrainian texts by a native speaker.
- The API and integration suites were not run: no service, endpoint or event changed.
