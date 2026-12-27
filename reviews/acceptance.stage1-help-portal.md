# Acceptance: stage1-help-portal, round 1

**Result: accepted by the checkers.** 0 blockers, 0 majors. Every P1 and P2 criterion passed. The human decides at S8.

| Criterion | Priority | Checked by | Result |
|---|---|---|---|
| AC-01 | P1 | tester A | PASS |
| AC-02 | P1 | tester A | PASS |
| AC-03 | P2 | tester B | PASS |
| AC-04 | P1 | tester A; automated parts: `help-pages.stories.tsx` `PublicWhileChecking`, `PublicCheckFailed`, `PublicSessionEnds` | PASS |
| AC-05 | P1 | tester A | PASS |
| AC-06 | P2 | tester A | PASS |
| AC-07 | P2 | tester B; automated part: `sign-in.stories.tsx` (`expectHelp` after every story) | PASS |
| AC-08 | P2 | tester B | PASS |
| AC-09 | P2 | tester B | PASS |
| AC-10 | P2 | build check in a copy (`pipeline.stage1-help-portal.md`), `scripts/help.spec.mjs`, `markdown.spec.ts` | PASS |
| AC-NFR-01 | P2 | tester A and the accessibility pass; automated part: axe on all help stories, `markdown.spec.ts` (all articles are parsed) | PASS |

No SPEC-ISSUE. Minor remarks: backlog B-04 to B-09.

Not tried by hand: the "Priority" mark and its order (the shortest deadline is one day), "Show more" (needs more than 50 complaints), a session that ends by time on a help page (sign-out was used), a real screen reader, Firefox, Safari and real phones.
