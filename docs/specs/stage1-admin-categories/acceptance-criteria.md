# Acceptance criteria: stage1-admin-categories (slice 8a-1)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- A local or disposable test environment with `db:seed` and `SEED_SECOND_CITY=true`. City A "Test City" (`11111111-1111-4111-8111-111111111111`), districts West and East, the five initial categories. The panel is at `http://localhost:5175`, the portal at `http://localhost:5174`.
- PL platform admin with 2FA set up and recovery codes. EX-W, EX-E, CTRL-A and PA-A have 2FA set up. Portal admin PA-A, controller CTRL-A, executor EX-W (units of West), executor EX-E (units of East), residents R1 and R2. N: a staff member approved as executor, with a password set, who has never signed in.
- On `localhost` all applications share the staff session cookie: use one browser profile per person. Two admins at once: two profiles, both PL.
- A change in the geo database reaches the catalog within about a minute. Testers may, in a disposable environment: set a district `HIDDEN` and back to `ACTIVE`; insert a district into the geo database; stop or start a service; set `STAFF_SESSION_WARNING_SECONDS`; read any table. Otherwise the database is only read, except where a criterion attempts a refused change.
- Admin API calls by hand go to the gateway with a signed-in staff cookie, `Origin: http://localhost:5175` and `x-msrp-csrf: 1`.
- A criterion that counts the categories of City A starts from a fresh seed (the five initial ones).
- "Nothing changes" means: no row of `category`, `routing_rule` or `catalog_audit_log` differs.

## Criteria

**AC-01** (P1) ← D-06, D-22, STF-04
- Given an installation upgraded from the previous slice: an `.env` without `ADMIN_PANEL_URL`, `VITE_SERVICE_PORTAL_URL` and `COMPLAINT_CATALOG_TOKEN` and with its old `ALLOWED_ORIGINS` line, then `pnpm infra:up`, the migrations and a start; PL and N
- When PL opens `/cities/11111111-1111-4111-8111-111111111111`, signs in with email, password and the code of the app, signs out, signs in again with a recovery code, ends the session by signing out of the portal in the same profile and then opens a category's "Edit" or reloads; and N signs in with the right password in the panel
- Then PL lands on the categories of City A the first time and on the list of cities after signing in with the recovery code; "Sign out" and the ended session lead to the sign-in screen, the latter with "Your session has ended, so you need to sign in again."; a wrong password shows "Wrong email or password."; with `STAFF_SESSION_WARNING_SECONDS=1790` the idle warning with "Stay signed in" appears after about 10 seconds without a request; N sees "Two-step verification is needed" with a link to the portal, gets no key or QR code, and can afterwards set up 2FA in the portal as usual.

**AC-02** (P1) ← ROLE-01, ROLE-02, ROLE-04, D-18, D-20, D-22
- Given a guest, R1, EX-W, CTRL-A, PA-A and PL, and a category X of City A
- When each calls the five routes of 5.2 with otherwise valid data, each staff member signs in to the panel, PL repeats the `POST` without `x-msrp-csrf`, and `GET /internal/categories/{X}/complaints` is called on `complaint-service` without a credential and with the gateway's, and through the gateway
- Then the guest and R1 get 401 `UNAUTHENTICATED` and EX-W, CTRL-A and PA-A 403 `FORBIDDEN` on every route, and nothing changes; PL is not refused; EX-W, CTRL-A and PA-A see in the panel only "No access" with "Only a platform administrator can use the admin panel.", a link to the portal and "Sign out"; the `POST` without the header gets 403 `CSRF_REJECTED`; the internal address answers 401 directly and 404 through the gateway.

**AC-03** (P2) ← ADM-06, D-19
- Given PL, City A with "Road surfacing" disabled, and a second published city
- When PL opens `/`, chooses City A, reloads the page, switches to `en` and back to `uk`, and opens `/cities/00000000-0000-4000-8000-000000000000`; and the list is shown while `catalog-service` is stopped and then started again
- Then both cities are listed; City A shows its categories in their order with name, examples, main department and "Enabled" or "Disabled" ("Увімкнена" / "Вимкнена") as text, the disabled one included; the reload stays on City A; the unknown address shows "This city does not exist." and "All cities"; while the service is stopped an error with "Try again" is shown, and "Try again" shows the list after the start. The loading and empty states are proved by stories.

**AC-04** (P2) ← ADM-06, LIF-01, D-11, D-14
- Given City A with district East set `HIDDEN` and synchronised
- When PL adds name "Вуличні меблі" / "Street furniture", examples "Зламана лавка" / "Broken bench", main department "Road service"; East is set `ACTIVE` again and synchronised; then R1 submits one complaint in this category in West and one in East
- Then the message "Category added: Street furniture." appears, the category stands last and is enabled, and R1's form offers it with these examples; the West complaint is in the unit "Road service" of West and the East one in "Road service" of East, and EX-W and EX-E each see theirs. A district added to the geo database after the category gets a route of this category to its "Road service" unit (checked in `routing_rule`).

**AC-05** (P2) ← CMP-02, D-09, D-12
- Given City A with "Road surfacing", disabled
- When PL adds a category, in turn, with: an empty English name; a name of 1 character; of 81 characters; examples of 201 characters; no department; the names `  дорожнє   ПОКРИТТЯ ` / "Curbs"; and then with names of exactly 2 and exactly 80 characters and examples of exactly 200; and saves an edit of "Repair works" with the English name "road SURFACING"
- Then each wrong attempt is refused at its field with the text of 4.4 (API: 400 `VALIDATION_FAILED`, or 409 `CONFLICT` with `errors` `name.uk` or `name.en`, reason `REUSED`), everything typed stays, and nothing changes; the duplicate message is "A category with this name already exists. If it is disabled, enable it."; the two exact-limit additions succeed; a name typed with extra spaces is saved trimmed with single spaces.

**AC-06** (P2) ← ADM-06, LIF-08, D-03, D-13
- Given in City A an `OPEN` complaint W1 and a `CLOSED` complaint W2 of R1 in "Road surfacing" in West
- When PL renames the category to "Покриття доріг" / "Road pavement", changes the examples, chooses the main department "Repair service" and saves; then R1 submits W3 in this category in West and reopens W2
- Then the edit form showed the hint about old names and, after the department was chosen, the warning about new complaints; W3 carries "Road pavement" and is in "Repair service" of West; in East the route also leads to "Repair service"; W1 and W2 keep "Road surfacing" on their pages and their unit "Road service", also W2 after reopening.

**AC-07** (P1) ← ADM-07, API-14, D-04, D-15, D-24
- Given in City A an `OPEN` complaint W1 and a `CLOSED` complaint W2 of R1 in "Road surfacing" in West, R2 with a filled, unsent form in that category, and an `OPEN` complaint V1 of another category in a unit of EX-W
- When PL disables it after confirming; R2 sends; R1 tries to submit in it through the API; EX-W takes W1 and tries to transfer V1 into it; R1 reopens W2; then PL disables every other enabled category of City A one by one, and finally enables "Road surfacing" and R2 sends again
- Then R2's sending is refused with "This category is no longer available. Choose another one.", text and files stay; the API answers 422 `CATEGORY_DISABLED`, and so does the transfer; no complaint is added; W1 is taken and can be resolved, W2 reopens, both keep name and unit; the disabling of the last enabled one, and no earlier one, warns "This is the last enabled category. Residents will not be able to report problems in this city." and still succeeds; residents then see "No categories are available for this city."; after enabling, a newly opened form offers the category, and R2's sending again from the kept form adds the complaint in the unit "Road service" of West.

**AC-08** (P2) ← ADM-06, ADM-07, D-01, D-02, D-16
- Given in City A three new categories: E without complaints, F with one `REJECTED` complaint, and G whose only complaint has been transferred to another category
- When PL tries `DELETE` on E while it is enabled; disables E, F and G; deletes E at once; and after 15 seconds deletes E, F and G
- Then the enabled one is refused with 409 `CONFLICT` (`status`); the immediate deletion shows "A category can be deleted 10 seconds after it was disabled at the earliest. Try again shortly."; after the wait E and G are gone from the panel, the resident list and `routing_rule`, with "Category deleted: …"; F stays with "There are complaints in this category, so it cannot be deleted. Keep it disabled."; the complaint once in G still shows G's name in its history. An automated test with a test clock shows the refusal at 9.999 s and the success at 10.000 s. A deleted initial category does not come back with the next synchronisation.

**AC-09** (P1) ← ADM-07, D-02, D-16
- Given a disabled category E of City A without complaints, disabled more than 10 seconds ago
- When (a) `complaint-service` is stopped and PL deletes E; (b) it is started again and E is deleted; and, by automated tests, (c) a submission and, separately, a transfer pass their check just before E is disabled and are held before saving for 3 s, or for longer than their answer time, and E is deleted 10 s after the disabling; and (d), also by an automated test, PL enables E while the deletion waits for `complaint-service`
- Then (a) answers 503 `SERVICE_UNAVAILABLE` with "Could not check whether the category has complaints. Nothing was deleted. Try again later.", nothing changes, and disabling another category still works; (b) succeeds; in (c) the one held 3 s is saved and the deletion answers 409 (`complaints`), the one held too long is not saved and the deletion succeeds, so no complaint ever has a category that does not exist; (d) the deletion answers 409 `VERSION_CONFLICT` and E stays enabled with its routes.

**AC-10** (P2) ← D-17
- Given two admin windows A and B showing "Repair works" at the same version
- When A renames it to "Repairs" / "Ремонт" and then B, without reloading, saves other examples; a third window C, open since before A's change, then tries "Disable"; and A deletes a disabled category that B then edits
- Then B's save and C's "Disable" get 409 `VERSION_CONFLICT` and the message "The category has changed in the meantime. Nothing of yours was saved. Check the current data.", the list shows A's data and nothing of B or C is stored; B's edit of the deleted one gets 404 with "This category no longer exists."; two simultaneous `POST` requests with the same names create one category and the other gets 409.

**AC-11** (P2) ← D-05, ADM-10, invariant 7
- Given PL and City A
- When PL adds a category, changes its main department, disables it, enables it, disables it and deletes it; saves one edit without changing anything; and one addition is refused for a duplicate name (which adds no row for anything)
- Then `catalog_audit_log` holds for this category exactly six rows, `created`, `updated`, `disabled`, `enabled`, `disabled`, `deleted`, each with PL's staff ID, the city, the category ID, the time and the old and new values (no old value for `created`, no new one for `deleted`; `routes` for the department change and the deletion, holding all routes of the category, before and after); by an automated test, when the record cannot be written, neither the category nor its routes change; an `UPDATE`, `DELETE` or `TRUNCATE` of the table in the database is refused.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-05, D-08
- Given the panel in `uk` and in `en`, a window 360 px wide, keyboard only
- When PL goes through sign-in, the choice of a city, adding with a field error, editing, disabling, enabling and deleting
- Then every text is in the chosen language and equals 4.4; nothing needs horizontal scrolling; every control is reachable and usable by keyboard, a dialog takes the focus and gives it back, or, when the button that opened it is gone, puts it on the heading of the screen, errors and results are announced, and row buttons name their category ("Edit: Road surfacing"); the stories of the panel have no axe A or AA violation; `docs/help/uk/categories.md` and `docs/help/en/categories.md` exist with the content of 5.8.
