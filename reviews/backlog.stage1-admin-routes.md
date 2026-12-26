# Backlog: stage1-admin-routes

| ID | Source | Where | Remark |
|---|---|---|---|
| B-01 | OI-2, accepted | `admin-panel`, "Routes" | A long page with many categories and districts: no search, folding or filter by department |
| B-02 | OI-3, accepted | `catalog-service` | A route changed and changed back between opening and saving is not noticed; needs a version and a migration |
| B-03 | Gate 1, Q-5 | `admin-panel`, `identity-service` | Mark units without executors on the "Routes" page; a slice of its own |
| B-04 | Code review M-1 | `apps/admin-panel/src/routing.tsx` | "Cancel" loses the focus when the row that opened the dialog has gone meanwhile (filter on and another admin set the route, or a failed reading). Same class as M-2 of 8a-2 |
| B-05 | Code review M-2 | `apps/admin-panel/src/routing.stories.tsx`, `NotSaved` | The story checks the button at the default window size, not at 360 x 640, so a missing `revealFocus` may go unnoticed. Same class as M-3 of 8a-2 |
| B-06 | Code review M-3 | `apps/admin-panel/src/routing.stories.tsx` | 532 lines, above the guideline of 500 |
| B-07 | Code review, SKILL-IMPROVEMENT (approved and applied on 2026-12-26) | `developer` skill | Two rules: where the focus goes when the opening button has gone; set the window size that a position check is about. Text in `reviews/code-review.stage1-admin-routes.md` |
| B-08 | Accessibility m-1 | `packages/ui`, `StateMessage` on the "Routes" page | "There are no missing routes." may not be read out: its status region appears together with its text (WCAG 4.1.3). Judged from the code |
| B-09 | Accessibility, observation | `route-dialog.tsx` | Enter on the closed "Unit" list submits the form, also with "No unit" chosen; the warning is shown by then |
| B-10 | Tester B, U-1 | `admin-panel`, department deletion | The refusal has no link to "Routes", and that page has no filter by department |
| B-11 | Tester B, U-2 | `admin-panel`, "Department added" | The message does not say that single districts can be sent to the new department on "Routes" |
| B-12 | Tester B, U-3 | `admin-panel`, "Routes" | Seen once: right after a category change the page showed the old main department for up to 2 s, from the cached list |
| B-13 | Tester A, seen once | `admin-panel`, "Routes" | A category renamed in another tab while the dialog is open: "Route saved" uses the old name, the list the new one |
