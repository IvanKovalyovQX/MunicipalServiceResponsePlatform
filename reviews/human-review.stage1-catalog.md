# Final check: stage1-catalog

## What was built

- Every city has its own categories, departments, units, routes, settings and rejection reasons in the new `catalog-service`. It fills and updates itself from the map within two minutes.
- Guests can read a city's categories and units. Nobody can change them yet: that is step 8 (admin panel).
- When a district is hidden, its units become inactive. People who have such a unit keep it, and it is marked "(inactive)" in the portal. It cannot be given to anyone else.
- While units cannot be loaded, the forms do not save an executor role, so no unit is lost by accident.
- An existing installation keeps all unit IDs, roles and requests.

## Verdicts

| Check | Result |
| --- | --- |
| Code review | PASS in round 3 |
| Tester A (criteria) | ACCEPTED: 35 pass, 0 fail, 5 not run by this tester |
| Tester B (workflows) | ACCEPTED: 3 small defects, fixed |
| Security | ACCEPTED: 1 low finding, fixed |
| Accessibility | ACCEPTED: 4 findings, 3 fixed, 1 open (below) |
| Automated suites | All pass on the final code |

## Decisions of the human, 2026-12-25

The step is accepted, and the text below is approved and built.

Approving a request that names an inactive unit says only "Перевірте це значення." / "Check this value." Proposed text for the units field:

- uk: "Один із вибраних підрозділів недоступний. Зніміть позначку з неактивного підрозділу або виберіть інший."
- en: "One of the selected units is not available. Untick the inactive unit or choose another one."

## Remarks, nothing changed

- Changing an executor to another role removes an inactive unit without a special warning.
- For a switched-off city, the staff card and the person's own page show no city.
- When two admins edit the same person, the last save wins.

## Not verified

Real screen reader, Safari, Firefox and a real phone; a Ukrainian text review by a native reader; CI jobs. The testers did not repeat their passes after the last small fixes.

## Try it yourself

`pnpm env:start`, then http://localhost:5174 for the portal.

1. Open the access request form, choose Executor and a city: the city's active units appear.
2. In the staff list, change an executor's units and save. Reload the page: the units are the same.
3. Stop `catalog-service`, open "Change role": Save is not available. Start it and press "Try again".
