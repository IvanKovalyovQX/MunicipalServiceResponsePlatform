# For sign-off: stage1-admin-departments (slice 8a-2)

## What was built
A platform admin opens a city in the admin panel and manages its departments: add, rename, delete. A new department gets a unit in every district at once. A department is deleted only when no category and no route uses it. Its units then stay as "(inactive)": their staff finish their complaints, but no new staff and no new complaints arrive. Every change goes into the audit log.

## Verdicts
Code review: passed in round 1 of 3. Acceptance: accepted in round 1 of 3 by both testers and the accessibility pass. All 12 criteria passed.

Regression on this code: lint, type check, unit, Storybook 469, contract 272, integration 962, API 1039, E2E 18, all passed. All planned deliberate breaks were caught.

## Known issues
- Accepted before the build: B-01 to B-05.
- Found since, all minor: B-06 to B-17. The one worth fixing first is **B-12**: the help article says that nobody sees the complaints of a unit without executors, but the portal administrator does.

## Not verified
- A real screen reader, and browsers other than Chromium.
- The Ukrainian texts by a native reader.
- Going back to the previous version after the migration.
- A deletion at the same moment as an approval of staff (accepted limit B-05).

## Worth trying yourself
1. Delete a department that has open, taken and closed complaints. Is it clear what happens to them?
2. Delete a department and add one with the same name. Can you tell the two apart in the portal?
3. Add a department and make it the main one of a category before it has executors. Is the notice after adding enough?
4. Read the warning in the delete dialog in Ukrainian.

## How to run it
`pnpm infra:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`, then open the panel at `http://localhost:5175`.
