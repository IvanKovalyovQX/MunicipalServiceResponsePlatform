# Reconcile: stage1-admin-routes (slice 8a-3)

Date: 2026-12-26. Inputs: `ba-business.stage1-admin-routes.md` (BB), `ba-technical.stage1-admin-routes.md` (BT), both MINOR QUESTIONS.

## Agreed by both
- Only `catalog-service` changes, plus gateway routes and one page in `admin-panel`. No migration, no event, no new rule for roles or sign-in. 10 to 11 criteria. Tier Standard.
- In normal use no route is missing today. Without removing routes, "sees missing routes" would show nothing.
- Routes of hidden districts and disabled categories also block the deletion of a department, so the page must show them.
- The form and help say that a new main department gets complaints "in every district". Routes set by hand make this untrue; the texts change in `uk` and `en`.
- Setting a missing route does not move complaints that already wait in "Unrouted".

## Contradictions
None.

## Decisions (Gate 1)

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | Which units can be chosen for a district? | A: only units of the same district, so the choice is a department. B: any unit of the city | A (both) | as recommended, 2026-12-26 |
| Q-2 | Can a route be removed, so that new complaints go to "Unrouted"? | A: yes, after a warning (ADM-06 already says "delete"). B: no, only replaced | A (both) | as recommended, 2026-12-26 |
| Q-3 | What happens to routes set by hand when the category gets another main department? | A: they stay; only routes to the old main department follow, as built in 8a-1; texts corrected. B: the new department takes every district | A (both) | as recommended, 2026-12-26 |
| Q-4 | What happens to complaints already submitted when a route changes? | A: nothing; unrouted ones wait until a portal admin sends them on, and the page says so. B: routed automatically; needs a third service | A (both) | as recommended, 2026-12-26 |
| Q-5 | Does the page warn about units without executors? | A: a fixed note. B: a mark for each unit; needs `identity-service`, a slice of its own | A (both) | as recommended, 2026-12-26 |
| Q-6 | Add to ADM-06: "A route leads to a unit in the same district. When a category gets another main department, only the routes to the old one change. Complaints without a route go to the 'Unrouted' queue." | yes; other wording | yes | as recommended, 2026-12-26 |

The human wrote "agree with all recommendations and defaults" on 2026-12-26 while the analyses were still running. None of the questions changes an accepted rule, permissions or existing data, so the agreement is applied. The list is shown to the human, and the approval gate at S4 stays. The text of Q-6 is in `REQUIREMENTS.md`.

## Defaults
DF-01 to DF-13 of BB and DF-1 to DF-11 of BT. Points that only one of them has, or that needed settling, by the orchestrator:

| ID | Settled |
|---|---|
| S-1 | A choice is offered and accepted when the unit is in the same district and its department is not deleted. In a hidden district that unit is inactive for now; it can be chosen and works when the district returns |
| S-2 | Missing = no route, or a route to an inactive unit, in a shown district. The number at the top counts enabled categories only; a missing route of a disabled category is marked, not counted; a hidden district is marked as hidden, not as missing |
| S-3 | The page can show only the missing routes (BT DF-4) and marks a route that differs from the main department (BB DF-07) |
| S-4 | A change names the unit that the admin saw, or none; if the current one differs, 409 `VERSION_CONFLICT`. A change of the category that does not touch this route does not refuse it. This is an exception to the `version` rule of `ARCHITECTURE.md`, to be written there |
| S-5 | Each route is saved by an explicit "Save"; no bulk change |
| S-6 | Audit: existing type `CATEGORY`, an action of its own, district, old and new unit; saving the same unit changes and records nothing |
| S-7 | A route that leads to a unit of another district (possible only by a change in the database) is shown as it is; only units of the same district are offered |
| S-8 | A complaint sent at the moment of a change may still be saved in the old unit up to 4.8 s later, as accepted in 8a-1 and 8a-2 |
