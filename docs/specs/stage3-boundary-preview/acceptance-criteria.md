# Acceptance criteria: stage3-boundary-preview (slice 12c-3b)

Priority: P1 blocks release, P2, P3. "D-", "O-", "G-" and section numbers refer to `spec.md` and `risk.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run. What they cannot prove is in `spec.md` 5.6.

## Test conditions

**C** is a city of its own, published from the stand-in server: districts **West** (x 0 to 400 m) and **East** (x 400 to 800 m), both y 0 to 400 m, places measured from the south-west corner, buildings in both. **PA** is a platform admin who saves drafts through the panel's routes. The **changes** are the answer of `GET /admin/cities/{cityId}/boundary-draft/changes` with the version and `base` of the saved draft.

## Criteria

**AC-01** (P1) ← ADM-11, ADM-04, D-05, G-10
- Given C with building H1 (x 420 to 440), H3 (x 470 to 510) and H2 (x 590 to 610) in East, and one street section and one area wholly within x 400 to 500 in East; PA saved a draft whose shared border is at x = 500
- When PA reads the changes and opens the page
- Then H1, H3, the section and the area move East to West and H2 does not; total 4, one pair East to West with 2 buildings, 1 street section, 1 area; each item has title, both districts and a rectangle; **Show on the map** marks it without moving a point or changing the chosen one. Districts, objects, releases and the draft are the same before and after, and the page has no publish button.
- Observed by: API; contract; Storybook.

**AC-02** (P1) ← ADM-02, D-13, G-1
- Given C with building H4 wholly at x 450 to 470 in East and H5 at x 390 to 430 in East (three quarters in East), and a draft that only widens West to x = 500
- When PA reads the changes; and separately the draft's outline is then written as West's border with the edit mark and the same data is imported by the command
- Then H4 does not move (wholly in both) and H5 moves to West (100% against 75%); the import puts every object of C in the district that the changes named. With equal shares where the present district is not among them, a drafted district comes before one without an edit mark; a district that only touches an object takes it before "no district".
- Observed by: API; unit.

**AC-03** (P1) ← ADM-02, D-02, D-04, G-1
- Given C, with (a) a draft that moves East's eastern side to x = 700, with buildings between x 700 and 800; (b) a draft with the shared border at x = 790 and no East building east of it
- When PA reads the changes and the page shows them
- Then (a) the buildings that intersect no district are listed, with their number by present district and type and **Show on the map**; (b) `emptiedDistrictIds` holds East and the page names it; in both "What prevents publishing" stands and "Nothing prevents publishing this draft" does not. A district that has no shown building already is not named.
- Observed by: API; unit; Storybook.

**AC-04** (P2) ← ADM-03, D-03, O-2, G-3
- Given C with (a) a draft that moves only East's western side to x = 410, with no object between x 400 and 410; (b) a draft answer without `problems`; (c) 101 places on the published map larger than one new place
- When PA reads the draft and the changes and opens the page
- Then (a) 0 objects move, `newTotal` is 1, the page says "New overlaps and gaps: 1. …" and "Nothing prevents publishing this draft"; (b) it says that they were not checked, no number of new ones, and not "Nothing prevents"; (c) the new place is among the 100 listed and the text is "100 of 102 are shown: new ones first, then the largest.".
- Observed by: API (a); unit (c); Storybook.

**AC-05** (P2) ← ADM-04, ADM-11, D-05, D-06, G-3, G-6
- Given the draft of AC-01, on H1 one complaint `OPEN`, one `IN_PROGRESS` and one closed, and on H2 one `OPEN`
- When PA reads the changes; and when complaint-service does not answer within 2 s or answers with an error
- Then `openComplaints` is 2, H1 shows "Open complaints: 2", and the page says they keep their district and unit. Without a clear answer the objects are still shown, `openComplaints` is absent, the page says "Open complaints could not be counted." with **Try again**, shows no number of complaints and not "Nothing prevents publishing this draft"; **Try again** then shows the number. With no moved object the number is 0 also without an answer. The total covers all moved objects, not only those listed.
- Observed by: API; unit; Storybook.

**AC-06** (P2) ← ADM-11, D-05, O-4, G-10
- Given a draft that moves 120 buildings from East to West, some with equal titles
- When PA reads the changes twice and opens the page
- Then `total` is 120, the numbers by pair add up to 120, both answers list the same 100, the first by Ukrainian sort order then ID, in `uk` and `en`; "The first 100 of 120 by name are shown." stands and no two **Show on the map** buttons have the same name.
- Observed by: API; Storybook.

**AC-07** (P1) ← ADM-11, D-03, G-2, G-3, G-5, G-12
- Given the boundaries page of C
- When there is no draft or an out-of-date one; when the changes are being read, fail with 503 or 404 of the route, or the server is asked for an older version or `base`; when there are unsaved changes; when the draft is saved, discarded or checked again
- Then without a draft or with an old one there is no section and no request; while reading "Counting the objects that change district…" is announced; after a failure `changes.failed` and **Count again** stand with no numbers, and the request was sent once; an older version answers 409 `VERSION_CONFLICT` and another `base` 409 (`base`, `INVALID`), the page shows no numbers and reads the draft and the changes again once; with unsaved changes the numbers stay with "Your unsaved changes are not included."; earlier numbers are gone when a save, discard or new reading begins. An answer names version, `base` and release ID of the moment it was counted.
- Observed by: API; Storybook; unit.

**AC-08** (P1) ← ADM-11, D-12, G-7
- Given C, also disabled
- When the changes are asked for without a session; by a resident, executor or city portal admin; by PA; for an unknown city; for a city without a map; without a draft; with an out-of-date draft; without `version`
- Then 401; 403; 200; 404; 409 (`map`, `REQUIRED`); with a matching version 409 (`draft`, `REQUIRED`) and (`draft`, `INVALID`); 400. The endpoint is in the permission matrix, the answer is `no-store` and holds no complaint ID, text, status or author.
- Observed by: API; contract.

**AC-09** (P2) ← ADM-11, NFR-03, D-14, O-5, G-8, G-9
- Given PA with unsaved changes presses "Save draft" (also "Open the saved draft", and "Discard draft" confirmed)
- When (a) no answer has come 30 seconds after the press, at any request of the task, and the save was in fact stored; (b) PA leaves the page and opens it again, and the save succeeds or is refused, before or after the return
- Then (a) the controls work again; a save says `edit.noAnswer` and keeps the work, a discard says `discard.noAnswer`; the next save or reading finds the draft stored, and does not overwrite it or report a colleague; (b) the open page says "The draft was saved." or the refusal once and reads the draft again; the left page sends nothing more. Another person signed in on the tab sees and changes nothing.
- Observed by: unit (fake timers); Storybook.

**AC-10** (P2) ← ADM-11, NFR-03, D-14, G-11
- Given (a) the "Join the points?" or far-move question is open and the published districts have changed; (b) an old refusal or note on the page
- When (a) PA confirms; (b) a question opens and is cancelled, or the draft is discarded
- Then (a) no point changes, no step is added and the page says the districts have changed; (b) the old refusal or note is gone and does not come back.
- Observed by: unit; Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-05, D-10, D-14, G-10
- Given the section with moved, outside and emptied examples and district names of 60 characters, the join dialog in `uk`, a point 0.2 m from the one before, and the help article "District boundaries"
- When used at 360 px, by keyboard and without a map canvas, in `en` and `uk`
- Then results are lists with headings, each **Show on the map** has a name with the object's title (none without a canvas), meaning is not by colour alone, focus is not lost by **Count again** or **Try again**, there is no horizontal page scroll and no axe A or AA violation; the texts are those of `spec.md` 8.2 ("less than 1 m from the previous point", the new `uk` join text) and the help has the changes of 8.3 in both languages.
- Observed by: Storybook; unit (texts, help check).

**AC-NFR-02** (P2) ← NFR-07, O-1, G-4, G-5, G-6
- Given a count that takes longer than 3 s for a statement (or 3.5 s in all), a second count while one runs, or a complaint-service that takes 2 s
- When PA reads the changes
- Then the answer comes within 5 s through the gateway: 503 `SERVICE_UNAVAILABLE` with no numbers when the count or its connection (wait 1 s) fails, never 500. It uses at most one connection of its own pool, locks no row, calls complaint-service outside the transaction, and the page does not repeat the request by itself.
- Observed by: unit (limits, separate pool, no lock, mapping to 503, no retry). The 2 s target for Kyiv (`spec.md` 6) is unmeasured.
