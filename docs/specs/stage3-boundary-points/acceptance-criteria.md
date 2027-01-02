# Acceptance criteria: stage3-boundary-points (slice 12c-2c)

Approved by the owner on 2027-01-02, with O-1 to O-5 as recommended. Priority: P1 blocks release, P2, P3. "D-", "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run. What they cannot prove is listed in `spec.md` 5.6.

## Test conditions

**C** is an own published city with two districts, squares of 400 m, **West** and then **East**, with a shared side; places are in metres from its south-west corner. **T** is an own published city with districts **West**, **East** and **North**, where all three meet in one point. **PL** is a platform admin. "The page" is `/cities/{cityId}/district-boundaries`; "the path" is `/api/v1/admin/cities/{cityId}/boundary-draft`. Page stories answer the path themselves and use the stand-in map of 12c-2b. Texts are those of `spec.md` 4.9.

## Criteria

**AC-01** (P1) ← ADM-02, NFR-03, D-04, D-05, O-1
- Given (a) C, the point (400,0) chosen in West so that the next point of its ring is (400,400); (b) the south-west corner, whose sides no other district has; (c) a city with a district inside a hole of another; (d) a side of West of which East covers only a part; (e) a side whose rounded middle is an existing point
- When PL presses "Add a point after this one" by keyboard
- Then (a) West and East get a point at (400,200), rounded to 7 decimals, in one step; it is chosen, its number is one more, "Shared with: East" is shown and "Point added: {latitude}, {longitude}. Move it to change the border." is announced; (b) only West gets it; (c) the inner district and the hole of the outer one both get it; (d) on the common stretch both get it, on the rest only West; (e) nothing changes and "There is no room for a new point on this side." is shown.
- Observed by: unit; Storybook.

**AC-02** (P1) ← ADM-02, D-04
- Given C and the point added in AC-01(a)
- When PL moves it 20 m east and saves; and in a second case the server stores a new point of a straight shared side for one of the two districts only
- Then West and East have the moved point at the same position and the saved draft has no new overlap or gap; in the second case, after reading again the point is "Shared with" the other district and a move changes both.
- Observed by: API; unit.

**AC-03** (P2) ← ADM-02, D-06, D-08, O-5
- Given C with state `NONE`, and also a city with a slanted side
- When PL (a) adds a point and does not move it; (b) removes a point in the middle of a straight side; (c) adds a point, then moves another point of West only, and saves
- Then in (a) and (b) the page says "These changes do not change any border, so there is nothing to save.", "Save draft" is unavailable, "Undo" is available, no "Unsaved changes" line, leave warning, city mark or "Remove the draft?" appears, and nothing is sent; in (c) West is sent with the new point, and East only if it differs for another reason.
- Observed by: unit; Storybook.

**AC-04** (P1) ← ADM-02, D-04, D-05, O-2
- Given C with a point at (400,200) in both districts, and a point of West on its unshared west side
- When PL presses "Remove this point" on each and saves
- Then the point leaves every ring that had it (West and East, or West only) and every other position stays; the point before it on the ring is chosen, focus stays on the button and "Point removed" is announced; no question is asked; the saved draft of the shared removal has no new overlap or gap.
- Observed by: unit; Storybook; API (the shared removal of a point that was first moved off the line and saved).

**AC-05** (P1) ← ADM-02, D-15, O-2
- Given (a) in T the point of all three districts; (b) a point where the shared side of West and East meets the edge of the city; (c) a district, and a hole, of three points
- When PL presses "Remove this point"
- Then nothing changes, no undo step is added, focus stays on the button, and (a) and (b) say "This point was not removed: borders meet here.", (c) "This point was not removed: a border needs at least three points.". The same points can still be moved.
- Observed by: unit; Storybook.

**AC-06** (P2) ← ADM-02, D-04, D-14, O-3
- Given two districts drawn with a gap, where a point of West has one point of East 30 m away, and a further point of East lies on the side that West has after the join
- When PL presses "Join to the nearest point of another district"
- Then a dialog "Join the points?" says "The point moves 30 m, onto a point of: East. After a save they stay one point." (metres rounded up). "Cancel" changes nothing. "Join" puts the point, in all its districts, exactly at East's position, shares it and the further point with both, announces "Points joined" and is one step; after saving, the closed place is not listed as a gap.
- Observed by: unit; Storybook; API.

**AC-07** (P2) ← ADM-02, D-14, O-3
- Given a chosen point (a) with no point of another district within 100 m, the nearest at 101 m; (b) whose nearest point belongs to one of its own districts, with another district's point at 100 m; (c) shared by West and East, with a point of North 50 m away
- When PL presses the join button, and separately types the coordinates of a point of North and presses "Move here"
- Then (a) "There is no point of another district within 100 m." and no dialog; (b) the dialog offers the other district's point, never one of its own; (c) both West and East get North's point, the dialog names every district of the target and no ring holds a position twice, its closing one apart; the typed move stays refused with "There is already a point in this place. The point was not moved."
- Observed by: unit; Storybook.

**AC-08** (P2) ← D-04, D-09
- Given PL added a point, moved it, removed another point and joined a third
- When PL presses "Undo" four times; and separately moves or joins a point onto the former place of a removed point or of a neighbour's editing point
- Then each press takes back one step in all its districts, chooses the point chosen before it and announces "Undone"; after the fourth the positions equal the opened ones, there are no unsaved changes and "Undo" is unavailable; in the second case every district of that point is sent with it.
- Observed by: unit; Storybook.

**AC-09** (P2) ← ADM-03, ADM-11, D-07
- Given unsaved additions or removals in C
- When "Save draft" (a) gets no answer although the draft was stored; (b) gets a refusal with `SELF_INTERSECTION` after a removal; (c) is pressed when added points take the changed districts over 10,000 positions or 262,144 bytes
- Then (a) the next save finds it stored and says "The draft was saved." without a question; (b) the changes and steps stay and the district is named; (c) nothing is sent and "There are too many points to save in one draft. Undo the changes of some districts." is shown.
- Observed by: unit; Storybook.

**AC-10** (P2) ← D-07, O-4
- Given the page with a chosen point (a) while a save runs, also after leaving the page and coming back; (b) during a conflict; (c) waiting for a click on the map when "Check again" finds the draft `OUT_OF_DATE`; (d) with a refusal message of these actions shown; (e) with unsaved changes, when a reading brings other published districts and the state is `NONE` or `CURRENT`
- When PL uses the controls, (c) discards the draft, or (d) chooses another point
- Then (a) and (b) add, remove, join, move, undo and save do nothing and no second `PUT` is sent; (c) there are no editing controls and the waiting does not come back; (d) the message goes with the other choice; (e) "Undo" and "Save draft" are not shown and "Drop my changes" is the only action on the changes.
- Observed by: Storybook; unit.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-04, DOC-05, D-05, D-10
- Given the page in `uk` and `en`, with district names of 60 characters, with the map and without one
- When it is used at 360 px by keyboard only: add, move by buttons and by coordinates, remove, join and answer its dialog, undo, discard, save
- Then everything works, also without a map; each action and refusal is announced once; focus is never lost; the buttons are at least 24 by 24 px; there is no horizontal scroll of the page and no axe A or AA violation. The group is "Change points", and the help article "District boundaries" in both languages describes adding, removing and joining and no longer says that they are impossible.
- Observed by: Storybook; unit (help and text checks).

**AC-NFR-02** (P3) ← NFR-01, D-02
- Given a model of 10 districts with 6,800 positions, one district of 940
- When a shared point is added, removed, joined and each step is undone
- Then only the districts that have the side or point, or get a point by the join, are new objects; the map gets new data only for the working borders and points and is not made again; no library is added.
- Observed by: unit.
