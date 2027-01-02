# Acceptance criteria: stage3-edited-borders (slice 12c-3a)

Priority: P1 blocks release, P2, P3. "D-", "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run. What they cannot prove is listed in `spec.md` 5.4.

## Test conditions

**C** is a city of its own, published from the stand-in server: districts **West** and **East**, squares of 400 m side by side, with buildings in both; places are in metres from its south-west corner. "**East is kept**" means that the test sets its edited mark in the database, and a new border there where one is named. An **update** is started and published by a platform admin through the panel's routes; the **command** is `map:import … --publish`. A **release of borders** is a `map_release` row that the test inserts as 12c-3c will write it: a new ID, the `update_id`, `data_date` and `data_version` of the release before, and `data_release_id` naming that release.

## Criteria

**AC-01** (P1) ← ADM-02, ADM-04, D-02, O-1, G-1
- Given C with East kept, and OpenStreetMap no longer returns East; its houses are answered only by the request for the buildings inside East's border
- When an update is run and published, and the same data is also imported by the command
- Then the report is ready, East has no mark and no warning and is said to be gone; East has the same ID, name, border, version and status; the city boundary covers it; its houses are shown with the same object IDs in East; no object is hidden; a second update of the same data is "up to date".
- Observed by: API; unit (the requests; a kept district without an OSM ID).

**AC-02** (P2) ← ADM-02, ADM-04, D-02
- Given C with East kept and widened to x = 350 m, and OpenStreetMap renames East (same OSM ID) and moves its border
- When an update is run and published; and separately when OpenStreetMap differs only in East itself
- Then East keeps name, border and version, and is named with the OpenStreetMap name and "different border"; West follows OpenStreetMap and the report's numbers and marks count only what publishing does; `editedDistricts` is 1. In the second case the report is "up to date" and still names East.
- Observed by: API; contract.

**AC-03** (P1) ← ADM-02, D-03, O-2, O-4, G-2, G-5
- Given C with East kept and widened to x = 200 m, so that the strip from 200 to 400 m is in both; one house wholly in the strip is in West and one in East, and OpenStreetMap adds a house there
- When an update is run and published
- Then each old house keeps its district, the new one is in East, a building lying more in one district than in the other goes to that one; titles are numbered within these districts; the publication ends `PUBLISHED`. When OpenStreetMap instead returns East only with another OSM ID and another name, it is listed as new beside the kept East, and no house of East moves or is hidden.
- Observed by: API; unit (matching of live objects comes before the assignment and the titles).

**AC-04** (P2) ← ADM-02, D-03, D-04
- Given two overlapping districts without an edited mark, with a house wholly in both that is stored in the district with the larger ID
- When the city is updated with the same data
- Then the house stays in its district and the report counts no change.
- Observed by: API.

**AC-05** (P1) ← ADM-02, D-04, O-3, O-5, G-1, G-4, G-5
- Given C with East kept, and OpenStreetMap answers (a) with no district that can be built; (b) with West renamed to East's Ukrainian name, and East renamed; (c) with no building inside East
- When an update is run, and for (a) and (b) also the command
- Then the update ends `FAILED` with (a) `NO_DISTRICTS`, (b) `DISTRICT_NAME_TAKEN` and East's name, (c) `DISTRICT_EMPTIED` and East's name, each before any report; the command exits with an error for (a) and (b). The live map and releases are unchanged, and the page shows the reason.
- Observed by: API; Storybook (the text of `DISTRICT_NAME_TAKEN`).

**AC-06** (P1) ← ADM-02, ADM-04, G-3
- Given a city added in the panel with East kept, its saved data, a waiting report, and then a release of borders; the newest release is made outdated
- When the report is read, then `map:import --panel-cities` runs
- Then the report is out of date; the city is renewed from its saved data without a download, search answers 200, East keeps its border, the new release has `update_id` and `data_date` of the one before and an empty `data_release_id`, and the saved mark names it. A download that is still to be moved is moved, not removed, when a release of borders was added first.
- Observed by: API; unit (moving the download; each reader of the column).

**AC-07** (P2) ← D-02, G-7
- Given the map update page with a report naming four kept districts: same, gone, other name, other name and border, two of them with one English name; and an older report without these facts
- When the page shows each in `en` and `uk`, ready, "up to date" and published
- Then the texts of `spec.md` 8.4 stand in one list under the count, one line for each district and fact; the older report shows only the count and no list; a city with no kept district shows the count 0 and no list.
- Observed by: Storybook; contract; unit (texts in both languages).

**AC-08** (P1) ← ADM-11, D-05, G-6
- Given the boundaries page of A with a save, "Open the saved draft" or a discard that has not answered, and then B signs in on the same tab (with work of their own for the city, and without), or another tab says that somebody signed in
- When the late answer arrives (success, or 409), also when B signs in during the reading that follows a 409
- Then no further request is made, no kept work is changed or removed, nothing is said. When A signs in again, A's work is there and is compared as before.
- Observed by: unit; Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-07, G-3, G-10
- Given migration `0008` and releases that have no `data_release_id`
- When the migration text is checked and saved data is read for the command, the renewal and the move of a download
- Then the migration only adds the nullable column, with no default, update or delete, and is in the journal after `0007`; each reader takes the release's own ID, as before; a city without kept districts sends the same requests to the source as before.
- Observed by: unit; API (the existing map update and renewal tests pass unchanged).

**AC-NFR-02** (P3) ← NFR-01, NFR-02, DOC-05, G-8
- Given the map update page with kept districts, in `uk` and `en`, and the help article "Updating the map of a city"
- When the page is used at 360 px with names of 60 characters
- Then the list is a list, there is no horizontal scroll of the page and no axe A or AA violation, and the help has the section of `spec.md` 8.5 in both languages.
- Observed by: Storybook; unit (help check).
