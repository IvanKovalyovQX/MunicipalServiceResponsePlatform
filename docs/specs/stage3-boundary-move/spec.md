# Specification: stage3-boundary-move (slice 12c-2b)

Stage 3, "The admin moves points of district boundaries, also without a mouse, undoes and saves" (ADM-02, ADM-03, ADM-11, NFR-03). Base: `main` with 12c-2a. Sources: `reviews/reconcile.stage3-boundary-editor.md` (E-1 to E-15 and the Kyiv timing; they win over both analyses), `reviews/ba-business.stage3-boundary-editor.md`, `reviews/ba-technical.stage3-boundary-editor.md`, [risk.md](risk.md) (G-1 to G-15), `docs/specs/stage3-boundary-drafts/spec.md` (the API), `docs/specs/stage3-boundary-page/spec.md` (the page), both backlogs, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: standard.

`GEO` is `services/geo-service/src`, `PANEL` is `apps/admin-panel/src`. "Published outlines", "draft", `version`, `base`, `state` and `problems` are as in 12c-1. The **working map** is what the page shows and would save: published outlines, the draft in their place, and the unsaved moves. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin can correct where district borders run by moving their points, with a mouse, by touch, by keyboard only or without seeing the map, take a step back, and save the result as the city's draft. Neighbouring districts stay joined, and the work is not lost through an ended session, a failed save or a colleague's save.

## 2. Scope

**In scope:** choosing and moving existing points; shared points; refusal to put a point on another; undo; saving; conflicts and failures; unsaved work; the added texts and help; page backlog 1, 2, 3, 6, 9, 10.

**Out of scope:** adding, removing and joining points (12c-2c); publishing (12c-3); adding, renaming, removing districts (12c-4); redo, reset of one district, merging two drafts; any server, contract, database, setting, event or permission change; a new library or service.

## 3. Decisions

"go with your recommendations for 12c-2 and time the Kyiv check", 2027-01-02.

| ID | Decision (`E-n`) | Here |
|---|---|---|
| D-01 | Three slices: see, move and save, add/remove/join. Released with 12c-1 and 12c-3 | 2 |
| D-02 | No new drawing library; MapLibre only | 5 |
| D-03 | Our streets and buildings behind the lines (built in 12c-2a) | unchanged |
| D-04 | A shared point always moves for all its districts | 4.3 |
| D-05 | Without dragging: choose district, border part, point; buttons of 1, 10, 100 m, coordinates, or a click on the new place | 4.2, 4.4 |
| D-06 | Unsaved work stays in the open tab for the same person, also through a new sign-in; warning on leaving | 4.10 |
| D-07 | A colleague saved first: open theirs or replace it with mine, each confirmed; a lost answer is compared before it is called a conflict | 4.9 |
| D-08 | Problems are as of the last save and the page says so; "not checked" is never "none" | 4.7 |
| D-09 | Undo step by step to the last save or opening; no redo, no reset of one district | 4.6 |
| D-10 | Full editing at 360 px | 4.11 |
| D-11 | Fixed sentence about strips outside the city; help article "District boundaries" | 4.1, 9.2 |
| D-12 | 12c-1 backlog 1 to 4 in 12c-2a (done); 5 by D-06 | 5.4 |
| D-13 | Kyiv timing: at most 246 ms of a 2,000 ms limit | 6 |
| D-14 | A point put onto another one is refused; joining is 12c-2c | 4.5 |

E-15 (a hand trial on a real map) is asked after 12c-3.

## 4. Functional behaviour

### 4.1. When editing is offered

For a platform admin, on the page of 12c-2a, with state `NONE` or `CURRENT`. Not with `OUT_OF_DATE`, on a failed reading or without a published map. Access, routes and permissions do not change. A draft saved by a colleague can be edited without a further question. Beside the controls, always: "If you move the edge of the city outwards, no buildings or streets appear there, also after a map update."

Without a canvas (no WebGL, code not loaded) editing stays: lists, buttons, coordinates, undo, save. Only dragging, "Put it on the map" and "Nearest to the middle of the map" are absent.

### 4.2. Choosing a point

- **District:** a labelled list of the shown districts. Nothing is chosen at first.
- **Border part:** "All points", "With {district}" for each district that shares a point with it (by name), and "Not shared with another district", each with its number of points. A part without points is not listed. A point shared with two others is in both their parts.
- **Point:** number field "Point number" with "Point {n} of {m}", "Previous point", "Next point"; they stop at the ends. Order is the order of the rings of the outline as received; parts and holes follow each other. The closing position of a ring is not a point of its own.
- "Nearest to the middle of the map" chooses the nearest point of the chosen district and part (O-5).
- A click or tap on a point of the chosen district on the map chooses it.
- The chosen point is described: latitude and longitude with 7 decimals and the decimal mark of the language, distance from the previous point of the list in metres (rounded), "Shared with: {districts}" or "Not shared with another district".
- Choosing through the controls brings the point to the middle of the map, at a zoom where streets can be told apart (at least 16). A click on the map does not move the view.
- Another district or part starts at point 1. The choice survives a move, undo, save and a reading; if it no longer exists, nothing is chosen.
- Points are drawn from zoom 14; further out the page says "Zoom in to see the points on the map."

### 4.3. Shared points (G-1)

- Points of the working map with the same position (7 decimals) are one point, in whatever ring of whatever district: neighbours, holes, districts inside one another, several parts, both ends of a closed ring. A move changes all of them at once.
- **A point lying on a neighbour's side where the neighbour has no point** (within 5 cm of the side, not at its ends) counts as a point of both. The neighbour gets a point at that place for editing. It is sent only when that district changes, so a neighbour that nothing moved is not changed by this. The rule holds from opening, and so also for the sides next to a moved point.
- A point that is farther than 5 cm from a side is not shared with it. Nothing is snapped or repaired.
- A position is rounded to 7 decimals when it is set. Every other position is sent exactly as received.

### 4.4. Ways to move

| Way | Rule |
|---|---|
| Buttons north, south, west, east | Step 1, 10 or 100 m (10 at first), in metres on the ground in both directions. One press, one step |
| Coordinates | Fields "Latitude" (-90 to 90) and "Longitude" (-180 to 180), filled with the present position; comma or point as decimal mark in both languages; empty or other text refused. "Move here" |
| "Put it on the map" | The next click or tap on the map places the point, then the mode ends. "Cancel" or Escape ends it without a move |
| Drag | Only the chosen point can be dragged, by mouse or touch, with a hit area of at least 24 px. Anywhere else a drag pans and a pinch zooms. One drag, one step, taken at release |

A drag or an armed click that is cut short (Escape, `pointercancel`, release outside the map, an opening dialog such as the session warning) moves nothing and adds no step. Arrow keys on the map keep panning. Each move is announced: "Point moved: {latitude}, {longitude}".

### 4.5. Refused and confirmed moves

- **Onto another point** (D-14): a new position equal, after rounding, to another point of any district, chosen or not. By every way: no move, no step, "There is already a point in this place. The point was not moved."
- **Far** (O-4): more than 1,000 m from where the point is: "Move the point {distance} m?" with "Cancel" and "Move". A move outwards is reported by no check, so a typing error would otherwise pass unseen.
- A move that crosses or touches a border is allowed; the save refuses it.
- The same position as now is not a move.

### 4.6. Undo

"Undo" takes back the latest step in every district that it changed, chooses that point and announces "Undone". Steps go back to the opening or the last successful save; there is no redo and no limit of steps. Back at the saved shapes there are no unsaved changes. States share what did not change.

### 4.7. What the page says while there are unsaved changes

- "Unsaved changes: {districts}" beside the draft line, which keeps describing the saved draft, and "Unsaved changes are kept only while this tab stays open."
- The draft lines of the map (dashed) and "changed in the draft" show the working map.
- Over the list of problems: "Overlaps and gaps do not include your unsaved changes."; in the legend "Overlap (without unsaved changes)" and "Gap (without unsaved changes)". "Checked: ..." and "No overlaps or gaps." keep their meaning under that sentence. Absent `problems` stays "not checked".

### 4.8. Saving

- "Save draft" is available only with unsaved changes. It sends one `PUT` with the `version` and `base` on which the work started, and **every** district whose working outline differs from the published one, also districts of the draft that this admin did not touch. While it runs, moving, undo, save and discard are unavailable; a second press sends nothing.
- When no district differs and a draft exists, saving is a discard: "The boundaries are the same as on the published map. Saving removes the draft." with "Cancel" and "Remove the draft". Only then is `districts: []` sent, and the page reads again (the answer has no problems).
- More than 10,000 positions (closing ones counted) or a body over 262,144 bytes is not sent; the text is that of 413.
- On success the page takes the answer: its version, base, draft and problems; history is emptied; "The draft was saved.", or with state `NONE` "The boundaries are the same as on the published map. There is no draft." Focus goes to the page heading when the button that had it is unavailable.

| Answer | The page (work and history are always kept) |
|---|---|
| 400, errors with `districtId` | One line per entry: "{district}: the border crosses or touches itself." (`SELF_INTERSECTION`) or "{district}: this shape is not a proper area."; "Show on the map" when it has `place` (marked there; it need not be a point of the list). The server names one fault per district. The lines go with the next move, undo or save |
| 400 `districts.points`, 413 | "There are too many points to save in one draft. Undo the changes of some districts." |
| 409 `VERSION_CONFLICT`, 409 `base` or `draft` | 4.9 |
| 502, 503, no answer | "The draft could not be saved. Your changes are kept." Nothing is sent again by itself |
| 401 | Sign-in; 4.10 |
| Other | The panel's problem text |

### 4.9. Conflicts (D-07, G-2, G-6)

The unsaved work keeps the `version` and `base` on which it started. No reading, "Check again", discard or sign-in replaces them. The page compares them with what it reads: after a refused save, and whenever a reading (reopening, "Check again") brings another version or base.

1. **Same districts as sent.** If the saved draft equals what was last sent (a lost answer), the page takes its version. "The same" compares every district of the new answer with the sent working map, whatever direction or start a ring has, points on a straight side ignored. Who saved it alone proves nothing. With no later changes it says "The draft was saved."; otherwise, after the press of "Save draft", it sends the present work on the new version.
2. **`base` differs, `state` is `OUT_OF_DATE`, or 409 on `base` or `draft`:** "The published districts have changed. Your changes cannot be saved." The changes stay on the map to look at. The only action on them is "Drop my changes" (confirmation), after which the page shows what was read. No save, no replace, no retry (O-3).
3. **Only the version differs:** "Another platform administrator saved the draft ({time}).", "You saved the draft in another tab or window ({time}).", or, when there is none now, "The draft was discarded in the meantime." Two actions:
   - "Open the saved draft": confirmation "Your unsaved changes will be lost."; they are dropped only when the saved draft has been read.
   - "Replace it with mine": confirmation "The saved draft is replaced with what you see. Changes saved by others since you started will be lost."; only then is the new version sent with the working map. A still newer version asks again.

   Until one is chosen, moving and "Save draft" are unavailable.

### 4.10. Unsaved work (D-06, G-4, G-5, G-7)

- Held in the memory of the tab, above the routes and outside the query cache, by person and city: outlines, history, chosen point, version, base, what was last sent. Nothing in browser storage, logs or addresses.
- **Other panel pages**, the help link included: no question; kept (O-2). The city list marks the city "unsaved boundary changes".
- **Ended session:** the redirect to sign-in is not stopped; the sign-in and the session warning add "Unsaved changes are kept while this tab stays open." The same person gets the work and history back. The slow upload of 12c-1 backlog 5 is such a 401.
- **Failed later reading:** the problem text, "Your changes are kept." and "Try again"; the work returns with the reading.
- **Another person** signs in: all of it is dropped.
- **Sign out** with unsaved changes (O-1): "Unsaved changes of district boundaries will be lost: {cities}." with "Cancel" and "Sign out". A failed sign-out keeps them. A sign-out in another tab drops them without a question.
- **Reload, close, leaving the application:** the browser's own warning while any city has unsaved changes, on every page; none otherwise.
- **"Discard draft"** with unsaved changes (O-7): the dialog adds "Your unsaved changes will be lost too." Success drops them; cancel, failure and refusal keep them.

### 4.11. Small screens and access

From 360 px without horizontal scrolling; the map is above the controls. Every action works by keyboard; dragging is never the only way (WCAG 2.5.7). Buttons, fields and hit areas at least 24 px. Results are announced once in a polite region; refusals and conflicts as alerts. Focus returns to the control that opened a dialog, or to the heading when it is gone. Changing the language keeps the work.

### 4.12. Interface texts

New keys `admin.boundary.edit.*`; existing texts do not change.

| Key | `en` | `uk` |
|---|---|---|
| `title` | Move points | Переміщення точок |
| `outside` | If you move the edge of the city outwards, no buildings or streets appear there, also after a map update. | Якщо відсунути край міста назовні, будівлі та вулиці там не з’являться, навіть після оновлення мапи. |
| `district` | District | Район |
| `choose` | Choose a district | Виберіть район |
| `part` | Part of the border | Ділянка межі |
| `all` | All points ({{number}}) | Усі точки ({{number}}) |
| `with` | With {{district}} ({{number}}) | Спільні з районом {{district}} ({{number}}) |
| `own` | Not shared with another district ({{number}}) | Не спільні з іншим районом ({{number}}) |
| `pointNumber` | Point number | Номер точки |
| `pointOf` | Point {{n}} of {{total}} | Точка {{n}} з {{total}} |
| `previous` | Previous point | Попередня точка |
| `next` | Next point | Наступна точка |
| `nearest` | Nearest to the middle of the map | Найближча до центру мапи |
| `distance` | {{metres}} m from the previous point | {{metres}} м від попередньої точки |
| `sharedWith` | Shared with: {{districts}} | Спільна з: {{districts}} |
| `notShared` | Not shared with another district | Не спільна з іншим районом |
| `zoomIn` | Zoom in to see the points on the map. | Наблизьте мапу, щоб побачити точки. |
| `step` | Step | Крок |
| `metres` | {{number}} m | {{number}} м |
| `north` | Move north | На північ |
| `south` | Move south | На південь |
| `west` | Move west | На захід |
| `east` | Move east | На схід |
| `latitude` | Latitude | Широта |
| `longitude` | Longitude | Довгота |
| `badLatitude` | Enter a latitude from -90 to 90. | Введіть широту від -90 до 90. |
| `badLongitude` | Enter a longitude from -180 to 180. | Введіть довготу від -180 до 180. |
| `moveHere` | Move here | Перемістити сюди |
| `onMap` | Put it on the map | Поставити на мапі |
| `onMapWait` | Click or tap the new place on the map. | Клацніть або торкніться нового місця на мапі. |
| `moved` | Point moved: {{latitude}}, {{longitude}} | Точку переміщено: {{latitude}}, {{longitude}} |
| `taken` | There is already a point in this place. The point was not moved. | У цьому місці вже є точка. Точку не переміщено. |
| `farTitle` | Move the point {{metres}} m? | Перемістити точку на {{metres}} м? |
| `farText` | This is a long way. Check the new place. | Це велика відстань. Перевірте нове місце. |
| `farConfirm` | Move | Перемістити |
| `undo` | Undo | Скасувати крок |
| `undone` | Undone | Крок скасовано |
| `unsaved` | Unsaved changes: {{districts}} | Незбережені зміни: {{districts}} |
| `tabOnly` | Unsaved changes are kept only while this tab stays open. | Незбережені зміни зберігаються, лише доки відкрита ця вкладка. |
| `kept` | Unsaved changes are kept while this tab stays open. | Незбережені зміни зберігаються, доки відкрита ця вкладка. |
| `stillKept` | Your changes are kept. | Ваші зміни не втрачено. |
| `marked` | unsaved boundary changes | є незбережені зміни меж |
| `notIncluded` | Overlaps and gaps do not include your unsaved changes. | Накладання та розриви не враховують ваших незбережених змін. |
| `legendOverlap` | Overlap (without unsaved changes) | Накладання (без незбережених змін) |
| `legendGap` | Gap (without unsaved changes) | Розрив (без незбережених змін) |
| `save` | Save draft | Зберегти чернетку |
| `saved` | The draft was saved. | Чернетку збережено. |
| `samePublished` | The boundaries are the same as on the published map. There is no draft. | Межі такі самі, як на опублікованій мапі. Чернетки немає. |
| `removeTitle` | Remove the draft? | Видалити чернетку? |
| `removeText` | The boundaries are the same as on the published map. Saving removes the draft. | Межі такі самі, як на опублікованій мапі. Збереження видалить чернетку. |
| `removeConfirm` | Remove the draft | Видалити чернетку |
| `crosses` | {{district}}: the border crosses or touches itself. | {{district}}: межа перетинає або торкається сама себе. |
| `notArea` | {{district}}: this shape is not a proper area. | {{district}}: ця фігура не є правильною площею. |
| `tooLarge` | There are too many points to save in one draft. Undo the changes of some districts. | Забагато точок для однієї чернетки. Скасуйте зміни в частині районів. |
| `failed` | The draft could not be saved. Your changes are kept. | Не вдалося зберегти чернетку. Ваші зміни не втрачено. |
| `theirs` | Another platform administrator saved the draft ({{time}}). | Інший адміністратор платформи зберіг чернетку ({{time}}). |
| `mineElsewhere` | You saved the draft in another tab or window ({{time}}). | Ви зберегли чернетку в іншій вкладці або вікні ({{time}}). |
| `discarded` | The draft was discarded in the meantime. | Тим часом чернетку відкинули. |
| `open` | Open the saved draft | Відкрити збережену чернетку |
| `openText` | Your unsaved changes will be lost. | Ваші незбережені зміни буде втрачено. |
| `replace` | Replace it with mine | Замінити її моєю |
| `replaceText` | The saved draft is replaced with what you see. Changes saved by others since you started will be lost. | Збережену чернетку буде замінено тим, що ви бачите. Зміни, збережені іншими після початку вашої роботи, буде втрачено. |
| `mapChanged` | The published districts have changed. Your changes cannot be saved. | Опубліковані райони змінилися. Ваші зміни неможливо зберегти. |
| `drop` | Drop my changes | Відмовитися від моїх змін |
| `dropText` | Your unsaved changes will be lost. This cannot be undone. | Ваші незбережені зміни буде втрачено. Це не можна скасувати. |
| `alsoUnsaved` | Your unsaved changes will be lost too. | Ваші незбережені зміни також буде втрачено. |
| `signOutTitle` | Sign out? | Вийти? |
| `signOutText` | Unsaved changes of district boundaries will be lost: {{cities}}. | Незбережені зміни меж районів буде втрачено: {{cities}}. |

"Cancel", "Sign out", "Try again" and "Show on the map" are the present texts.

## 5. Technical design

No change of `api.yaml`, `internal.yaml`, `GEO`, the gateway, the database or settings. The present `PUT` carries the save; `FieldError.districtId` and `place` are already given.

### 5.1. Modules

| Where | Change |
|---|---|
| `PANEL` pure modules (`boundary-edit*`) | Shared-point model, border parts, metres, moves and refusals, undo, body to send and its limits, comparison with a read draft |
| `PANEL` work store | Above the routes (in the root route's element), outside the query cache; owner and city; warns before unload; asked by sign-out, sign-in, the city list and the other-tab message |
| `PANEL` page and blocks | Controls, save, conflict and dialogs, in new files beside `boundary-page.tsx` (file size); `api.ts` gets `saveBoundaryDraft` |
| `packages/map` `BoundaryMap` | Optional editing input: points of the chosen district, chosen point, armed click, drag of the chosen point, reports of chosen point, new place and middle of the map. Without them it behaves as now |
| `packages/i18n`, `docs/help` | 4.12, 9.2 |

The model is not put into `packages/map` (as the technical analysis suggested): the panel may import that package only dynamically (12c-2a AC-NFR-02), and editing must work without the map. It is not in `packages/ui`: nothing else uses it. Data ownership is unchanged: the server stays the judge of shapes, versions and problems.

### 5.2. Redrawing

A move replaces only the districts that have the point. The map gets new data for the working borders and the points only; during a drag only the sides at the point are redrawn. Published borders, problems and names are not set again; showing a place sets the highlight only. A new release in a reading changes the background sources without making the map again.

### 5.3. Compatibility and going back

The older panel reads drafts saved by this one; nothing else changes. Released with 12c-1, 12c-2a, 12c-2c and 12c-3.

### 5.4. Backlog (O-8)

| Item | Here? |
|---|---|
| Page 1 ("Try again" gives no sign), 2 (story for a 401), 3 ("Check again" by keyboard) | Yes: the same files |
| Page 6 (new map loses the view; all sources set again) | Yes: AC-NFR-02 |
| Page 9 (thin overlap and gap differ by colour only: different edge lines), 10 (silent "Check again", equal button names, unnamed legend) | Yes: small, AC-NFR-01 |
| Page 4 (more server tests of 53200 and class 54) | No: server code is not touched; moved to "any" |
| Page 5, 7, 8, 11 | No, as listed there |
| 12c-1 item 5 (slow upload gives 401) | The work survives (4.10). The 401 itself stays in the backlog: changing it changes authentication |

### 5.5. Tests

- **Unit:** 4.3 to 4.6, 4.8, the comparison of 4.9, kept work and owner, gesture rules with a fake map, sources updated, limits, body bytes.
- **Contract:** panel to gateway: save with outlines and its answer, 400 with `place`, 409 version and `base`, 413.
- **API:** a shared move saved for both districts with no new problem, also with a point on the neighbour's side; the other district of a draft survives; stale version and changed map refused (existing tests of 12c-1 count).
- **Storybook:** the page with a stand-in map for 4.1 to 4.10, keyboard, 360 px, both languages, axe; one story of the real canvas with points.

The 12c-2a stories that say that no control moves a point or saves (its AC-02), and the rule that a click on the map changes nothing, change with this slice: that behaviour is replaced here, not weakened.

### 5.6. Not proven by these tests

Dragging, tapping and pinching on the real map; that points can be picked where many are close; the browser's own close warning; drawing speed on Kyiv; the look; Safari; real screen readers; true races of two admins; a real slow upload. E-15 may cover some. The D-13 timing is of an idle machine.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Accessibility, layout | WCAG 2.2 AA, no A or AA axe violation, keyboard only, 360 px, targets 24 px | AC-NFR-01 |
| Performance | A step or a drag changes only what moved; no map remade | AC-NFR-02 |
| Reliability | No end of session, failed save or reading, or warning dialog loses unsaved work or sends it without a press | AC-07, AC-09 |
| Security, privacy | Work only in memory, only for its owner; typed numbers checked; names shown as text | AC-04, AC-09 |

## 7. Choices for the owner

Approving the criteria accepts the recommendations unless you say otherwise.

| ID | Choice | Recommendation |
|---|---|---|
| O-1 | Explicit "Sign out" with unsaved work | Warn, then drop it. A sign-out in another tab also drops it, without a warning: after signing out nothing of the person stays. (The staff portal differs: it does not ask) |
| O-2 | Moving to another panel page with unsaved work | No question; keep it in the tab, say so on the page and mark the city in the list. The browser warns on reload and close |
| O-3 | The published map changed: the work can never be saved | Say so and offer only to drop it (it stays visible until then) |
| O-4 | A move of many kilometres by a typing error | Ask first when a point moves more than 1,000 m |
| O-5 | E-5 does not name "the point nearest the middle of the map" (proposed in the business analysis). Without it one of 900 points is found only by number | Add the one button |
| O-6 | What "onto another point" means | The same coordinates after rounding to 7 decimals (about 1 cm). A wider distance would block real points that lie close |
| O-7 | "Discard draft" while there are unsaved changes | Keep the button; the dialog says that they are lost too |
| O-8 | Backlog | As 5.4 |

## 8. As built

- In `apps/admin-panel/src`: `boundary-shape.ts` (geometry), `boundary-work.ts` (the work, undo, what is sent, comparison, the store of the tab), `use-boundary-editor.ts` (moves, save, conflicts), `boundary-workspace.tsx` and `screens/boundary-editor.tsx`, `screens/boundary-saving.tsx`. In `packages/map`: `boundary-gestures.ts` and `boundary-updates.ts`.
- A reading that finds the draft exactly as this tab sent it, after an answer was lost, is the one case in which a reading gives the work a new version (AC-08(b); the last sentence of AC-08 does not name it).
- No distance is shown at the first point of a part: 4.2 does not say what it would be.
- "Check again" with the same result says the same sentence again, and the legend has the name "Legend" of the other maps. Neither needed a new text.
- "The draft was saved." goes with the next move, undo or save. Waiting for a place on the map ends for good when a save begins.
- After a save on a map that is out of date the focus goes to the title, because the controls are gone.

**Not proven** by the allowed tests: dragging, tapping and pinching on the real map, and picking a point where many are close (a fake map and a stand-in were used); the browser's own question before the tab is closed; the speed of drawing Kyiv; the look; a real screen reader, Safari and phones; two admins at the same moment. Integration tests, the look run and speed runs were not run.

## 9. New texts of the documents

Applied by the build after approval. `REQUIREMENTS.md`, `TESTING.md`, `ROLLBACK.md`, `BACKUP.md` do not change; `SLICES.md` only its Status at acceptance. `PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.

### 9.1. `ARCHITECTURE.md`, paragraph "Boundary drafts", at the end

> The admin panel edits points of these borders itself: equal positions, and a point lying on a neighbour's side, move for all districts that have them. It keeps unsaved work in the memory of the tab for its owner, and saves the whole draft with the version and fingerprint on which the work started.

### 9.2. Help, article `district-boundaries`

`docs/help/en/district-boundaries.md`, after the paragraph "A draft holds changed borders ...":

```markdown
## Moving points

Choose a district, a part of its border and a point: by its number, with **Previous point** and **Next point**, with **Nearest to the middle of the map**, or on the map. Move it with the buttons by 1, 10 or 100 m, type its latitude and longitude, choose **Put it on the map** and click the new place, or drag the chosen point. A point that districts share moves for all of them. A point cannot be put onto another one. A move of more than 1 km asks first. **Undo** takes back one step, as far as the last save.

If you move the edge of the city outwards, no buildings or streets appear there, also after a map update. The page does not tell which street a border follows: check it on the map.

Points cannot yet be added or removed. A computer is easier than a phone for long borders.

## Saving

**Save draft** saves all changed borders. A border that crosses or touches itself is refused. Overlaps and gaps do not stop saving; the list shows them after the save.

If someone saved first, choose **Open the saved draft** (your changes are lost) or **Replace it with mine** (theirs are lost). If the published districts have changed, your changes cannot be saved.

## Unsaved changes

They are kept only while this tab stays open, also on other pages of the panel and after a session ends, when you sign in again. Reloading or closing the tab loses them; **Sign out** asks first.
```

`docs/help/uk/district-boundaries.md`, the same place:

```markdown
## Переміщення точок

Виберіть район, ділянку його межі та точку: за номером, кнопками **Попередня точка** й **Наступна точка**, кнопкою **Найближча до центру мапи** або на мапі. Перемістіть її кнопками на 1, 10 або 100 м, введіть широту й довготу, виберіть **Поставити на мапі** й клацніть нове місце або перетягніть вибрану точку. Спільна для районів точка переміщується в усіх. Точку не можна поставити на іншу. Перед переміщенням понад 1 км сторінка перепитає. **Скасувати крок** повертає на один крок, до останнього збереження.

Якщо відсунути край міста назовні, будівлі та вулиці там не з’являться, навіть після оновлення мапи. Сторінка не каже, якою вулицею йде межа: перевіряйте це на мапі.

Додавати й видаляти точки поки не можна. Довгі межі зручніше змінювати на комп’ютері, а не на телефоні.

## Збереження

**Зберегти чернетку** зберігає всі змінені межі. Межу, яка перетинає або торкається сама себе, буде відхилено. Накладання та розриви не заважають зберегти; список показує їх після збереження.

Якщо хтось зберіг раніше, виберіть **Відкрити збережену чернетку** (ваші зміни буде втрачено) або **Замінити її моєю** (втрачено буде чужі). Якщо опубліковані райони змінилися, ваші зміни зберегти неможливо.

## Незбережені зміни

Вони зберігаються, лише доки відкрита ця вкладка, також на інших сторінках панелі та після завершення сеансу, коли ви увійдете знову. Перезавантаження або закриття вкладки їх видаляє; перед виходом з облікового запису сторінка перепитає.
```
