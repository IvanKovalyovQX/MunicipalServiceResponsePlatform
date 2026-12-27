# Acceptance: stage1-help-admin, round 1

**Result: accepted by the checkers.** 0 blockers, 0 majors, no SPEC-ISSUE. All 9 criteria passed. The human decides at S8.

| Criterion | Priority | Checked by | Result |
|---|---|---|---|
| AC-01 | P1 | tester A | PASS |
| AC-02 | P1 | tester A | PASS |
| AC-03 | P2 | tester B; automated part: `sign-in.stories.tsx` (`SetupNeeded`), `help-pages.stories.tsx` (`PageNotFound`, `WhileChecking`) of the panel | PASS |
| AC-04 | P1 | tester A; automated part: `expectHelp` after every story of the five pages (loading, cities loading and failed, page failed, empty) | PASS |
| AC-05 | P2 | tester A | PASS |
| AC-06 | P2 | tester B | PASS |
| AC-07 | P3 | tester B | PASS |
| AC-08 | P2 | build check in a copy (`pipeline.stage1-help-admin.md`), `scripts/help.spec.mjs` | PASS |
| AC-NFR-01 | P2 | tester A and the accessibility pass; automated part: axe on all stories of the panel's help pages | PASS |

Minor remarks: backlog B-01 to B-04.

Not tried by hand: the five-minute warning and a session that ends by time on a help page (sign-out and cleared cookies were used), a real screen reader, text at 200% in the panel, Firefox, Safari and real phones.
