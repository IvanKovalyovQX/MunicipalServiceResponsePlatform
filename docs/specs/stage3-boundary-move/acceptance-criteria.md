# Acceptance criteria: stage3-boundary-move (slice 12c-2b)

Approved by the owner on 2027-01-02, with O-1 to O-8 as recommended. Priority: P1 blocks release, P2, P3. "D-", "O-" and section numbers refer to `spec.md` (D-01 to D-14 are E-1 to E-14 of the reconciliation); "G-" to `risk.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run. What they cannot prove is listed in `spec.md` 5.6.

## Test conditions

**C** is an own published city with two districts, squares of 400 m, **West** and then **East**, with a shared side; places are in metres from its south-west corner. **PL** and **PL2** are two platform admins. "The page" is `/cities/{cityId}/district-boundaries`; "the path" is `/api/v1/admin/cities/{cityId}/boundary-draft`. Page stories answer the path themselves and use a stand-in map that shows what it is given and reports chosen, moved and clicked places. "Unsaved changes" means that the outlines on the page differ from those of the last opening or save. Texts are those of `spec.md` 4.12.

## Criteria

**AC-01** (P1) ← ADM-02, NFR-03, DOC-04, DOC-05, D-05, D-11, G-14, O-5
- Given C opened by PL with state `NONE` or `CURRENT`, and then with an `OUT_OF_DATE` draft
- When PL, by keyboard only, chooses West, then "With East", then a point by its number, "Previous point", "Next point" and "Nearest to the middle of the map"
- Then the parts offered for West are "All points" (4), "With East" (2) and "Not shared with another district" (2); the page says "Point {n} of {m}", latitude and longitude with 7 decimals, the distance from the previous point in metres and "Shared with: East" on a shared point; "Previous point" is unavailable at 1 and "Next point" at the last; another district or part starts at point 1; the map is given the points of the chosen district only, and the chosen one. The sentence about strips outside the city (D-11) is shown, and the help article "District boundaries" in `uk` and `en` describes moving, undoing, saving and unsaved work and promises no publication. With `OUT_OF_DATE` there are no editing controls.
- Observed by: Storybook; unit.

**AC-02** (P1) ← ADM-02, D-04, D-05, G-1, G-10
- Given (a) C, its shared corner (400,400) chosen in West; (b) a city where West has a point at (400,200) on the shared side and East has none there
- When PL moves the point by 10 m with "Move west", and on another run types latitude and longitude, with a comma as decimal mark in one field, and chooses "Move here"; then saves
- Then in (a) the point moves 10 m on the ground (within 1%, and so for north and south) in West and East, each coordinate rounded to 7 decimals, every other position is sent exactly as received, both ends of a closed ring move together, and the saved draft has no new overlap or gap; in (b) the point counts as shared with East (within 5 cm of its side): East gets it at the old place and it moves in both, without a new overlap or gap. The steps are 1, 10 and 100 m.
- Observed by: unit; Storybook; API (the saved shared move in (a) and (b)).

**AC-03** (P2) ← ADM-02, D-05, D-10, G-8
- Given a chosen point
- When PL (a) presses "Put it on the map" and clicks a place; (b) drags the chosen point; (c) drags or clicks another place without (a), or drags another point; (d) cuts a drag or the waiting for a click short by Escape, a cancelled pointer, a release outside the map or a dialog such as the session warning
- Then (a) moves the point there once and the next click moves nothing; (b) moves it as one step; (c) pans the map or chooses the clicked point and moves nothing; (d) the point stays where it was and no undo step is added.
- Observed by: unit (gesture rules with a fake map); Storybook (stand-in map).

**AC-04** (P2) ← D-05, D-14, G-9, G-10, O-4, O-6
- Given C and a chosen point
- When PL moves it, by a button, coordinates, click or drag, (a) onto the place of another point, of any district, equal after rounding to 7 decimals; (b) more than 1,000 m; (c) with an empty, non-numeric or out-of-range coordinate
- Then (a) nothing moves, no undo step is added and "There is already a point in this place. The point was not moved." is announced; (b) a dialog states the distance in metres: "Cancel" leaves the point, "Move" moves it as one step; 1,000 m or less moves without a question; (c) the field says "Enter a latitude from -90 to 90." or "Enter a longitude from -180 to 180." and nothing moves. A move that makes a border cross itself is allowed here.
- Observed by: unit; Storybook.

**AC-05** (P2) ← D-09
- Given PL moved a shared point twice and then a point of East
- When PL presses "Undo" three times
- Then each press takes back the latest step in all its districts, chooses that district and point and announces "Undone"; after the third there are no unsaved changes, "Undo" and "Save draft" are unavailable and the problems are no longer marked as without unsaved changes. There is no redo. A successful save empties the history.
- Observed by: unit; Storybook.

**AC-06** (P1) ← ADM-03, ADM-11, D-08, D-09, G-3, G-11, G-12
- Given (a) C with a draft of East saved by PL2, opened by PL, who then moves a point of West only; (b) a draft whose every changed point PL moves back to the published map
- When PL presses "Save draft"
- Then before saving, the page says "Unsaved changes: ..." with the districts, and over the problems and in the legend that they do not include them. (a) One `PUT` carries the version and base of the opening and every district that differs from the published map, East included; controls are unavailable until the answer; it then says "The draft was saved.", shows the problems of the answer (absent: "Overlaps and gaps were not checked.") and "Checked: the map with the saved draft.". (b) A dialog says that saving removes the draft; only after confirming is the empty list sent, and the page reads again and says "The boundaries are the same as on the published map. There is no draft.". More than 10,000 positions or 262,144 bytes are not sent.
- Observed by: Storybook; contract; unit; API (East stays after a save of both).

**AC-07** (P2) ← ADM-03, D-06, G-4, G-11
- Given unsaved changes
- When "Save draft" gets (a) 400 with `SELF_INTERSECTION` for West with a `place` and `INVALID` for East without one; (b) 413, or 400 `TOO_LONG`; (c) 503, 502 or no answer
- Then the changes and the undo history stay, nothing is sent again by itself and (a) the page lists "West: the border crosses or touches itself." and "East: this shape is not a proper area.", with "Show on the map" only where there is a place; (b) "There are too many points to save in one draft. Undo the changes of some districts."; (c) "The draft could not be saved. Your changes are kept." and "Save draft" works again.
- Observed by: Storybook; contract; unit.

**AC-08** (P1) ← ADM-11, D-07, G-2, G-6, O-3
- Given unsaved changes of PL on a draft read at version 1
- When (a) PL2 has saved, and PL saves; (b) PL's earlier save was stored but its answer lost; (c) the published districts changed, or the draft is `OUT_OF_DATE`
- Then (a) nothing is written: the page says who saved ("another platform administrator" or "you, in another tab or window") and when, or that the draft was discarded, and offers "Open the saved draft" and "Replace it with mine", each with a confirmation naming what is lost; only a confirmed replace sends the new version, and a newer save asks again; (b) the next save reads again, sees the districts as sent and says "The draft was saved." with no question, sending later changes on the new version; (c) the page says "The published districts have changed. Your changes cannot be saved." and offers only "Drop my changes", with a confirmation; there is no "Save draft" and no "Replace it with mine". A reading never gives the unsaved work a new version or base.
- Observed by: unit; Storybook; API (both 409); contract.

**AC-09** (P1) ← ADM-11, D-06, G-4, G-5, O-1
- Given PL has unsaved changes and undo steps in C
- When (a) PL opens other panel pages, another city and back; (b) the session ends and PL signs in again; (c) a later reading fails; (d) another person signs in; (e) PL presses "Sign out"; (f) PL signs out in another tab
- Then in (a) and (b) the changes and steps are there, for C only, and a save keeps the old version and base; during (b) the sign-in says "Unsaved changes are kept while this tab stays open."; (c) shows the problem text with "Your changes are kept." and "Try again"; after (d) nothing of PL's work exists; (e) a dialog names the city: "Cancel" keeps all and stays signed in, "Sign out" drops it; in (f) it is dropped. Nothing of the work is written to browser storage or a log.
- Observed by: Storybook; unit.

**AC-10** (P2) ← D-06, D-07, G-7, G-12, O-2, O-7
- Given unsaved changes of C
- When PL (a) reloads or closes the tab; (b) moves to another panel page; (c) chooses "Discard draft"
- Then (a) raises the browser's warning, also from another page and from the sign-in screen, and never without unsaved changes; (b) asks nothing, the page having said "Unsaved changes are kept only while this tab stays open." and the city list marking C "unsaved boundary changes"; (c) the dialog adds "Your unsaved changes will be lost too.": "Cancel" and a refused discard keep them, a successful one drops them.
- Observed by: Storybook; unit.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, D-05, D-10
- Given the page with unsaved changes and district names of 60 characters, in `uk` and `en`, with the map and without one
- When it is used at 360 px by keyboard only: choose, move by buttons and by coordinates, undo, save, answer every dialog
- Then everything works without dragging, also without a map (only dragging, "Put it on the map" and "Nearest to the middle of the map" are absent); each move, undo, refusal and save is announced once; focus is never lost; buttons and fields are at least 24 by 24 px; there is no horizontal scroll of the page, no axe A or AA violation, two "Show on the map" buttons never share a name, and overlap and gap differ by more than colour however thin.
- Observed by: Storybook; unit (layers).

**AC-NFR-02** (P2) ← D-02, D-10, G-13
- Given a model of 10 districts with 6,800 positions, one district of 940
- When one point is moved, undone, and a drag of many pointer steps is made
- Then only the districts that have the point are new objects; the map gets new data only for the working borders and the points, not for published borders, problems or names, and during a drag only for the sides at the point; the drag is one undo step; the map is not made again and the view stays, also when a reading brings a new release; `@msrp/map` is still loaded only by this page and no library is added.
- Observed by: unit.
