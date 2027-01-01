# Acceptance criteria: stage3-cities (slice 12a-1)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "C-", "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

## What replaces earlier criteria

- `stage2-threshold-state` AC-NFR-02: with the admin pool of `geo-service` the sum of connections is **122**, not 120 (O-6). The limit 200 and the rest stay.
- `stage1-look-admin` AC-03: the cities stand in the standard list of the panel (table or cards) with state, time zone and buttons, not in a block of links; disabled cities are listed too. The order by name, the link of an enabled city to its categories (at least 44 px high) and the states without cities and with a stopped service stay (O-8).

Everything else of them stays valid.

## Test conditions

PL is a platform admin. **City A** and **City B** are cities made by the test (`ownCity()`), with two districts, one building each, zone `Europe/Kyiv`. Names written below carry a run marker in the test. **read** is `GET /api/v1/admin/cities`, **change** is `PUT /api/v1/admin/cities/{cityId}` with `{version, name, timezone, enabled}`, both through `api-gateway`; a "change of the name" keeps the other values.

## Criteria

**AC-01** (P1) ← ADM-01, ROLE-01, ROLE-02
- Given City A, a guest, a resident, an executor, a controller, a portal admin and PL
- When each calls read and a valid change of City A, PL also a change without `x-msrp-csrf` and a change of `00000000-0000-4000-8000-000000000000`; the two admin paths are called on `geo-service` itself without the gateway's token and with an invented assertion; and the public reads of `geo-service` (cities, districts, search, object, segments, nearby, both health checks) are called without any credential
- Then guest and resident get 401 `UNAUTHENTICATED`, executor, controller and portal admin 403 `FORBIDDEN`, PL without the header 403 `CSRF_REJECTED`, the unknown city 404 `NOT_FOUND`, the direct calls 401, and City A is unchanged; PL's read is 200; every public read answers as before.
- Observed by: API (also permission matrix and bypass test); contract (provider verification of `geo-service` with the guard); unit (guard).

**AC-02** (P2) ← ADM-01, D-05
- Given City A enabled and City B disabled, and PL on "/" of the panel in `uk` and `en`
- When the list is read; when it is loading; when reading fails and "Try again" is used; when there are no cities
- Then read returns both, each with `id`, `name`, `timezone`, `enabled` and `version`; the page lists both, ordered by name in the language shown, each with its state as text ("Enabled"/"Disabled", "Увімкнене"/"Вимкнене"), its time zone, "Edit" and "Disable" or "Enable"; only the name of City A is a link, to its categories. Loading shows the loading state, a failure the general error with "Try again", which reads again, and no cities "There are no published cities yet.".
- Observed by: API; contract (panel to gateway, gateway to `geo-service`); Storybook.

**AC-03** (P2) ← ADM-01, D-08
- Given City A and City B, B disabled and named `uk` "Бета", `en` "Beta"
- When PL changes the name of A to `uk` "  Нове   місто ", `en` "New Town"; then sends an empty `en`, `uk` of 1 character, `en` of 81 characters, `uk` "Мі\u0007сто" (a control character), and `en` "beta"
- Then the first change is 200 with `uk` "Нове місто", the version one higher, and read and `GET /api/v1/cities` show the new name; the others get 400 `VALIDATION_FAILED` with `name.en` `REQUIRED`, `name.uk` `TOO_SHORT`, `name.en` `TOO_LONG`, `name.uk` `INVALID`, and 409 `CONFLICT` with `name.en` `REUSED`; nothing of them is saved. A name of exactly 2 and one of exactly 80 characters are accepted. In the dialog each error stands at its field, a reused name with "A city with this name already exists.", and what was typed stays.
- Observed by: API; unit (name rules); Storybook.

**AC-04** (P2) ← ADM-01, ANL-03, D-01, D-09
- Given City A in `Europe/Kyiv` with one complaint of a resident, its `dueAt` and `timeZone` noted
- When PL changes the zone to `Asia/Tokyo`; then sends `Europe/Kiev`, `UTC`, `Etc/GMT+2`, `+02:00`, `EST`, `europe/kyiv`, `Mars/Base` and an empty string; and, for a city whose stored zone is `Europe/Kiev`, a change of the name only
- Then the first change is 200 and read and `GET /api/v1/cities` show `Asia/Tokyo`; the author still reads `timeZone` `Europe/Kyiv`, and the staff card the same `dueAt`; each refused value gets 400 `VALIDATION_FAILED` with `timezone` `INVALID` and nothing changes; the name change of the `Europe/Kiev` city is 200. The list of the dialog holds `Europe/Kyiv` and not `Europe/Kiev`, and always the present value of the city, chosen.
- Observed by: API; unit (zone list and rule); Storybook.

**AC-05** (P1) ← ADM-01, D-05
- Given City A with a category, a unit, an open complaint of a resident
- When PL changes it with `enabled: false`; and, after 2 minutes at most, with `enabled: true`
- Then while disabled, at once `GET /api/v1/cities` lacks it, `GET /api/v1/cities/{A}/districts` is 404 and a new complaint for its building is refused with 404 and not saved; within 2 minutes its public categories answer 404; the author still reads the complaint. After enabling, within 2 minutes the city, its districts, the same units as before and its categories are answered again and a new complaint is accepted.
- Observed by: API.

**AC-06** (P2) ← ADM-01, D-01, D-04, D-06
- Given the list with City A and City B enabled, and then with City A as the only enabled one, in `uk` and `en`
- When PL chooses "Disable" for A and cancels, then confirms; chooses "Enable"; opens "Edit", changes only the name and saves; opens it, changes the zone from `Europe/Kyiv` to `Asia/Tokyo`, saves, cancels the confirmation and then confirms
- Then "Disable" opens "Disable the city?" with the text of spec 4.5; only with A as the only enabled city it also shows "This is the last enabled city. Residents will have no city at all."; cancelling sends nothing and confirming sends `enabled: false`, after which "City disabled: {city}." is shown. "Enable" and a name change send at once, with no confirmation; after enabling "City enabled: {city}. Its pages open within about a minute." is shown. The zone change first shows "Change the time zone?" with the text of spec 4.5 and both zone names; cancelling returns to the form with the typed values and sends nothing; "Change time zone" sends the change. In `uk` the texts are those of spec 4.5.
- Observed by: Storybook.

**AC-07** (P2) ← ADM-01, D-10
- Given the six city pages of the panel, in `uk` and `en`
- When each is opened for a disabled city; for an enabled city that the public list or `catalog-service` does not give yet; for an ID that the admin list does not hold; and while the admin list is loading or has failed
- Then the disabled city shows "This city is disabled: {city}", its text of spec 4.5 and "All cities", no tabs and not "This city does not exist."; the city not ready shows "The pages of this city are not ready yet: {city}", its text, "Try again", which reads again, and "All cities"; the unknown ID shows "This city does not exist." as before; loading shows the loading state and a failure the general error with "Try again".
- Observed by: Storybook.

**AC-08** (P2) ← ADM-01, D-07, C-2
- Given City A with `version` v, seen by two admins
- When the first changes the name, then the second sends a change with `version` v, once with other content and once with the content now stored; the second then sends the present version with the present content; and, in the panel, a save gets 409 `VERSION_CONFLICT`, 404, 503 and 500
- Then both stale changes get 409 `VERSION_CONFLICT` and nothing changes; the unchanged one gets 200 and the version stays. A lock or time limit of the database is answered 503 `SERVICE_UNAVAILABLE` by an admin transaction that ends within 4 seconds and saves nothing. In the panel, after 409 and 404 the dialog closes, the list is read again and shows "The city has changed in the meantime. Nothing was saved this time. Check the current data." or "This city does not exist."; a 503 shows "Nothing was saved. The map of this city may be being updated. Try again later." and a 500 the general error, both in the open dialog with what was typed kept, or above the list for "Enable".
- Observed by: API (409 and unchanged); unit (rule, time limits, error mapping); Storybook. A real wait on a running import is not proven (spec 7.2).

**AC-09** (P2) ← ADM-10
- Given City A made by the test
- When PL changes its name, then its zone, disables it, enables it, then sends an unchanged, a stale and an invalid change, and the test then tries to update and to delete a row of `geo_audit_log` and to empty the table
- Then the log has exactly four rows for City A, with actions `updated`, `updated`, `disabled`, `enabled`, PL's staff ID, the time, `entity_type` `CITY`, and `old_value` and `new_value` `{name, timezone, enabled}` before and after; the three other requests add none; update, delete and truncate are refused by the database. The use case saves and records in one unit of work: if recording fails, nothing is saved.
- Observed by: API (rows read by the test); unit (use case with a stand-in store and a set clock).

**AC-10** (P1) ← NFR-07, ADM-10, ADM-01, C-1
- Given the migration of `geo-service`, the rule of the backup proof and the statement of the map import
- When they are checked for a backup set made before this slice, a set made after it, and a city that the import already knows
- Then the migration only adds the column `version` (default 1) and the log with its trigger, later in the journal than every earlier one; a set without this migration is not asked for `geo_audit_log_append_only` and is still asked for the four earlier triggers; a set with it is asked for all five, and a missing or switched-off one is a problem; the import statement for a known city sets only its boundary, so name, time zone and state stay.
- Observed by: unit. A real restore, import and upgrade are not proven (spec 7.2).

**AC-11** (P2) ← DOC-03, DOC-05
- Given the help article "First steps in the admin panel" in `uk` and `en`
- When the help files are read
- Then both have the section "Міста" / "Cities" with the sentences of spec 4.6 and no longer say "published cities" in the introduction; the list of articles of every role is unchanged, and the page of cities has no help link of its own.
- Observed by: unit (`help.spec.mjs`, `articles.spec.ts`); Storybook (header of the cities page).

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03
- Given the list of cities, the edit dialog, both confirmations, the closed and the not ready page, with city names of 80 characters without spaces, in `uk` and `en`
- When they are shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then the accessibility check of Storybook reports no violation; nothing needs sideways scrolling; every link, button, field and the time zone list work by keyboard with visible focus; after "Cancel" or Escape the focus is on the button that opened the dialog, and after a save that removes it on the screen heading; the state of a city is text; every text is in the chosen language.
- Observed by: Storybook.
