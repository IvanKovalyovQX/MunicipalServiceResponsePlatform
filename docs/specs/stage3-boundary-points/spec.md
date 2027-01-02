# Specification: stage3-boundary-points (slice 12c-2c)

Stage 3, "Points of a boundary are added, removed and joined" (ADM-02, ADM-03, NFR-03). Base: `main` with 12c-2b. Sources: `reviews/reconcile.stage3-boundary-editor.md` (E-1 to E-15; they win over both analyses), `reviews/ba-business.stage3-boundary-editor.md` (G-2, Q-3), `reviews/ba-technical.stage3-boundary-editor.md` (item 9), [risk.md](risk.md) (G-1 to G-10), `docs/specs/stage3-boundary-move/spec.md` (12c-2b, whose rules stay unless changed here), `reviews/backlog.stage3-boundary-move.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: standard.

`GEO` is `services/geo-service/src`, `PANEL` is `apps/admin-panel/src`. The **working map**, "point" (equal positions at 7 decimals), "shared point" and "editing point" (a point that a district did not have itself and got because it lies on its side, 12c-2b 4.3) are as in 12c-2b. A **side** is the line between two points that follow each other in a ring; the same side may be in several rings, in either direction. Statements about the code come from reading it; the two named in 4.6 were also tried with the built modules.

## 1. Goal and user value

A platform admin can give a district border a new course and close small gaps exactly: add a point, remove a point, and join a point to a point of another district, without a mouse too, and take each step back. Neighbours that are joined stay joined.

## 2. Scope

**In scope:** add, remove and join; their refusals; undo of each; what counts as an unsaved change; texts and help; part of the 12c-2b backlog (5.4).

**Out of scope:** a click on a line to add a point; putting a point onto a side of a neighbour by an action of its own; "separate the districts"; replacing a stretch of a border; redo; publishing (12c-3); adding, renaming, removing districts (12c-4); any server, contract, database, setting, event or permission change; a new library.

## 3. Decisions

"go with your recommendations for 12c-2 and time the Kyiv check", 2027-01-02.

| ID | Decision (`E-n`) | Here |
|---|---|---|
| D-01 | 12c-2c adds, removes and joins points. Released with 12c-1 and 12c-3 | 2 |
| D-02 | No new drawing library; MapLibre only | 5 |
| D-04 | A shared point is changed for all its districts: moved, added, removed (E-4, Q-3) | 4.2 to 4.4 |
| D-05 | Everything without dragging and without a mouse (E-5) | 4.1 |
| D-06 | Unsaved work stays in the open tab (E-6) | unchanged |
| D-07 | Conflicts and lost answers as in 12c-2b (E-7) | 4.7 |
| D-08 | Problems are as of the last save (E-8) | unchanged |
| D-09 | Undo step by step; no redo (E-9) | 4.5 |
| D-10 | Full editing at 360 px (E-10) | 4.8 |
| D-14 | A point put onto another one by a move is refused; joining is its own action (E-14) | 4.4 |
| D-15 | A point where the set of neighbours changes can be moved but not removed; there is no "separate the districts" action (accepted with Q-3) | 4.3 |

## 4. Functional behaviour

### 4.1. The three actions

Buttons in the group of the chosen point: "Add a point after this one", "Remove this point", "Join to the nearest point of another district". They are offered when editing is offered (12c-2b 4.1), so to a platform admin only; they work without a map, and are unavailable while a save runs and during a conflict. A refusal is an alert, said again at each try; the button stays available and keeps the focus, nothing changes and no undo step is added. Each accepted action is one undo step and ends the waiting for a click on the map. The group and the help speak of changing points, not only of moving them (4.9).

### 4.2. Add (O-1)

- The new point is the middle of the side from the chosen point to the next one of its ring, rounded to 7 decimals. That is the side to point number n+1, except at the last point of a ring, where it goes back to the first of that ring. If the chosen district has the chosen point in more than one ring, the first ring in the order of the list counts.
- It is added to **every** ring of every district that has this side: a neighbour, a hole around a district that lies inside another, each part. Sides that only partly match are already cut at the same places by the editing points of 12c-2b. Borders farther than 5 cm apart are not the same side, so only one of them gets the point.
- It is chosen, its number is one more than before, and the part is widened to "All points" if the point is not in it.
- Refused when the rounded middle is an existing point (the side is too short): "There is no room for a new point on this side."
- It is then moved with every way of 12c-2b.

### 4.3. Remove (O-2)

- The chosen point is taken out of every ring that has it; the two points beside it become one side. A ring whose first point is removed is closed again at its new first point.
- Refused when all rings together give it more than two different neighbouring points: "This point was not removed: borders meet here." This covers three districts in one point, the end of a shared stretch (also at the edge of the city), two districts that touch in one point, and a ring that touches itself.
- Refused when a ring that has it would keep fewer than three different points: "This point was not removed: a border needs at least three points." A triangle, a hole included, can be changed but not shrunk.
- After removal the point before it on that ring is chosen (the part widens if needed). Focus stays on "Remove this point".
- There is no question before a removal, also of a point far from the new side: "Undo" takes it back.
- A border that then crosses itself or has no area is refused by the save (12c-2b 4.8). A new side may run over a district that does not share it: the list shows the overlap or gap after the save. A change outwards at the edge of the city is reported by no check (sentence of 12c-2b 4.1).

### 4.4. Join (O-3)

- The target is the nearest point of the working map that **no** district of the chosen point has, at most 100 m away (metres on the ground, as in 12c-2b). Of two equally near, the one of the district first in the list.
- None: "There is no point of another district within 100 m." Points of the chosen point's own districts are never targets, so two points of one district cannot be joined and no ring gets the same point twice.
- Otherwise a dialog "Join the points?": "The point moves {metres} m, onto a point of: {districts}. After a save they stay one point." with "Cancel" and "Join". Metres are rounded up to a whole number. All districts of the target are named. No second question follows.
- "Join" checks again; if editing is no longer possible or the target is gone, nothing changes. Otherwise it moves the chosen point, in all its districts, to exactly the position of the target, which then belongs to all of them. The rule of points on a neighbour's side (12c-2b 4.3) is then applied again, so a neighbour's point that now lies on a side is shared at once. All of this is one step.
- A join may make a border cross itself (refused by the save) or make an overlap or gap (listed after the save).
- Joining is to points only. Moving onto a point by buttons, coordinates, click or drag stays refused.

### 4.5. Undo

"Undo" takes back an addition, removal or join like a move: all districts, the editing points of that step, and the choice before it. There is no redo. Which points are a district's own belongs to each state: a point moved or joined onto the former place of an editing point or of a removed point is a real point of its districts and is sent for each of them (12c-2b backlog 5).

### 4.6. What counts as an unsaved change

Two facts of the code force a rule. `GEO` drops a sent outline that covers the same area as the published one (`sameAsPublished`). `PANEL` counts a district as unsaved when its positions differ, but leaves it out of what it sends when its area is the published one. So today a move along a straight side offers "Save draft", answers "The boundaries are the same as on the published map" and loses the move. A new point on a straight side would do the same. A rounded middle of a slanted side is a few millimetres off the line, so without a rule it would instead change two districts that nobody changed.

- A new point that was not moved is no change, whether the side is straight or slanted. It is handled like an editing point: shown, sent only with a district that changes for another reason (O-5).
- A district is unsaved only when a save would store something else for it than is stored now. "Unsaved changes", "Save draft", the leave warnings, the mark in the city list and the question "Remove the draft?" follow this.
- When the shown points differ from the saved ones and nothing is unsaved, the page says "These changes do not change any border, so there is nothing to save." "Undo" stays available. This covers a new unmoved point, and the removal or move of a point on a straight side of a district that equals the published one.
- Such a point lasts while the work is kept. A reading with a new version or base, or a save, may take it away (or bring back a removed one). The border is the same either way.
- A point that one district of a shared side keeps and the other loses, because `GEO` dropped the other's outline, becomes shared again at the next reading by the 5 cm rule (BA technical item 9). It is never moved for one side only.

### 4.7. Saving, limits, lost answers

Saving, refusals and conflicts are those of 12c-2b 4.8 to 4.9. A new point adds one position for each ring that gets it; more than 10,000 positions or 262,144 bytes are not sent, with the present text. There is no separate limit on adding. The comparison after a lost answer ignores points on a straight side, as before.

### 4.8. Small screens and access

As 12c-2b 4.11. Announced once, politely: "Point added: {latitude}, {longitude}. Move it to change the border.", "Point removed", "Points joined", "Undone". No keyboard shortcuts are added.

### 4.9. Interface texts

Keys `admin.boundary.edit.*`. `title` changes; the others are new.

| Key | `en` | `uk` |
|---|---|---|
| `title` | Change points | Зміна точок |
| `add` | Add a point after this one | Додати точку після цієї |
| `added` | Point added: {{latitude}}, {{longitude}}. Move it to change the border. | Точку додано: {{latitude}}, {{longitude}}. Перемістіть її, щоб змінити межу. |
| `noRoom` | There is no room for a new point on this side. | На цій стороні немає місця для нової точки. |
| `remove` | Remove this point | Видалити цю точку |
| `removed` | Point removed | Точку видалено |
| `meet` | This point was not removed: borders meet here. | Точку не видалено: тут сходяться межі. |
| `tooFew` | This point was not removed: a border needs at least three points. | Точку не видалено: межа повинна мати щонайменше три точки. |
| `join` | Join to the nearest point of another district | З’єднати з найближчою точкою іншого району |
| `joinTitle` | Join the points? | З’єднати точки? |
| `joinText` | The point moves {{metres}} m, onto a point of: {{districts}}. After a save they stay one point. | Точка переміститься на {{metres}} м, на точку районів: {{districts}}. Після збереження це буде одна точка. |
| `joinConfirm` | Join | З’єднати |
| `joined` | Points joined | Точки з’єднано |
| `noNear` | There is no point of another district within 100 m. | У межах 100 м немає точки іншого району. |
| `noChange` | These changes do not change any border, so there is nothing to save. | Ці зміни не змінюють жодної межі, тож зберігати нічого. |

## 5. Technical design

No change of `api.yaml`, `internal.yaml`, `GEO`, the gateway, the database or settings. Data ownership is unchanged: the server judges shapes, versions and problems. Module boundaries stay as in 12c-2b.

### 5.1. Modules

| Where | Change |
|---|---|
| `PANEL` pure modules (`boundary-shape.ts`, `boundary-work.ts`) | Add, remove, join and their refusals; the sets of editing and new points kept with each state (work, saved, step, sent) and not once for the work; the rule of 4.6 for unsaved districts. No action leaves a ring with a repeated position, the closing one apart |
| `PANEL` editor and controls | Three buttons, one dialog, messages and announcements. `screens/boundary-editor.tsx` is near the file size limit: new controls in a new file |
| `packages/map` | No change expected: it is given the new lists of points and sides |
| `packages/i18n`, `docs/help`, `ARCHITECTURE.md` | 4.9, 8 |

### 5.2. Redrawing

Add, remove and join replace only the districts that have the side or point (after a join, also a neighbour that got an editing point). The map gets new data for the working borders and points only.

### 5.3. Compatibility and going back

Drafts saved here are ordinary outlines that 12c-2a and 12c-2b read. Released with 12c-1 to 12c-3.

### 5.4. Backlog of 12c-2b (O-4)

| Item | Here? |
|---|---|
| 1 (leave and return during a slow save unlocks controls; second `PUT`) | Yes: three more actions would be unlocked |
| 2 (keyboard walk at 360 px), 4 (three districts, district in a hole, 940 points) | Yes: the same tests are needed here |
| 5 (point on the former place of an editing point is not sent) | Yes: needed by 4.5 |
| 8, only "old messages stay after another choice" | Yes: there are more messages now |
| 11 (waiting for a place outlives "out of date") | Yes: one condition |
| 13 ("Undo" and "Save draft" stay in sight, unavailable, after the published districts changed with state `NONE` or `CURRENT`) | Yes: 12c-2b AC-08(c) says that there is no "Save draft" then; both are hidden |
| 3, 9, 10, 12 and the rest of 8 | No: they do not touch these actions; move to 12j-1 |

6 and 7 are already marked 12j-1.

### 5.5. Tests

- **Unit:** 4.2 to 4.7: rings (holes, parts, district inside another, partial sides), refusals, join target and limit, undo, unsaved rule with a straight and a slanted side, positions and bytes, comparison after a lost answer.
- **Contract:** no new interaction; the present consumer and provider tests of the save stay.
- **API:** a point added on a shared side, moved and saved for both; a save in which the server keeps only one of the two; a removal and a join saved with no new problem.
- **Storybook:** the three actions with the stand-in map, dialog, refusals, locked states, keyboard, 360 px, both languages, axe.

The 12c-2b rule "back at the saved shapes, Undo is unavailable" stays for moves. New: "Undo" can be available while "Save draft" is not (4.6).

### 5.6. Not proven by these tests

Real map behaviour, picking among close points, the look, Safari, real screen readers, speed on Kyiv, two admins at once. E-15 may cover some. The joining on reading and after a join can be slow for thousands of points on one meridian (12c-2b backlog 7, 12j-1).

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Accessibility, layout | WCAG 2.2 AA, no A or AA axe violation, keyboard only, 360 px, targets 24 px | AC-NFR-01 |
| Performance | Only affected districts change; no map remade, no library added | AC-NFR-02 |
| Reliability | No second save while one runs; a lost answer is compared | AC-09, AC-10 |

## 7. Choices for the owner

Approved by the owner on 2027-01-02 as recommended.

| ID | Question | Recommendation | Reason | Consequence |
|---|---|---|---|---|
| O-1 | How is a point added? | "Add a point after this one": middle of the side to the next point of the ring, in every district with that side; chosen, then moved as in 12c-2b. No click on the line. A side too short is refused | One button works by keyboard, touch and screen reader, and reuses every way of moving | Two actions for a new bend. A mouse user cannot add by clicking the line. To add before a point, choose the one before it |
| O-2 | When may a point be removed? | Only where its rings give it no more than two different neighbouring points, and each ring keeps three. Otherwise refuse with the reason. No question first | Where borders meet, removal leaves a hole or an overlap (Q-3) | Meeting points and triangles can only be moved. A removal that shifts a border a long way, also outwards at the city edge, is not asked about, unlike a move over 1 km; "Undo" is the guard, and inside the city the list after the save. `risk.md` would rather ask when the border moves far: that is one more dialog |
| O-3 | How are points joined, and how far? | The nearest point that none of the chosen point's districts has, after a dialog with district and metres; at most 100 m. Correction of the proposal: no separate refusal for two points of one district, as they are never offered | Closes the differences between two drawn borders without joining across a street block by mistake | One cannot pick another target than the nearest: move closer first. A gap wider than 100 m is closed by moving, then joining. A point cannot be joined to the middle of a neighbour's side |
| O-4 | Which 12c-2b minors? | 1, 2, 4, 5, 11, 13 and one part of 8 (5.4) | They touch these actions or their tests | 3, 9, 10, 12 and the rest of 8 wait for 12j-1 |
| O-5 | What is a new point that was not moved? | No change: not unsaved, "Save draft" stays unavailable for it, and the page says so; the same for other edits that change no border (4.6) | The server cannot keep it on a straight side, and on a slanted side it would change two districts by millimetres. It also ends a fault of 12c-2b that loses a move along a straight side | Such a point is lost on reload or with a new reading. To keep a point, move it |

## 8. New texts of the documents

Applied by the build after approval. `REQUIREMENTS.md`, `TESTING.md` do not change; `SLICES.md` only its Status at acceptance. `PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.

### 8.1. `ARCHITECTURE.md`, paragraph "Boundary drafts"

After "...move for all districts that have them." add:

> It adds, removes and joins points in the same way, for every district that has the side or the point, and treats a change that a save would not store, such as a new point that was not moved, as no change.

### 8.2. Help, article `district-boundaries`

In `docs/help/en/district-boundaries.md` rename the heading "Moving points" to "Changing points", and replace "Points cannot yet be added or removed. A computer is easier than a phone for long borders." with:

```markdown
**Add a point after this one** puts a point in the middle of the side to the next point, for every district that shares the side. Move it: until then the border is the same and the point is not saved. **Remove this point** takes it out of every district that has it. A point where borders meet or split cannot be removed, and a border keeps at least three points. **Join to the nearest point of another district** moves the chosen point onto that point, if it is within 100 m, after asking you. After a save they stay one point. **Undo** takes back these steps too.

A computer is easier than a phone for long borders.
```

In `docs/help/uk/district-boundaries.md` rename "Переміщення точок" to "Зміна точок", and replace "Додавати й видаляти точки поки не можна. Довгі межі зручніше змінювати на комп’ютері, а не на телефоні." with:

```markdown
**Додати точку після цієї** ставить точку посередині сторони до наступної точки в усіх районах, які мають цю сторону. Перемістіть її: доти межа не змінюється і точка не зберігається. **Видалити цю точку** прибирає її з усіх районів, які її мають. Точку, де межі сходяться або розходяться, видалити не можна, а в межі залишається щонайменше три точки. **З’єднати з найближчою точкою іншого району** після запитання переміщує вибрану точку на ту точку, якщо вона не далі ніж за 100 м. Після збереження це буде одна точка. **Скасувати крок** повертає й ці дії.

Довгі межі зручніше змінювати на комп’ютері, а не на телефоні.
```

## 9. As built

- **AC-04 and AC-03(b).** "Removes ... and saves" holds for a point that is off the line. A point on a straight side of a published border leaves nothing to save.
- **AC-10(c).** There are no editing controls while the draft is out of date. After a discard they are offered again, and the waiting does not come back.
- **AC-05.** When both reasons hold, "borders meet here" is said.
- **AC-07.** Join distances are compared to 0.1 m, because a position of 7 decimals is not exact to the centimetre.
- **4.5.** A point's place in the set of editing points is not taken out when the point moves. It counts as one for editing only while it lies on the side between its neighbours, so a point that comes there is sent whenever a border changes.
- **AC-10(e).** With other published districts all editing controls go, as with `OUT_OF_DATE`.
- **Map.** One rule was added to `packages/map`: a drag ends without a move when another point was chosen meanwhile.
- **AC-NFR-02.** "The map is not made again" rests on the unchanged map code and its stories; a unit test cannot show it.
