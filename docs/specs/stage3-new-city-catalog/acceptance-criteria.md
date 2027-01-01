# Acceptance criteria: stage3-new-city-catalog (slice 12b-2b)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run.

## What replaces earlier criteria

The locked file of 12b-2a (`stage3-new-city`) is not edited. These parts of it no longer hold (D-10):

- **AC-09:** "the page of a city that is not open shows `closedNewTitle` and `closedNewText`" now holds only for a city without a map, with the new `closedNewText`. The dialog text `openText` and the success text `opened` are those of `spec.md` 4.7.
- **AC-10:** the text `next` is that of `spec.md` 4.7.
- **AC-11:** the text of the article "Adding a city" and the sentence about a new city before the steps in `panel-first-steps` are those of `spec.md` 4.8.

The sentences of the `settings` and `rejection-reasons` articles that a city which is not published has no such page are replaced by those of `spec.md` 4.8. Everything else stays valid.

## Test conditions

**City P** is a city added through the API by the test (as "City N" of 12b-2a, two districts from the stand-in) whose first map the test has published, not opened. **City N** is the same without a map. The catalog reads every `CATALOG_SYNC_SECONDS`; "within the catalog interval" means at most 2 minutes at the default (DF-02). Texts named by a key are those of `spec.md` 4.7, in `uk` and `en`.

## Criteria

**AC-01** (P1) ← D-01
- Given city P, city N, an open city and a city that was opened and disabled
- When `GET /internal/prepared-cities` of `geo-service` is called with `GEO_CATALOG_TOKEN`, without a credential, with the gateway's, the analytics, identity and complaint tokens and a wrong one; when `GEO_CATALOG_TOKEN` is used on the other routes of `geo-service` that need a credential; and when `geo-service` or `catalog-service` reads its settings without `GEO_CATALOG_TOKEN` or with it equal to another token of `spec.md` 5.2
- Then only the catalog token gets 200, listing P with exactly the IDs and names of its two active districts and none of the other three cities; every other credential gets 401; the catalog token gets 401 elsewhere; a missing or equal value stops the start with an error that names the variable and holds no value. `.env.example` has the line `GEO_CATALOG_TOKEN=<generate>`.
- Observed by: API (bypass); contract; unit (settings, `.env.example`).

**AC-02** (P1) ← D-02, D-08, ADM-01, ADM-06
- Given a platform admin and city P just published
- When the catalog interval has passed and the admin reads the six pages of P and of N
- Then P has 5 categories and 5 departments, a unit of each department in both districts (10), a route of each category in both districts to its main department (10), the initial settings, 4 rejection reasons and every threshold 20; every read and change of N answers 404. The migration only adds `city.awaits_opening` (default false) and changes no row.
- Observed by: API; unit (migration, one transaction for a city).

**AC-03** (P1) ← D-02, ADM-06, ADM-08, ADM-10, ROLE-02
- Given city P in the catalog
- When a platform admin adds, edits, disables, enables and deletes a category; adds, renames and deletes a department; changes and removes a route; saves the settings; adds, renames and disables a rejection reason; changes a threshold; repeats one change with an old version; and when a guest, a resident, an executor, a controller and a portal admin try the same reads and changes, and the platform admin a change without the CSRF header
- Then each change of the platform admin succeeds with the answers and refusals of an open city and writes its one row of `catalog_audit_log`; the old version gets 409; guest and resident get 401, other staff 403, no CSRF 403, and after a refusal nothing is changed or logged.
- Observed by: API.

**AC-04** (P1) ← D-03, ADM-01
- Given city P in the catalog, with the IDs of one category and district of it
- When the public `categories`, `units`, `limits` and `rejection-reasons` of P, and the internal `units`, `structure`, `filters`, `file-limits` and `submission-rules` of P with their callers' tokens, are read; when P is looked for in the public city list and its districts; and when a role in P is requested
- Then all nine reads answer 404 `NOT_FOUND`, the same answer as for an unknown city; P is not in the list and its districts answer 404; the role is refused as before this slice.
- Observed by: API; contract (provider state "prepared city"); unit (refusal by audience).

**AC-05** (P1) ← D-05, ADM-06
- Given city P in the catalog, the test holding the catalog's row of P so that it cannot be counted open, and a resident with a ready photo
- When the platform admin opens P, the resident sends a complaint about a building of P in one of its categories, the pages of P are read, the test releases the row, and after the catalog interval the same complaint is sent again with the same key
- Then the first send gets 502 `UPSTREAM_UNAVAILABLE` and no complaint is saved; the admin's pages answer 200 during the hold; the second send gets 201 and the complaint has the unit of that category's route in the building's district, not "Unrouted".
- Observed by: API; unit (`published` set and the mark cleared in one transaction; `submission-rules` refuses a prepared city).

**AC-06** (P1) ← D-02, D-06, ADM-01
- Given city P where the admin has deleted one category, added one, removed one route, sent another route to the unit of a second department, set the resolution deadline to 3 days and added a rejection reason
- When P is opened and the catalog interval has passed, and a resident sends a complaint in the category with the changed route
- Then all these changes are still there, the deleted category and the removed route have not come back, nothing is doubled (same counts as before the opening), and the complaint is with the unit of the changed route with a deadline of 3 days. A city P with a removed route and no enabled category is still opened (200).
- Observed by: API.

**AC-07** (P2) ← D-03, D-04, ADM-01
- Given a city that was opened, got a changed category, and was disabled
- When the platform admin reads and changes its six pages, its internal `units` and `filters` and its public `rejection-reasons` are read, and it is enabled again
- Then all admin reads and changes answer 404 and nothing is changed or logged; `units`, `filters` and `rejection-reasons` answer 200 as before this slice; after enabling the pages work with the changed category. A city opened and disabled between two runs of the catalog ends with closed pages.
- Observed by: API; unit (a city on neither list loses the mark).

**AC-08** (P2) ← D-07, ADM-04, ADM-06
- Given city P in the catalog with one removed route and one renamed department, not open
- When a second map is published that has a new district and no longer has one of the first two, and the catalog interval passes
- Then the new district has a unit of each department and a route of each category to its main department; the vanished district and its units stay stored, and the admin reads show the district as not active (marked hidden on "Routes"); the removed route of the remaining district stays removed and the department keeps its new name.
- Observed by: API; unit.

**AC-09** (P2) ← D-01
- Given the synchronisation with a stand-in for `geo-service` that has an open city and a prepared city
- When the reading of prepared cities fails (unreachable, timeout, 401, 404, a wrong shape, a district twice); when the districts of a city just opened cannot be read; when a city is on both lists; and when saving the prepared city fails
- Then the prepared reading happens before the public list; in every failure of it the open city is applied, the run is `APPLIED`, readiness is reached and no prepared city changes or loses its mark; the just opened city keeps its mark and stays unpublished; a city on both lists is published without the mark; a failed save leaves the other city applied. The log line holds counts, IDs and kinds of errors only.
- Observed by: unit; contract.

**AC-10** (P2) ← D-08, D-09, ADM-01
- Given the panel in `uk` and `en` with mocked answers: a city not open without a map, one not open with a map, an enabled and a disabled city
- When the list, the six addresses of each city, "Open" on the city with a map, adding a department on "Departments", and the published first map on "Map update" are used
- Then only the names of the enabled city and of the city with a map are links; the six pages of the city with a map open with `pageNotice`, and an enabled city has none; while the catalog answers 404 they show "not ready yet" and "Try again", which then opens the page; without a map they show `closedNewTitle` and `closedNewText`; the disabled city is as before; the dialog shows `openText`, success shows `opened`, an added department of the city not open shows `addedNotOpen` and of an open city the present message; the map page shows `next`.
- Observed by: Storybook.

**AC-11** (P3) ← D-06, D-09, DOC-05
- Given the interface texts and the help in `uk` and `en`
- When they are read
- Then the texts of `spec.md` 4.7 are in both languages word for word, the article "Adding a city" and the changes of `panel-first-steps`, `settings`, `rejection-reasons`, `departments` and `map-update` are those of `spec.md` 4.8, and the names in bold of these articles are interface texts.
- Observed by: unit (text and help checks).

## Non-functional

**AC-NFR-01** (P2) ← NFR-02, NFR-03
- Given the list with a city that has a map and is not open, its six pages with the notice, the "not ready yet" page and the closed page of a city without a map, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no A or AA violation without an opt-out; nothing needs sideways scrolling; the link of the city and of each page is reached and opened with the keyboard; the notice is text, not told by colour alone.
- Observed by: Storybook.
