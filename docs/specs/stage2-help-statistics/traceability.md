# Traceability: stage2-help-statistics (11h-2)

Results of 2026-12-31. Integration tests and browser journeys were not run (owner's rule); API and contract tests were not run, because no service or contract changed.

| Requirement | AC | Evidence | Result |
|---|---|---|---|
| DOC-01, DOC-02, DOC-03, ROLE-01 | AC-01 | `packages/ui/src/help/articles.spec.ts`; `scripts/help.spec.mjs` (approved text); `help.stories.tsx` `Statistics`; portal `help-pages.stories.tsx` (menus, `StatisticsForExecutor`), panel `help-pages.stories.tsx` | pass |
| DOC-03 | AC-02 | `packages/ui/src/help/search.spec.ts` | pass |
| DOC-04 | AC-03 | `helpOnPage` after every story of the page in ten `statistics-*.stories.tsx` files; `access.spec.ts` | pass |
| DOC-05 | AC-04 | `articles.spec.ts` | pass |
| DOC-04 | AC-05 | `articles.spec.ts`; `help.stories.tsx` `OverdueThresholds` | pass |
| NFR-02 | AC-06 | `pnpm test:look` without an update: 43 pages, 172 pictures, `LOOK: PASSED`; 34 changed and 12 new pictures looked at | pass |
| NFR-01, NFR-02, NFR-03 | AC-NFR-01 | Full Storybook 1025 of 1025 in `uk` and in `en`; `Keyboard` and `KeyboardOnPhone` of `statistics-states.stories.tsx` | pass |

Code review PASS (round 2, 0 blockers, 0 majors; all minors of both rounds repaired).
