# Acceptance criteria: stage2-overdue-threshold (slice 11d)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "A-", "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

## What replaces earlier criteria (spec O-1)

- `stage1-look-admin`: where it says five city pages or five tabs, there are now six, with "Overdue thresholds" / "Пороги прострочення" last.
- `stage1-help-admin` AC-01 and AC-06: the articles of a platform admin and the related articles of "First steps" also hold `overdue-thresholds`, after `rejection-reasons`.

Everything else of them stays valid.

## Test conditions

PL is a platform admin. **City A** is a city made by the test, with districts "District 1" and "District 2" and the five initial departments, one of them "Road service": 10 units. **read** means `GET /api/v1/admin/cities/{cityId}/units` and **change** means `PUT /api/v1/admin/units/{id}/overdue-threshold`, both through `api-gateway`. **U** is the unit of "Road service" in District 1.

## Criteria

**AC-01** (P1) ← ANL-04, ADM-08, A-1
- Given City A just synchronised
- When PL reads it, then adds the department "Snow", then a third district "District 3" is added to the map and synchronised, and PL reads again
- Then the first read has 10 units, each with `overdueThresholdPercent` 20, `districtName` in `uk` and `en` and `districtActive` `true`; afterwards there are 18, and every unit of "Snow" and of District 3 has 20. The migration only adds the column, with 20 as its default and the range as its check, and stands in the journal with a later time than every earlier one, so that an existing database does not skip it.
- Observed by: API; unit (journal and text of the migration; not a real upgrade, spec 7).

**AC-02** (P1) ← ANL-04, ADM-08, D-01, D-02
- Given City A
- When PL changes U with `{seenPercent: 20, percent: 35}`, then `{35, 1}`, then `{1, 99}`, reading after each
- Then each answer is 200 with U and the new value, the read shows it, and the other 9 units stay at 20.
- Observed by: API; contract (panel to gateway, gateway to `catalog-service`).

**AC-03** (P1) ← ROLE-01, ROLE-02, A-2
- Given City A, a guest, a resident, an executor, a controller, a portal admin and PL
- When each reads and sends a valid change of U, PL also without `x-msrp-csrf`, and anybody reads `GET /api/v1/cities/{cityId}/units`
- Then guest and resident get 401, executor, controller and portal admin 403 `FORBIDDEN`, PL without the header 403 `CSRF_REJECTED`, and U stays at 20; PL gets 200; the public answer has no threshold field.
- Observed by: API (also the permission matrix).

**AC-04** (P2) ← ADM-08, D-02
- Given City A with U at 20
- When PL sends changes of U with `seenPercent` 20 and `percent` 0, 100, -1, 19.5, `"25"` or `null`; without `percent`; with `percent` 25 and `seenPercent` 0, 100, `null` or absent; with a third field; and with the unit ID `abc`
- Then each gets 400 `VALIDATION_FAILED`; for a wrong value `errors` names that field with `INVALID`, for an absent one with `REQUIRED`; U stays at 20.
- Observed by: API; unit (request reader).

**AC-05** (P2) ← ADM-08, A-4
- Given City A, and two admins who both saw U at 20
- When the first changes U to 30, then the second sends `{20, 40}`, then `{20, 30}`, then `{30, 30}`, and changes the unit of "Road service" in District 2 with `{20, 25}`
- Then `{20, 40}` and `{20, 30}` get 409 `VERSION_CONFLICT` and U stays at 30; `{30, 30}` gets 200 and nothing changes; the District 2 change gets 200.
- Observed by: API; unit (the rule).

**AC-06** (P2) ← ANL-04, ADM-04, ADM-06, A-3
- Given City A with U at 35, and the added department "Snow" with its unit in District 1 at 40
- When District 1 is hidden and synchronised, PL reads and changes U with `{35, 45}`; District 1 is shown again; "Road service" is renamed; "Snow" is deleted and a new "Snow" added; PL sends a change of the old unit of "Snow" and of a random UUID; last, City A is switched off and synchronised
- Then while hidden, U is listed with `districtActive` `false` and the change gets 200; after the district returns and after the rename U is at 45; the old units of "Snow" are not listed, its change and the random one get 404 `NOT_FOUND`, and the new units of "Snow" are at 20; after the switch-off the read and a change of U get 404.
- Observed by: API.

**AC-07** (P2) ← ADM-10, A-2
- Given the threshold use case with a stand-in store and a set clock
- When PL changes a unit from 20 to 35, sends the same value again, a stale value, and a change of an unknown unit and of a unit of a deleted department
- Then exactly one audit record is handed to the store, in the same unit of work as the save: entity type `DEPARTMENT` with the department ID, action `threshold_changed`, PL's staff ID, the city, the time of the clock, old `{districtId, unitId, percent: 20}` and new `{districtId, unitId, percent: 35}`; nothing is saved or recorded for the other four.
- Observed by: unit.

**AC-08** (P2) ← ANL-04, D-03, A-3
- Given the panel of PL in `uk` and in `en`, a city with departments "Road service" and "Repair service" in that order, shown districts "South" and "North" and a hidden "East", with values 1, 20, 35 and 99 among the units
- When PL opens the tab "Overdue thresholds" / "Пороги прострочення", or signs in from a link to `/cities/{cityId}/overdue-thresholds`
- Then it is the sixth tab and marked as current, the address is that one, the title and the note are those of spec 4.4, there is one card for each department in their order, each with the rows of the shown districts by their name in the language shown (`en`: North, South; `uk`: South "Південний", then North "Північний") and then East, marked "Hidden district" / "Район приховано", each row showing "Threshold: N%" / "Поріг: N%" and a button named "Change: {department}, {district}" / "Змінити: {department}, {district}", and the page links to the help article `overdue-thresholds`.
- Observed by: Storybook; unit (`toPanelPath`).

**AC-09** (P2) ← D-01, D-02, A-4
- Given that page with "Road service" in North at 20
- When PL opens "Change", tries an empty field, `0`, `100`, `19.9`, `19,9` and `abc`, then enters ` 35 ` and saves; opens it again and saves unchanged; opens it and cancels
- Then the dialog has the title, field and hint of spec 4.4 and the field holds `20`; the empty field gets the text of `fieldError.REQUIRED`, the other wrong ones "Enter a whole number from 1 to 99." / "Введіть ціле число від 1 до 99.", focus on the field, and no request is sent; while saving the button is busy and the dialog does not close; the request is `{seenPercent: 20, percent: 35}`; then the dialog closes, the row shows 35%, the "Saved" message is shown and the focus is on the screen heading; the unchanged save gives the same message; "Cancel" sends nothing and returns the focus to the button.
- Observed by: Storybook.

**AC-10** (P2) ← D-03, A-3, A-4
- Given the thresholds page
- When the lists are loading; reading fails and "Try again" is used; the city has no departments; departments but no districts; the city is unknown; a save gets 409, 404, 400 naming `percent`, or 500
- Then loading shows the loading state and no card; a failed reading shows the general error with "Try again", which reads again; "This city has no departments." and, in each card, "This city has no districts." are shown; an unknown city shows the unknown city page; after 409 the dialog closes, the list is read again and shows "The threshold has changed in the meantime. Nothing was saved this time. Check the current data."; after 404 likewise with "This unit no longer exists."; a 400 shows the wrong-value text at the field; a 500 shows a general error in the open dialog and keeps what was typed. In `uk` the texts are those of spec 4.4.
- Observed by: Storybook.

**AC-11** (P2) ← DOC-03, DOC-04, DOC-05, A-5
- Given the help files
- When the article list of each staff role and the files are read
- Then `overdue-thresholds` exists in `uk` and `en` for `PLATFORM_ADMIN` only, stands after `rejection-reasons`, and contains the sentences of spec 4.5, among them "Alerts are not sent yet." / "Сповіщення поки що не надсилаються."; "First steps in the admin panel" has the new line and lists the article as related, in both languages.
- Observed by: unit (`articles.spec.ts`, `help.spec.mjs`).

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03
- Given the six city pages of the panel and the thresholds page and dialog with department and district names of 80 characters, in `uk` and `en`
- When they are shown at 360 px and 1024 px, checked for accessibility and used with the keyboard only
- Then the accessibility check of Storybook reports no violation; nothing needs sideways scrolling; at 1024 px the six tabs stand on one line, and at 360 px all six are in sight on more lines; every tab, "Change", the field, "Save", "Cancel" and "Try again" work by keyboard with visible focus; the hidden mark is text; every text is in the chosen language.
- Observed by: Storybook.
