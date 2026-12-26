# For sign-off: stage1-admin-routes (slice 8a-3)

## What was built
A platform admin opens a city in the admin panel and follows "Routes". For every category and district the page shows the unit that gets new complaints. The admin can change it, remove it, and see and filter missing routes. A change applies to new complaints and transfers only. Two admins cannot overwrite each other unnoticed, and every change goes into the audit log.

## Verdicts
Code review: passed in round 1 of 3. Acceptance: accepted in round 1 of 3 by both testers and the accessibility pass. All 12 criteria passed.

Regression on this code: lint, type check, unit, contract 286, integration 978, API 1061, E2E 18, Storybook 496, all passed. All 15 planned deliberate breaks were caught.

## Known issues
- Accepted before the build: B-01 (long page without search), B-02 (a route changed and changed back is not noticed), B-03 (units without executors are not marked).
- Found since, all minor: B-04 to B-06 and B-08 to B-13. The one worth fixing first is **B-04**: "Cancel" loses the keyboard focus when the row has gone meanwhile. It was reported for departments too.
- **B-07 needs your decision:** two new rules for the `developer` skill, proposed by the code review.

## Not verified
- A real screen reader, and browsers other than Chromium.
- The Ukrainian texts by a native reader.
- A city with many districts and categories.
- The order of the deployment and going back to the previous version (no migration in this slice).

## Worth trying yourself
1. Send a category to a new department without executors and report a problem there. Would you notice that nobody can take it?
2. Remove a route, report a problem, set the route again. Is it clear that the waiting complaint has to be sent on by hand?
3. Try to delete a department that a hidden district or a disabled category still uses. Do the texts lead you to every route?
4. Choose a unit in the list with the arrow keys and Enter.

## How to run it
`pnpm infra:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`, then open the panel at `http://localhost:5175`.
