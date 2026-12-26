# Acceptance criteria: stage1-admin-routes (slice 8a-3)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- As in the criteria of 8a-1: a local or disposable environment with `db:seed` and `SEED_SECOND_CITY=true`; City A "Test City" (`11111111-1111-4111-8111-111111111111`) with districts West and East, and City B, the second seeded city; panel `http://localhost:5175`, portal `http://localhost:5174`; the same people PL, PA-A, CTRL-A, EX-W, R1, R2; one browser profile per person; testers may set a district `HIDDEN` and back, insert a district into the geo database, stop or start a service and read any table; API calls by hand as described there. A change in the geo database reaches the catalog within about a minute.
- City A starts with five categories, each with its main department in both districts: "Public amenities" ("Public amenities"), "Plumbing problems" ("Plumbing service"), "Electrical problems" ("Electrical service"), "Road surfacing" ("Road service"), "Repair works" ("Repair service"). Each criterion starts from this state: a fresh seed, or the routes, categories, departments and districts set back to it.
- "The route of Road surfacing in West to Repair service" means: the unit of the department "Repair service" in West.
- G is a department added by the test: "Служба озеленення" / "Green spaces service".
- Only for AC-08 (last part) may a tester change a row of `routing_rule` by hand.
- "Nothing changes" means: no row of `routing_rule`, `category`, `department`, `unit` or `catalog_audit_log` differs.

## Criteria

**AC-01** (P1) ← ADM-06, ROLE-01, ROLE-02, ROLE-04, D-15, D-16
- Given a guest, R1, EX-W, CTRL-A, PA-A and PL; C is "Road surfacing", W the West district, U its current unit, V the unit of "Repair service" in West
- When each calls `GET /admin/cities/{A}/routing-rules`, `GET /admin/cities/{A}/units` and `PUT /admin/categories/{C}/routing-rules/{W}` (PL with `{"seenUnitId": U, "unitId": U}`, everybody else with `{"seenUnitId": U, "unitId": V}`), each staff member opens `/cities/{A}/routes` in the panel, PL sends the `PUT` with V but without `x-msrp-csrf`, and PL calls `GET /cities/{A}/routing-rules`
- Then the guest and R1 get 401 `UNAUTHENTICATED` and EX-W, CTRL-A and PA-A 403 `FORBIDDEN` on all three, and nothing changes; PL gets 200 on all three; EX-W, CTRL-A and PA-A see "No access"; a signed-out PL who opens the page address and signs in lands on it; the `PUT` without the header gets 403 `CSRF_REJECTED` and changes nothing; the public address gets 404.

**AC-02** (P2) ← ADM-06, D-05, D-08, D-09, D-16, D-17
- Given PL on the categories of City A
- When PL follows "Routes", reloads, switches to `en` and back to `uk`, ticks "Show only missing routes", follows "Departments" and back, opens `/cities/00000000-0000-4000-8000-000000000000/routes`, and opens the page while `catalog-service` is stopped and chooses "Try again" after the start
- Then the page shows both notes of 4.4, "Missing routes: 0", and the five categories in their order, each with its main department and, for East and West in the order of their names in the current language, the unit of 4.3 without any mark; the filter shows "There are no missing routes."; the reload stays on the page; the links lead to the pages of the same city; the unknown address shows "This city does not exist." and "All cities"; the stopped service gives an error with "Try again", which then shows the page. By an automated test, reading `routing-rules` and `units` with `limit=2` over all pages gives each category and each unit of 5.2 exactly once. Loading and empty states are proved by stories.

**AC-03** (P1) ← ADM-06, LIF-01, LIF-08, LIF-09, D-01, D-04, D-09
- Given in City A an `OPEN` complaint W1 and a `CLOSED` complaint W2 of R1 in "Road surfacing" in West, and an `OPEN` complaint X of R1 in "Repair works" in West
- When PL sets the route of "Road surfacing" in West to "Repair service" and, after the message, R2 submits N in "Road surfacing" in West and another, M, in East; PA-A transfers X to "Road surfacing"; R1 reopens W2
- Then the message is the "Saved" text of 4.4 with "Road surfacing" and West; the row shows "Repair service" with "Not the main department"; N and X are in the unit of "Repair service" in West; M is in the unit of "Road service" in East; W1 and W2 stay in the unit of "Road service" in West, W2 open again.

**AC-04** (P1) ← ADM-06, LIF-02, D-02, D-04, D-06
- Given in City A an `OPEN` complaint W1 of R1 in "Road surfacing" in West and an `OPEN` complaint X in "Repair works" in West
- When PL opens the route of "Road surfacing" in West, chooses "No unit" and saves; R2 submits N in this category in West; PA-A tries to transfer X to "Road surfacing", and to send N on without changing category or district; a district "North" is then added to the geo database and synchronised
- Then the warning of 4.4 is in the dialog before "Save"; after it the message is "Removed", the row shows "No unit" and "Missing route" and the number is 1; N is accepted, has no unit and is in "Unrouted"; both transfers get 409 `CONFLICT` with `districtId` `NO_DEPARTMENT` and change nothing; W1 keeps its unit; after the synchronisation North has a route of "Road surfacing" to "Road service" and West still has none.

**AC-05** (P2) ← ADM-06, LIF-02, LIF-08, D-04, D-08, D-20
- Given the route of "Road surfacing" in West removed and a complaint N of R2 in "Unrouted" for this category and district
- When PL sets the route to "Road service", R1 submits M in the same category and district, and PA-A then sends N on without changing category or district
- Then the message is the "Saved, was missing" text of 4.4; the mark is gone and the number is 0; M is in the unit of "Road service" in West; N had no unit until PA-A sent it on and is then in the same unit.

**AC-06** (P2) ← ADM-06, ADM-04, D-07, D-08, D-19
- Given City A with East `HIDDEN` and synchronised, and "Electrical problems" disabled
- When PL sets the route of "Road surfacing" in East to "Repair service", removes that of "Plumbing problems" in East and that of "Electrical problems" in West; then East is set `ACTIVE` and synchronised, PL enables "Electrical problems", and R2 submits a complaint in "Road surfacing" in East
- Then while East is hidden its rows are marked "Hidden district" and none of them "Missing route", "Electrical problems" is marked "Disabled" and its West row "Missing route", and the number is 0; with the filter only that row is shown. After East returns the number is 1 ("Plumbing problems" in East); after enabling it is 2; the complaint is in the unit of "Repair service" in East.

**AC-07** (P2) ← ADM-06, D-03, D-06
- Given City A with a third district North synchronised, the route of "Road surfacing" in West set to "Repair service" and that in East removed
- When PL edits "Road surfacing", chooses "Electrical service" as main department and saves, then opens "Routes"
- Then the form showed the new text of 4.4 ("Shown when another department is chosen"); West still leads to "Repair service", East still has no unit, and North leads to "Electrical service"; only West is marked "Not the main department" and only East "Missing route".

**AC-08** (P1) ← ADM-06, D-01, D-07, D-13, D-18
- Given City A with G added, C "Road surfacing" and its West route to "Road service"
- When PL opens the West route; then sends `PUT` with the right `seenUnitId` and as `unitId` in turn: the unit of "Repair service" in East, a unit of City B, a random UUID, `"abc"`; without `unitId`; without `seenUnitId`; with a district of City B and with an unknown category in the path; then, with a dialog open and G's West unit chosen, G is deleted in a second window and the first one saves; last, a tester points the West route of "Repair works" to the East unit of "Repair service" and PL reloads
- Then the list offers "No unit" and exactly the West units of the six departments; the first four calls get 400 `VALIDATION_FAILED` with `unitId` `INVALID`, the next two 400 with `unitId` `REQUIRED` and `seenUnitId` `REQUIRED`, the last two 404 `NOT_FOUND`, and nothing changes; the save with G gets the "Unit refused" text at the field, stores nothing and G leaves the list; the changed row shows "Repair service, East District (another district)" and its dialog offers only West units, with nothing chosen.

**AC-09** (P2) ← ADM-06, D-07, D-19, D-22
- Given G in City A, East `HIDDEN`, "Electrical problems" disabled, and two routes set to G: "Road surfacing" in West and "Electrical problems" in East
- When PL tries to delete G and confirms; opens "Routes", changes the first route to "Road service" and removes the second; and deletes G again
- Then the first deletion is refused with the new "Refusal: routes lead to it" text of 4.4 (API: 409 `CONFLICT`, `routes`: `INVALID`) and nothing changes; both routes to G are on the page, marked "Not the main department"; the second deletion succeeds. By an automated test, a deletion of G and a change that routes to G are sent at once: exactly one succeeds, the other gets 409 `routes` or 400 `unitId`, and no route leads to a deleted department.

**AC-10** (P2) ← D-10, D-11, D-14
- Given two admin windows A and B on "Routes" of City A
- When B opens the West route of "Road surfacing", A sets it to "Repair service", and B saves "Electrical service"; B then saves the East route of this category after A has only renamed the category; B opens the East route, A changes the main department so that this route moves, and B saves; B opens a route of a category that A then disables and deletes, and saves; by an automated test, two changes of one route with the same `seenUnitId` are sent at once
- Then B's first save gets 409 `VERSION_CONFLICT`, "The route has changed in the meantime. Nothing of yours was saved. Check the current data.", and the route stays at "Repair service"; the East save after the rename succeeds; the save after the move gets the same 409; the save for the deleted category gets 404 with "This category no longer exists." (`uk`: "Цієї категорії вже немає."); of the two simultaneous changes one gets 200 and one 409.

**AC-11** (P2) ← ADM-10, D-12, invariant 7
- Given PL and City A
- When PL sets the West route of "Road surfacing" to "Repair service", saves it once more unchanged, sends a refused change (the East unit), removes the route and sets it to "Road service"
- Then `catalog_audit_log` has exactly three new rows with `entity_type` `CATEGORY`, `entity_id` of "Road surfacing", `action` `routed`, PL's staff ID, the city and the time; their `old_value` and `new_value` are `{districtId, unitId}` with the West district and, in order, Road service to Repair service, Repair service to `null`, `null` to Road service; `category.version` is unchanged. By an automated test, when the record cannot be written, the route does not change.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-05, D-05, D-22
- Given City A with four districts and a category whose name has 80 characters, the panel in `uk` and in `en`, a window 360 px wide (360 x 640 for a failed save), keyboard only
- When PL goes to "Routes", turns the filter on and off, changes a route, removes one, cancels a dialog, gets a refused unit and a save that fails with a general error, and opens the category form, the refused department deletion and the help files
- Then every new or changed text is in the chosen language and equals 4.4; nothing needs horizontal scrolling; every control works by keyboard; row buttons are named "Change: {category}, {district}"; marks are text; the removal warning is announced; after a finished action or a 409 the focus is on the screen heading and the message is in the window; after "Cancel" the focus is on the opening button; after a refused unit the focus is on the field, and after a general error the focused button is in the window; new stories have no axe A or AA violation; `routes.md` exists in `uk` and `en` with the content of 5.6, and `categories.md` and `departments.md` have the new sentences of 5.6.
