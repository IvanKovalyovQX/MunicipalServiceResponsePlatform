# For sign-off: stage1-admin-settings (slice 8b-1)

## What was built
A platform admin opens a city in the admin panel and follows "Settings". The page shows seven numbers: the deadline, the reopening window, complaints per resident per day, and the number and size of photos and videos. One "Save" stores all of them or nothing. Two admins cannot overwrite each other unnoticed, and every change goes into the audit log. New values apply to what happens afterwards; existing deadlines and files stay.

## Verdicts
Code review: passed in round 1 of 3. Acceptance: accepted in round 1 of 3 by both testers, the accessibility pass and the performance pass. All 12 criteria passed.

Regression on this code: contract 296, integration 989, API 1077, E2E 18, Storybook 514, and lint, type check, unit and build, all passed. The first regression run was not green: the computer went to sleep during the API tests, and one integration file ran into a time limit whose cause is not proven. Neither came back in the later runs, without a change of code. All 17 planned deliberate breaks were caught.

## Your decision: B-05
A save is stored, but its answer is lost on the way. The admin presses "Save" again and reads "Nothing of yours was saved". That is not true here. No data is lost, and the page then shows the stored values. The build follows the approved text and rule.
Recommendation: accept now, and change the sentence to one that is always true in a small fix together with B-04.

## Known issues
- **B-04, worth fixing first:** "Settings saved" from an earlier save stays above the form when the next save fails.
- **B-01, accepted before the build:** a form that was open while a file count was lowered can name the wrong file. Planned as the separate small fix after this slice.
- **B-02, accepted before the build:** little room and slow processing at the highest video limits.
- The rest is minor: B-03 and B-06 to B-13.

## Not verified
- A real screen reader or phone, and browsers other than Chromium.
- The Ukrainian texts by a native reader; the help articles by anybody except their author.
- Several large files at once, and a slower server.
- The order of the deployment and going back to the previous version. This slice has a migration: it must run first, or every save fails.

## Worth trying yourself
1. Type 336 as the deadline, as if it were hours. It is saved as 336 days without a question. Is that acceptable to you?
2. Lower the number of photos while a resident has a form open with more. Do they understand what to do?
3. Shorten the deadline and look at the list of an executor. Is the order still what you expect?
4. Change a number and follow "Routes" without saving. The change is lost without a question.

## How to run it
`pnpm infra:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`, then open the panel at `http://localhost:5175`.
