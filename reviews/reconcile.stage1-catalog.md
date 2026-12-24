# Reconciliation: stage1-catalog (2026-12-24)

Inputs: `ba-business.stage1-catalog.md`, `ba-technical.stage1-catalog.md`. Both: minor questions, tier critical (public endpoint changes its owner, units define staff access, new service and database).

## Agreed

- Unit IDs, names and the public response do not change. The formula moves to the catalog as it is; department IDs follow sign-in spec 5.3.
- Units, and routes with them, appear by themselves for every active district. A unit of a hidden district becomes inactive and is never deleted.
- Settings belong to a city. Only the platform admin may change the catalog.
- `catalog.changed.v1` waits for its first consumer.
- Categories are public with their names and examples, also disabled ones by name, for old complaints.
- Help articles come in step 8, although sign-in spec 2.3 names the catalog step.

## Contradiction

| Topic | Business | Technical | Proposal |
| --- | --- | --- | --- |
| API to change the catalog | In step 8, with its screens | Now, because step 5 must prove a disabled category, a missing route and a changed deadline | Step 8. Step 5 can prepare these states in its own test data, and the delete rule (ADM-07) can be tested only when complaints exist. Consequence: ADM-06, 07, 08, SLA-05 and "configurable" in CMP-10 are partly met until step 8 |

The technical question about "delete" moves to step 8 with it.

## Only one analyst

- Business, confirmed in the code, not reproduced: an executor's units in a hidden district are missing in the staff screens, and saving the role removes them (`staff-views.ts`, `holder-details.tsx`, `assignment.ts`). Fixed in this step with a test, by the rule of D2.
- Business: the description length (10 to 2000) is a constant, while invariant 9 asks for settings (D5).
- Technical: the catalog learns districts from the public API of `geo-service` in the background, answers only from its own database, and never hides anything after a partial read.
- Technical: a catalog outage must block only the assignment of executors.
- Technical: the API test stack must override `CATALOG_DATABASE_URL`, otherwise tests write to the development catalog.
- Technical, for step 5 or 6: an unrouted complaint stays stuck when its route is added later, because `transfer` refuses the same category and district.

## Decisions (answered by the human on 2026-12-24)

| ID | Question | Recommended | Answer |
| --- | --- | --- | --- |
| D1 | Changing the catalog | In step 8 with the screens; now reading and initial data | As recommended |
| D2 | A district disappears while its units have staff or open complaints | The unit stays, inactive: staff keep it and finish existing work, no new staff or complaints | As recommended |
| D3 | Routes of a new district | Made automatically from the main department of each category | As recommended |
| D4 | Daily limit of 10 complaints | Calendar day in the city's time zone, counted per city | As recommended |
| D5 | Description length and file formats | Fixed product rules, not settings; record the exception to invariant 9 | As recommended |
| D6 | Texts of categories, examples and rejection reasons | `ba-business` section 7 | As recommended |

Defaults P1 to P5, P8, P11, P12 (business) and 1 to 7 and 10 to 13 (technical) go into the specification and are approved with the criteria.
