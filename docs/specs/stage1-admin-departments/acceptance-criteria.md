# Acceptance criteria: stage1-admin-departments (slice 8a-2)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- As in the criteria of 8a-1: a local or disposable environment with `db:seed` and `SEED_SECOND_CITY=true`; City A "Test City" (`11111111-1111-4111-8111-111111111111`) with districts West and East; panel `http://localhost:5175`, portal `http://localhost:5174`; the same people PL, PA-A, CTRL-A, EX-W, EX-E, R1, R2; one browser profile per person; testers may set a district `HIDDEN` and back, insert a district into the geo database, stop or start a service and read any table; API calls by hand as described there. A change in the geo database reaches the catalog within about a minute.
- City A starts with the departments "Public amenities", "Plumbing service", "Electrical service", "Road service", "Repair service" ("Служба благоустрою", "Сантехнічна служба", "Електрослужба", "Дорожня служба", "Ремонтна служба"), each the main department of one category. A criterion that counts them starts from a fresh seed.
- G is a department added by the test: "Служба озеленення" / "Green spaces service". "The unit of G in West" is the unit of this department in that district.
- Only for AC-07 may a tester change a row of `routing_rule` by hand.
- "Nothing changes" means: no row of `department`, `unit`, `category`, `routing_rule` or `catalog_audit_log` differs.

## Criteria

**AC-01** (P1) ← ADM-06, ROLE-01, ROLE-02, ROLE-04, D-17, D-22
- Given a guest, R1, EX-W, CTRL-A, PA-A and PL, and a department D of City A
- When each calls `GET` and `POST /admin/cities/{A}/departments`, `PUT` and `DELETE /admin/departments/{D}` with otherwise valid data, each staff member opens `/cities/{A}/departments` in the panel, and PL repeats the `POST` without `x-msrp-csrf`
- Then the guest and R1 get 401 `UNAUTHENTICATED` and EX-W, CTRL-A and PA-A 403 `FORBIDDEN` on every route, and nothing changes; PL is not refused; EX-W, CTRL-A and PA-A see "No access"; a signed-out PL who opens that address and signs in lands on it; the `POST` without the header gets 403 `CSRF_REJECTED`.

**AC-02** (P2) ← ADM-06, D-13, D-19
- Given PL, City A with "Road surfacing" disabled and G added
- When PL opens the categories of City A, follows "Departments", reloads, switches to `en` and back to `uk`, follows "Categories", opens `/cities/00000000-0000-4000-8000-000000000000/departments`, and opens the department page while `catalog-service` is stopped and chooses "Try again" after the start
- Then the six departments are listed in their order, G last; "Road service" shows "Road surfacing (disabled)" ("Дорожнє покриття (вимкнена)") and G "No categories" ("Немає категорій"); the reload stays on the page; both links lead to the page of the same city; the unknown address shows "This city does not exist." and "All cities"; the stopped service gives an error with "Try again", which then shows the list. Loading and empty states are proved by stories.

**AC-03** (P1) ← ADM-06, D-04, D-09, D-10, D-21
- Given City A with district East set `HIDDEN` and synchronised
- When PL adds G; R2 at once requests executor access for the unit of G in West and PA-A approves; East is set `ACTIVE` and synchronised; PL chooses G as main department of "Road surfacing"; R1 submits one complaint in this category in West and one in East; a new district is then added to the geo database
- Then the message is exactly the "Added" text of 4.4 for G; `unit` holds a unit of G for West and for East as soon as the addition has answered, and no route leads to them yet; the public unit list has G in West at once and in East only after East returned; the request and approval succeed; the West complaint is in the unit of G in West, seen by the new executor, and the East one in the unit of G in East; the new district gets exactly one unit of G and a route of "Road surfacing" to it.

**AC-04** (P2) ← ADM-06, D-10, D-14
- Given an integration test with the synchronisation running against a published city
- When a department is added (a) while a run that inserts a new district is held before its commit, (b) while a run that reactivates a hidden district is in progress; and (c) a department is deleted while a run that inserts a district is held before its commit
- Then every run and every admin call succeeds; after the next run each department that is not deleted has exactly one unit in every district; in (c) no unit of the deleted department is active and no route leads to it.

**AC-05** (P2) ← ADM-06, D-07, D-08, D-25
- Given City A
- When PL adds a department, in turn, with: an empty English name; a name of only zero-width spaces; a name of 1 character; of 81 characters; `  дорожня   СЛУЖБА ` / "Curbs"; then with names of exactly 2 and exactly 80 characters; with the name of the category "Road surfacing"; and saves an edit of "Repair service" with the English name "road SERVICE"
- Then each of the first five and the last is refused at its field with the text of 4.4 or `fieldError.REQUIRED` (API: 400 `VALIDATION_FAILED`, or 409 `CONFLICT` with `name.uk` or `name.en`, `REUSED`; the duplicate text is "A department with this name already exists."), everything typed stays and nothing changes; the other three additions succeed, and a name typed with extra spaces is saved trimmed with single spaces.

**AC-06** (P2) ← ADM-06, D-03
- Given in City A an `OPEN` complaint W1 and a `CLOSED` complaint W2 of R1 in "Road surfacing" in West, a complaint W3 transferred from that unit to a unit of "Repair service", and EX-W holding the unit of "Road service" in West
- When PL renames "Road service" to "Служба доріг" / "Highways service"
- Then the edit form showed the hint of 4.4; "Changes saved: Highways service." appears; W1, W2, their filter entry, W3's history, EX-W's entry in the staff list, the public unit list and the category card of "Road surfacing" show the new name; the complaints keep their unit ID and their category name; the audit record holds the old name.

**AC-07** (P1) ← ADM-06, D-06, D-11
- Given G in City A and, in turn: (a) an enabled category with G as main department; (b) only a disabled one; (c) no category, but one route changed by hand to lead to a unit of G
- When PL tries to delete G in the panel and confirms, each time
- Then the dialog stays with the refusal of 4.4: for (a) and (b) "categories use it" (API: 409 `CONFLICT`, `categories`), for (c) "routes lead to it" (409 `CONFLICT`, `routes`); nothing changes; after the category got another main department, or the route was set back, the deletion succeeds.

**AC-08** (P1) ← ADM-06, ADM-04, LIF-08, LIF-09, STF-03, D-01, D-05, D-12, D-16
- Given in City A an `OPEN` complaint W1 and a `CLOSED` complaint W2 of R1 in the unit of "Road service" in West, EX-W holding that unit, an `OPEN` complaint W4 in the unit of "Road service" in East, which no staff member holds (EX-E neither), a pending executor request P naming the West unit, and "Road surfacing" moved to "Repair service"
- When PL deletes "Road service" after reading the confirmation; then somebody requests access for the West unit through the API, PA-A approves P unchanged, tries by API calls to give the West unit to EX-E and the East unit to anybody, saves EX-W's role unchanged; EX-W takes and closes W1; R1 reopens W2; R1 submits a new complaint in "Road surfacing" in West; PA-A tries to transfer W4 with the same category and district and then with another category
- Then the dialog showed the delete title and warning of 4.4, and "Department deleted: Road service." appears with no waiting time; the department is in no admin list or department choice and its units are not in the public unit list; the request, the approval and both assignments get 400 with `unitIds`; EX-W's role is saved and keeps the unit; W1 is closed and W2 is open again in the same unit; queue, card, filter and staff list show it as "Road service, <district> (inactive)"; the new complaint is in the unit of "Repair service" in West; the first transfer of W4 is refused with 400 `categoryId` and the second moves it to the unit of the other category.

**AC-09** (P2) ← ADM-06, D-01, D-14, D-21
- Given G deleted in City A, while EX-W still holds its unit in West
- When a new district is added to the geo database and synchronised, and PL then adds a department with the same names as G
- Then the new district gets no unit of the deleted G; the new department is accepted and has new unit IDs in every district, and EX-W holds none of them; G stays deleted. By an automated test, the last department of a city can be deleted once no category is left, and the next synchronisation with a new district succeeds and restores no department.

**AC-10** (P2) ← D-15
- Given two admin windows A and B showing the same version of G
- When A renames G and then B, without reloading, renames it too and afterwards tries to delete another department that A has meanwhile renamed; A deletes G while B edits it; by an automated test, two additions with the same names are sent at once, and a deletion of a department and a category change that chooses it are sent at once
- Then B's save and B's deletion get 409 `VERSION_CONFLICT` with "The department has changed in the meantime. Nothing of yours was saved. Check the current data." and nothing of B is stored; B's edit of the deleted G gets 404 with "This department no longer exists."; one department is created and the other request gets 409 `REUSED`; in the last race exactly one succeeds, and the other gets 409 `categories` or 400 `departmentId`, so no category has a deleted department.

**AC-11** (P2) ← D-18, ADM-10, invariant 7
- Given PL and City A
- When PL adds G, renames it, saves once more without a change, tries to add a duplicate name, and deletes G
- Then `catalog_audit_log` holds for G exactly three rows with `entity_type` `DEPARTMENT`, `created`, `updated`, `deleted`, each with PL's staff ID, the city, G's ID and the time; `created` has no old value and lists name and one unit per district, `updated` has old and new name, `deleted` has no new value and lists name and units; the duplicate adds no row; by an automated test, when the record cannot be written, no department or unit changes.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-05, D-04, D-20
- Given the panel in `uk` and in `en`, a window 360 px wide (and 360 x 640 for a failed save), keyboard only
- When PL goes to the department page, adds with a field error and then correctly, edits, meets a save that fails with a general error, meets a refused deletion and deletes
- Then every text is in the chosen language and equals 4.4; nothing needs horizontal scrolling; every control is reachable and usable by keyboard; row buttons name their department; the delete warning is the dialog's accessible description; the name fields have `lang="uk"` and `lang="en"`; after a failed save the focused button is in the window; after a finished action the focus is on the screen heading and the message is in the window, after "Cancel" the focus is back on the opening button; the new stories have no axe A or AA violation; `departments.md` exists in `uk` and `en` with the content of 5.6, and `staff-management.md` names the third reason in both.
