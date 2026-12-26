# Human review: stage1-admin-categories (slice 8a-1)

**ACCEPTED by the human on 2026-12-26**, as it is: B-11 and B-09 stay in the backlog. Committed locally as `015d215`, not pushed.

## What was built
A new application, the admin panel (`http://localhost:5175`). A platform admin signs in, chooses a city and manages its categories: add, edit, disable, enable, delete. Complaints keep the name and unit they have. A category is deleted only when it is disabled for at least 10 seconds and has no complaints. Every change goes into an audit log that cannot be edited.

## Verdicts
| Check | Result |
|---|---|
| Code review, 1 round | PASS, 6 minors |
| Tester A, 2 rounds | ACCEPTED; one major found and fixed |
| Tester B, security, accessibility, 1 round | ACCEPTED |
| Lint, types, build, stories 439 | pass |
| Contract 258, integration 920, API 1016, E2E 18, on the final code | pass |
| Upgrade from `bec1d2e` | pass |
| Ten deliberate breaks, 13 variants | all caught |

## Known issues (none blocks; all 17 in `backlog.stage1-admin-categories.md`)
- B-11, first to fix: Escape twice while a request is running, and the request then fails: the error is not shown, and that kind of dialog does not open again until a reload. Nothing is lost.
- B-09: names of invisible characters are accepted.
- B-04: if the database connection is lost during a deletion, the message can say "Nothing was deleted" although it was.

## Changed besides the feature
The integration tests of `identity-service` now run by themselves, also in CI: together with the others they used up the 100 connections of the database.

## Not verified
A real screen reader, browsers other than Chromium, large and slow uploads beside a deletion, several instances of a service with different clocks, production hosting. The Ukrainian texts were not read by a native speaker.

## Try it yourself
`pnpm infra:up`, `pnpm db:migrate`, `pnpm dev`. The platform admin needs two-step verification, set up in the portal first.
1. Leave a resident's form open, disable its category in the panel, then send: the form says that the category is no longer available and keeps the text.
2. Give a category another main department, then submit in it: the new complaint goes to the new department, the old ones stay.
3. Edit the same category in two tabs: the second save is refused and nothing of it is stored.
4. Rename a category to a name of 80 characters and look at the resident's form, the staff lists and an email.
