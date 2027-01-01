# Acceptance criteria: stage3-new-city (slice 12b-2a)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run.

## What replaces earlier criteria

Earlier statements that no longer hold: "there is no way to enter a source" (12b-1a); a disabled city can always be enabled (12a-1: now only with a map); a report of a city without a map needs no tick (12b-1b AC-06: now `FIRST_MAP`). The empty-list text "There are no published cities yet." becomes "There are no cities yet.". Everything else stays valid.

## Test conditions

**City N** is a city added through the API by the test: names `Місто <run>` / `City <run>`, zone `Europe/Kyiv`, language `uk`, a random relation number R used by no other city, level 10. The stand-in for Overpass answers R with the name "Тестове місто", two districts with streets and buildings. Each case that needs it uses a new city. Texts named by a key are those of `spec.md` 4.9, in `uk` and `en`.

## Criteria

**AC-01** (P1) ← ADM-01, ROLE-02, D-04
- Given the platform and an existing city N
- When a city is added and the source of N is changed by a guest, a resident, an executor, a controller, a portal admin and a platform admin, through the gateway and directly on `geo-service`, and by the platform admin without the CSRF header
- Then only the platform admin through the gateway with CSRF gets 201 (add) and 200 (change); guest and resident 401, other staff 403, a direct call without the gateway credential and a signed identity 401, no CSRF 403; after each refusal no city was added, N is unchanged and no log row was written.
- Observed by: API (permission matrix, bypass); contract.

**AC-02** (P1) ← ADM-01, ADM-10, D-02, D-09
- Given a platform admin
- When they add city N with `source.boundary` `https://www.openstreetmap.org/relation/R`
- Then the answer is 201 with `enabled` false, `awaitsOpening` true, `hasMap` false, `source` `{R, 10}`, version 1; N is on the admin list and on the internal list with `enabled` false and `published` false; it is absent from the public city list and its districts answer 404; exactly one log row `created` exists with `old_value` null and names, zone, language, `enabled` false and source in `new_value`. Cities that existed before have `awaitsOpening` false and keep their state.
- Observed by: API; unit (migration adds only, changes no row); contract.

**AC-03** (P2) ← ADM-01, D-03
- Given a platform admin
- When they add a city with: boundary `R` as a number, and as `openstreetmap.org/relation/R#map=11/50/30` (both accepted); empty, `0`, `1234567890`, `abc`, `https://www.openstreetmap.org/way/5`, `https://evil.example/relation/5`, `https://openstreetmap.org.evil.example/relation/5`; level missing, `0`, `12`, `"10"`; a name of 1 and of 81 characters; no time zone, `Mars/Base`; language `de`; and several wrong fields at once
- Then each wrong request is 400 naming every wrong field, nothing is saved or logged, and neither the stand-in nor any other address receives a request during any of these calls, accepted ones included.
- Observed by: API (answers, stand-in's list of requests); unit (parser and validation); contract.

**AC-04** (P2) ← ADM-01, D-04 (agreed: a source is never shared)
- Given city N (relation R), also after it was opened and disabled
- When another city is added or changed to relation R with another level, or to a name of N in `uk`; and when two admins add a city at the same time with one new relation, and with one new name
- Then the first cases are 409 with `source.boundary` `REUSED` or `name.uk` `REUSED` and nothing saved; of each simultaneous pair exactly one is 201 and one 409, and one city exists.
- Observed by: API; unit (lock before the checks).

**AC-05** (P2) ← D-04, ADM-10
- Given city N without a map
- When its source is changed to a new relation R2: with no update; while an update is queued or preparing; while its report waits; after that report is cancelled, expired or out of date; and after the first map is published (city still not open)
- Then without an update and after cancel, expiry or out of date the answer is 200, the version grows, the stored update is gone (its earlier ID cannot be confirmed: 404) and one log row `updated` has the old and new source; while running or waiting it is 409 with field `mapUpdate`; after the first map 409 with field `source`; a refusal changes nothing. A change of the name with the stored source sent again is saved in every one of these states in which the present rules allow a change.
- Observed by: API; unit (`Clock` for expiry, each state).

**AC-06** (P1) ← D-03, D-06, D-07, ADM-01
- Given city N
- When its map update is started and ends, and the report is confirmed without `reviewed` and then with `reviewed: true`; and for cities whose source gives no district, or districts without any street, area or building
- Then the report has `sourceName` "Тестове місто" (`null` for a relation without a name), no `mapPublishedAt`, both districts `NEW`, all objects added, and warnings exactly `FIRST_MAP`; without the tick 409 and the update stays `READY`; with it the update ends `PUBLISHED`, and N is still not open: absent from the public lists and search, `enabled` false. The other two updates end `FAILED` with `NO_DISTRICTS` and `NO_OBJECTS`, and nothing is published.
- Observed by: API; unit (`warningsOf`, name fallback, failure order); contract.

**AC-07** (P1) ← D-05, ADM-01
- Given city N without a map; N during a held publication of its first map; and a present disabled city that has a map
- When each is enabled through the API
- Then without a map the answer is 409 with field `enabled`, also while an update runs or a report waits; during the publication 503 within 4 s; in every refusal N stays not open and no log row is written; after the publication has ended the same request with the same version is 200. The present disabled city is enabled as before, with the log action `enabled`. The publication itself never enabled N.
- Observed by: API; unit (the map is read after the row is locked).

**AC-08** (P1) ← D-01, D-05, ADM-01, ADM-06, ADM-10
- Given city N with a published map, not open
- When a platform admin enables it and, after the catalog has read it, a resident sends a complaint about a building of N in one of its categories
- Then the answer has `enabled` true and `awaitsOpening` false; the public list has N at once; within the catalog interval N has its categories; the complaint is accepted (201) and assigned to the unit of that category's main department in the building's district, not "Unrouted"; one log row `opened` has old and new values with the source. Disabling N afterwards shows it as disabled, not as not open.
- Observed by: API.

**AC-09** (P2) ← ADM-01, D-02, D-05, D-09
- Given the panel in `uk` and `en` with mocked answers: a city not open without a map, one not open with a map, an enabled and a disabled city
- When the list, "Add city", "Edit", "Open" and the address of a page of the new city are used
- Then the rows show the states, texts and buttons of `spec.md` 4.8 (no "Open" without a map, and the reason in the row); the add form starts with language `uk` and empty zone and level; server errors stand at their fields and a used boundary names the other city; "Edit" shows boundary and level only without a map; "Open" sends nothing until "Open city" is chosen in a dialog with `openText`; success, `noMapRefused`, `sourceFixed`, `sourceBusy` and busy refusals are shown; the page of a city that is not open shows `closedNewTitle` and `closedNewText`.
- Observed by: Storybook.

**AC-10** (P2) ← D-03, D-06, D-07
- Given the map update page with mocked answers for a city not open, in `uk` and `en`
- When it shows no update, a first report, the publish dialog, publishing, published and the two failures
- Then it shows `sourceLine`, `notOpen` and `introNew`; the report shows `sourceName` or `sourceNoName` (neither when the field is absent); the dialog has `publishTextNew`, the `FIRST_MAP` warning and needs the tick, and has no "city stays disabled" line; `publishingNew`; `publishedNew` with `next` and no "New districts" sentence; the failures show the no-map reasons. A city that is open or disabled keeps the present texts, with `publishedFirst` for a first map.
- Observed by: Storybook.

**AC-11** (P3) ← DOC-05
- Given the help of the admin panel in `uk` and `en`
- When the articles are read
- Then "Adding a city" / "Додавання міста" exists for platform admins with the text of `spec.md` 4.10, `panel-first-steps` has the three changes, `map-update` links to the new article, and every name in bold in these articles is an interface text.
- Observed by: unit (help checks).

## Non-functional

**AC-NFR-01** (P2) ← NFR-02, NFR-03
- Given the list with each kind of city, the add and edit dialogs with and without errors, the open dialog and the new states of the map update page, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no A or AA violation without an opt-out; nothing needs sideways scrolling; each dialog has a name, each field a label, its hint and its error tied to it; no state is told by colour alone; notices are announced without moving focus; closing a dialog returns focus to the button that opened it, and after a button has disappeared focus is on the heading.
- Observed by: Storybook.
