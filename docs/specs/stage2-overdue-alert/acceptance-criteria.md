# Acceptance criteria: stage2-overdue-alert (slice 11e-1)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "A-", "O-" and section numbers refer to `spec.md`; "dataset" is [the reference dataset](../stage2-facts/reference-dataset.md). Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

## What replaces earlier criteria

All three are additions.

- `stage2-statistics-breakdown` AC-03: `breakdown` also has `alerts`, each with only `districtId`, `departmentId`, `active`, `overdue`, `thresholdPercent`. "Nothing else" and "no unit ID" hold for everything else.
- `stage2-statistics-breakdown` AC-08: the page also shows the part of spec 4.3 when a unit is above; everything it lists stays.
- `stage2-statistics-breakdown` AC-10: without a breakdown the page also shows the "Unknown" sentence of spec 4.4.

Everything else of them stays valid, and so does `stage2-overdue-threshold` AC-11 ("Alerts are not sent yet.").

## Test conditions

**summary** means `GET /api/v1/staff/analytics/summary` through `api-gateway`. **City A** and **city B** hold the dataset, at the fixed now `2026-03-30T12:00:00Z`. City A has the districts North and South; **Roads**, **Lighting** and **Parks** stand for three of its five departments, as in slice 11c. Unless said otherwise every threshold is 20. "x of y" is `overdue` x of `active` y. A threshold is changed by a platform admin, before the first reading of the city or followed by 5 minutes of the test clock.

## Criteria

**AC-01** (P1) ← ANL-05, ANL-04, D-02
- Given the comparison rule and units with threshold 20
- When their counts are 199 of 1000, 200 of 1000, 201 of 1000, 2001 of 10000, 1996 of 10000, 1 of 5, 1 of 1, 0 of 0 and 0 of 3; and with threshold 99 the counts 99 of 100 and 1 of 1
- Then, with threshold 20, exactly 201 of 1000, 2001 of 10000 and 1 of 1 are above; with threshold 99, only 1 of 1.
- Observed by: unit.

**AC-02** (P2) ← D-04, A-3, A-4, ADM-04, ADM-06
- Given a structure with a hidden district, a deleted department and thresholds 20, and facts with: 1 of 2 in a unit of the hidden district; 1 of 2 in a unit of the deleted department; 1 of 1 without a department; 1 of 1 in a unit that the structure does not have; and a unit whose complaints name two districts, 1 of 4 and 0 of 1
- When the units above are worked out
- Then the units of the hidden district and of the deleted department are listed, and their district and department are in the lists of `breakdown`; nothing is listed for no department or the unknown unit; the last unit is compared as 1 of 5 and not listed. The unknown unit is listed from the first answer after the structure that has it was read.
- Observed by: unit.

**AC-03** (P1) ← ANL-05, D-01, D-07
- Given city A and a controller of it
- When the summary is read with every threshold 20, then with the unit "Roads in South" at 24, then at 25
- Then at 20 `alerts` has exactly Lighting in North (1 of 2, threshold 20) and Roads in South (1 of 4, threshold 20), although the department row of Roads is 1 of 5; nothing for Roads in North (0 of 1), Lighting in South (0 of 2), Parks or the complaint without a department (1 of 1). At 24 Roads in South is listed with `thresholdPercent` 24; at 25 only Lighting in North is left.
- Observed by: API; unit; contract (gateway to `analytics-service`, portal to gateway).

**AC-04** (P2) ← D-03, A-7
- Given city A with the two units of AC-03 above
- When a platform admin reads it for `2026-01`, `2025-Q4` and `2026`, each without a filter, with `districtId` of North, with `departmentId` of Parks, with `departmentId=none`, and with both North and Roads
- Then every answer has the same two alerts with the same counts and thresholds.
- Observed by: API; unit.

**AC-05** (P1) ← ROLE-01, ROLE-02, ANL-07, invariant 4, D-07, A-2
- Given a controller, a portal admin and an executor of city A, a platform admin, a resident and a guest, and in city B the unit "Roads in South" at threshold 99 with one added complaint that is active and overdue (1 of 1, so that city B has an alert of its own)
- When each reads the summary of city A (the platform admin with `cityId`)
- Then guest and resident get 401, the executor 403, the other three 200 with the same `alerts` of city A only; a controller of city A who names city B gets 400 as before. An alert has only the five fields; `breakdown` has only `districts`, `departments`, `alerts`; the only IDs in the answer are of the city, its districts and its departments, none of a unit, a complaint or a person.
- Observed by: API (also the permission matrix).

**AC-06** (P1) ← ANL-05, A-4, A-5, A-6, NFR-06, invariant 9
- Given `analytics-service` with a stand-in for `catalog-service` and a set clock, and a unit with 1 of 4
- When (a) the structure gives threshold 20, later 25; (b) `catalog-service` then stops answering for more than 5 minutes; (c) after a start it does not answer; (d) it gives a unit without `overdueThresholdPercent`, or with 0, 100 or 19.5; (e) the history is not read yet
- Then (a) the unit is listed, and 5 minutes after the change it is not; (b) the last threshold 25 is still used; (c) and (d) the answer is 200 with the city figures and `breakdown` `null`, so no unit is judged and no 20 is assumed; (e) `breakdown` is `null` with `history` `PREPARING`. The internal read of `catalog-service` gives every unit its stored threshold.
- Observed by: unit; contract (`analytics-service` to `catalog-service`); API (a changed threshold reaches the summary).

**AC-07** (P1) ← ANL-05, D-03, D-06, D-07
- Given the statistics page of a controller with the alerts Lighting in North 1 of 2 and Roads in South 1 of 4, thresholds 20
- When it is shown in `en` and in `uk`
- Then after the update line and warnings and before the date ranges stands the level 2 heading "Units above their overdue threshold: 2" / "Підрозділи, що перевищили поріг прострочення: 2", a list and the explanation of spec 4.4. In `en` the items are "Lighting, North: 50.0% (1 of 2), threshold 20%" then "Roads, South: 25.0% (1 of 4), threshold 20%"; in `uk` "Дороги, Південний: 25,0% (1 з 4), поріг 20%" then "Освітлення, Північний: 50,0% (1 з 2), поріг 20%". The part has no link, no button and no `alert` or `status` role. A unit at 2001 of 10000 reads "20.0% (2001 of 10000), threshold 20%".
- Observed by: Storybook.

**AC-08** (P2) ← D-04, D-05, O-3
- Given alerts at threshold 20: Roads in North 4 of 8, Lighting in South 3 of 4, Lighting in North 3 of 9, Roads in South 1 of 4, Parks in North 1 of 2, Parks in the hidden district East 1 of 1, the deleted department Snow in North 1 of 3
- When the page is shown, "Show all" is used with the keyboard, then "Refresh", another period, and (platform admin) another city and back
- Then the heading says 7 and 5 items show, in `en`: Roads North, Lighting North, Lighting South, "Parks, East (inactive)", Parks North; in `uk`: Дороги Північний, Освітлення Південний, Освітлення Північний, Дороги Південний, Парки Північний. After "Show all" all 7 show (in `en` then Roads South and "Snow (inactive), North"; in `uk` then "Парки, Східний (неактивний)" and "Сніг (неактивна), Північний"), the button is gone and the focus is on the sixth item. After "Refresh" and after another period all stay shown; after the other city and back, 5 show again. With 5 alerts there is no button.
- Observed by: Storybook; unit (order, with its tie-breaks).

**AC-09** (P2) ← A-5, A-6, A-7
- Given the statistics page
- When the answer has `alerts` `[]`; is `PREPARING`; has no breakdown; is `INCOMPLETE`, late or without an update time, with alerts; is a 503 with a filter; a "Refresh" fails with alerts shown; a changed filter is loading
- Then with `[]` there is no heading and no sentence of spec 4.4; `PREPARING` shows neither alert nor "Unknown"; without a breakdown "Overdue thresholds are temporarily unavailable. It is not known whether any unit is above its threshold." / "Пороги прострочення тимчасово недоступні. Невідомо, чи перевищив свій поріг якийсь підрозділ." stands before the figures, with the sentence about districts and departments and "Try again" of 11c, and no heading; the warnings stand above the alert; the 503 shows only the general error; the failed "Refresh" keeps the alert with the figures; while loading no alert of the earlier answer shows.
- Observed by: Storybook.

**AC-10** (P2) ← DOC-03, DOC-04, DOC-05, A-8
- Given the help files
- When `overdue-thresholds.md` is read in `uk` and `en`
- Then it has the paragraph of the two sentences of spec 4.5 and no longer the removed sentence; title, roles and the sentences approved for slice 11d are still there.
- Observed by: unit (`help.spec.mjs`).

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03
- Given the statistics page with 7 alerts and names of 80 characters, the alert part alone with all 7 shown, and the page with the "Unknown" sentence, in `uk` and `en`
- When it is shown at 320 px, 360 px and at a wide width, with increased text spacing and in forced colours, checked for accessibility and used with the keyboard only
- Then the accessibility check of Storybook reports no violation; nothing needs sideways scrolling; the alerts are a list of 5 or 7 items; "Show all" is reached by Tab and works with Enter and Space; the button and the focused sixth item have visible focus; the heading is recognised without colour and its icon is hidden from screen readers; every text is in the chosen language.
- Observed by: Storybook.
