# Code review: stage1-missed-checks

Written down by the orchestrator from the reviewer's report; the reviewer was not allowed to write files.

## Round 1 (2026-12-28): PASS, 0 blockers, 0 majors, 2 minors

Scope: `link` in `s3-storage.ts` and the new test in `links.spec.ts` (D-09, AC-06 S-CACHE).

- Every link given to a browser comes from `link`; it has two callers (`complaint-files.ts`, `uploads.ts`). Emails contain no file links.
- Nothing found that depends on the exact link or on a cached file. Playing and seeking a video in a real browser was not tried.
- The header is part of the signature: three offline signatures with different values differ. Removing it from a link was not tried against the storage.
- The test proves what its title says, also for files stored earlier. That a browser shows nothing after 10 minutes is left to the security pass.
- M-1 (minor): no test that a link without the parameter is refused.
- M-2 (minor): a staff card left open for more than 10 minutes cannot fall back on the browser's copy any more; it has no timer that renews links.

Run by the reviewer: `guard.mjs verify` and the offline comparison. Suites were run by the orchestrator, not by the reviewer.

## Round 2 (2026-12-28): PASS, 0 blockers, 0 majors, 4 minors

Written down by the orchestrator from the reviewer's report. Scope: the repairs of A-1, A-2 and A-4 with their four stories. By reading only; the reviewer ran no suite and no browser.

- A-1, A-2 and A-4: fixed. No case was found in which the focus is taken from somebody who is elsewhere: both repairs act only when the focus is on the body.
- The rule of `map.css` wins against `tokens.css` by specificity and covers all three maps. It has not been seen in a built application; the recheck should look at the city and district maps too.
- R2-1 (minor): reasons page, a 404 of the list while a dialog is open replaces the page and leaves the focus on the body.
- R2-2 (minor): no story proves that the focus is not taken from another control or on the first load.
- R2-3 (minor): `FocusIsVisible` proves the position of the frame, not its colour, and only for the staff card.
- R2-4 (minor): the same problem is solved in three ways in three applications; a common helper would belong to `packages/ui`.
