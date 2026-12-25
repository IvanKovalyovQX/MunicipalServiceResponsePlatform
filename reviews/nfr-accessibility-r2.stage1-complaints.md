# Accessibility retest, round 2: stage1-complaints

Verdict: **ACCEPTED**, 0 blockers. A11Y-1, A11Y-2 and A11Y-3 are fixed in copy `d`.

## Scope and method

- Isolated copy `d` (corrected build), headless Chromium, walked actions by keyboard; sign-in in setup steps used the kit helper.
- `uk` and `en`, each at 360 x 740 and 1280 x 800.
- axe-core 4.14.1 (A and AA tags) on the form, own page and public page.
- No screen reader was used.

## Results (same in all four combinations)

| # | Check | Result | Focus observed |
|---|---|---|---|
| 1 | A11Y-1: form closed by Escape, "Close" untouched, "Discard" | PASS | Search field. In `uk` 360 the next Tab reaches "Search" |
| 1 | After success message, after plain object window (Escape, "Close") | PASS | Search field |
| 1 | Object window to form, window to sign-in, sign-in to form | PASS | Form heading, sign-in `h1`, form heading |
| 2 | A11Y-2: own and public page by in-app link, first and second visit, first load delayed | PASS | Page `h1`, while loading and after |
| 2 | "Try again" after a failed first load | PASS, see R2-1 | Block that shows "Loading", then the loaded content; never `body` |
| 3 | A11Y-3: "Try again" on a failed upload (fails again, then succeeds) | PASS | File name in the same row, while uploading and when ready |
| 4 | "Wait until ... is uploaded" after Send during an upload | PASS | Shown during the upload, gone once ready; focus stays on the picker |
| 5 | axe on form, own page, public page | PASS | No violation |

## Observations (not blockers)

- **R2-1 (minor).** After "Try again" on a page, focus goes to an unnamed focusable `div` around the content (`Loaded` in `packages/ui/src/app/loadable.tsx`), not to the page heading. The place is not lost. If the heading is wanted, focus it there.
- **R2-2 (note).** A full load of a complaint page by its address (typed or reloaded) leaves focus on `body`, as any new document does. Measured in `uk` 360 only. Not counted against A11Y-2, which concerns navigation inside the application.

## Test run notes

- One first run in `uk` 360 stopped at the success step: no file chooser appeared within 30 s of Enter on the picker. The repeat opened it on the first Enter, and it opened in the other three combinations. Treated as a script or browser flake.
- The pipeline guard refused a Write of a script to the scratch folder `work/s5-a11y-r2` (only `reviews/` is writable for this agent). No script file was created; the checks ran from standard input, reusing `work/s5-a11y/lib.mjs`. No screenshots were taken.
- Invented residents and complaints were added to copy `d`. No service, container or clock was changed.

## Not run

VoiceOver and NVDA; A11Y-4 to A11Y-6 from round 1; 200% and 400% zoom and text spacing; other browser engines and real devices; `pnpm test:storybook`.
