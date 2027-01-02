# Test plan: stage3-boundary-move (slice 12c-2b)

Base: `main` with 12c-2a. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (standard). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. It is planned from the spec, so function and file names may differ.

Short paths: `AP` = `apps/admin-panel/src`, `MAP` = `packages/map/src`, `API` = `tests/api/src`. C, PL, PL2, "the page" and "the path" are as in the criteria.

**Titles.** New titles start with `stage3-boundary-move AC-NN` and the requirement IDs. A title claims no more than its assertions prove: where a test proves a part, the title says which in brackets, for example `(the model only)`, `(the stand-in map)`, `(the request only)`, `(the handler only)`.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different behaviour. Test numbers are those of sections 2 to 5.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Choose district, part, point; what is said of it; sentence and help | storybook (E1); unit (U1, U11) | Controls and texts by keyboard; parts, order and distance are rules | new `AP/boundary-edit.stories.tsx`; new `AP/boundary-edit.spec.ts`; help specs | automated |
| AC-02 | Move by buttons and coordinates; shared points | unit (U1, U2); api (A1); storybook (E2) | Pure geometry; only PostGIS says "no gap"; the controls drive the model | `AP/boundary-edit.spec.ts`; `API/boundary-problems.spec.ts` | automated |
| AC-03 | Put on the map, drag, cut short | unit (U8); storybook (E3) | Gesture rules need a fake map; the page obeys what the map reports | new `MAP/boundary-gestures.spec.ts`; `boundary-edit.stories.tsx` | automated |
| AC-04 | Onto a point, far, wrong numbers | unit (U2); storybook (E4) | Rules; dialog, field errors and announcements | `boundary-edit.spec.ts`, `boundary-edit.stories.tsx` | automated |
| AC-05 | Undo | unit (U3); storybook (E5) | History is data; focus and announcement are page behaviour | same | automated |
| AC-06 | Save, remove the draft, limits | storybook (V1, V2); unit (U4, U7); contract (C1); api (A1) | Page flow; body and limits are rules; request shape; stored result | new `AP/boundary-save.stories.tsx`, new `AP/boundary-save.spec.ts` | automated |
| AC-07 | Refused and failed saves | storybook (V3); contract (C1); unit (U5) | Each answer is faked at will | `boundary-save.stories.tsx`; `AP/boundary.spec.ts` | automated |
| AC-08 | Conflicts and lost answer | unit (U5); storybook (V4, V5); contract (C1); api (A2) | Comparison is a rule; choices and dialogs are page; 409s are the server | `AP/boundary.spec.ts`; `boundary-save.stories.tsx`; present API tests | automated |
| AC-09 | Unsaved work kept and dropped | storybook (W1 to W5); unit (U6) | Routes, sign-in and dialogs; ownership is a rule of the store | new `AP/boundary-work.stories.tsx`, new `AP/boundary-work.spec.ts` | automated |
| AC-10 | Leaving and discard | storybook (W6); unit (U6) | The handler, the marker and the dialog are seen in the page | same | automated |
| AC-NFR-01 | Keyboard, 360 px, no map, targets, names, languages | storybook (E6); unit (U9) | The runner checks axe, width and language; line patterns are layer data | `boundary-edit.stories.tsx`, present boundary stories; `MAP/boundary-layers.spec.ts` | automated |
| AC-NFR-02 | Only what moved changes; no map remade; dynamic import | unit (U3, U9, U12); storybook (M2) | Identity and source updates are data; "map not made again" needs a real canvas (SPEC-ISSUE 3) | `boundary-edit.spec.ts`, `MAP` specs, `AP/boundary-map.stories.tsx` | automated |

**Placement rules applied:** geometry, limits, history, ownership, comparison and gestures in unit; the shapes between panel and gateway in contract; what PostGIS or the stored draft decides in API; what an admin sees, presses and hears in Storybook.

## 2. Unit tests

The developer keeps as pure functions, outside React and outside the map: the point model, moves and refusals, history, the body and its limits, the comparison of drafts, the owner rules of the store, the gesture rules (given a map object) and the choice of sources to update.

Fixtures in metres: C; C with a point at (400,200) on West's side only ("side city"); a three-district corner; a district with a hole and one inside it; two parts.

| # | File | Criteria, gaps | Cases | Deliberate break (must turn red) |
|---|---|---|---|---|
| U1 | new `AP/boundary-edit.spec.ts` (model) | AC-01, 02; G-1, G-14 | Equal positions at 7 decimals are one point across 2 to 4 districts, holes, the district inside, several parts, both ends of a ring. A point within 5 cm of a side counts as both, farther (6 cm) does not, an end is not "on a side". Rule holds from opening and beside a moved point. Parts of West in C: all 4, with East 2, own 2; a part without points is not listed; a point shared with two is in both. Order is ring order, closing position not counted. Distance from the previous point (from point 2). Nearest of district and part. Choice survives move and undo, is dropped when gone, another district or part starts at 1 | match points by district pair only; drop the side rule; 50 cm tolerance; count the closing position |
| U2 | same file or new `AP/boundary-moves.spec.ts` | AC-02, 04; G-1, G-9, G-10 | 1, 10, 100 m each way within 1% on the ground at 50° latitude; north then south returns the same 7 decimals; new positions rounded to 7, all others the same values as received; typed comma and point in both languages, limits -90, 90, -180, 180 accepted, beyond, empty, text refused; latitude is not swapped with longitude (stored order is longitude first). Onto a point of any district, equal only after rounding: refused, no step. Same place: not a move. 1,000 m no question, just over asks; refusal wins over the question; a crossing is allowed | equal degrees east-west; compare before rounding; refuse only within the chosen district; `>=` for `>` at 1,000 m |
| U3 | `boundary-edit.spec.ts` (history) | AC-05, AC-NFR-02; D-09, G-13 | Shared point moved twice then a point of East: three undos restore all districts of each step and choose its point; then equal to the opening, no unsaved changes; no limit (200 steps); no redo; a save empties it; a neighbour that only got an editing point counts as unchanged. Model of 10 districts, 6,800 positions, one of 940: a move or undo gives new objects only for the districts with the point, the others are the same objects in current and earlier states | deep copy of all districts per step; restore only the chosen district |
| U4 | new `AP/boundary-save.spec.ts` | AC-06, AC-07; G-3, G-11 | Body: `version` and `base` of the work, every district that differs from published at 7 decimals, **untouched draft districts included**, a neighbour with only an editing point excluded, a district moved back excluded; the inserted point is sent when its district changes. Nothing differs with a draft: discard intent, `districts: []`. 10,000 positions with closing ones sent, 10,001 not; 262,144 UTF-8 bytes of the whole body sent, 262,145 not | send only touched districts; count without closing positions; `body.length` of one district instead of the body's bytes |
| U5 | `AP/boundary.spec.ts` (extend) | AC-07, AC-08; G-2, G-6 | Refusal lines per `districtId` with and without `place`; `SELF_INTERSECTION`, `INVALID`; `districts.points` and 413 give "too many"; 502, 503, no answer give "failed"; 401 is none of these. Comparison: equal with a turned ring, another start, points on straight sides, districts the server dropped; one position 1e-7 apart is not equal; `savedByMe` alone proves nothing. Order: equal; else other `base`, `OUT_OF_DATE`, 409 `base` or `draft`: "map changed", never replace; else version: theirs, mine elsewhere, discarded. Equal with later changes after a press of Save: send on the new version; after a mere reading: take the version and send nothing | treat `savedByMe` as saved; compare arrays literally; offer replace when `base` differs |
| U6 | new `AP/boundary-work.spec.ts` | AC-09, 10; G-2, G-4, G-5, G-7 | Keyed by person and city: same person back gets outlines, history, chosen point, version, base, last sent; another person drops all; another city is clean; a reading never replaces version or base (save the U5 equal case); sign-out drops, a failed one keeps; other tab's sign-out drops; warns before unload only while some city has unsaved changes; nothing written to `localStorage`, `sessionStorage` or `console` (spies) | key by city only; adopt the read version on every reading; persist to `sessionStorage` |
| U7 | `AP/api.spec.ts` (extend) | AC-06, AC-07; G-4 | `saveBoundaryDraft` is one `PUT` with exactly `version`, `base`, `districts`; 503 and a dropped connection are not repeated; 401 is recorded as an ended session | add a retry |
| U8 | new `MAP/boundary-gestures.spec.ts` (fake map) | AC-03; G-8 | Drag starts only on the chosen point within a 24 px target, mouse and touch; elsewhere the map is not prevented from panning; a second finger does not move; one drag of many pointer steps reports once, at release; click on a point of the chosen district chooses; click elsewhere does nothing; armed click reports once and disarms. Escape, `pointercancel`, release outside, opening dialog: nothing reported, mode over, panning restored | report on every pointer move; let any point be dragged; stay armed after the click |
| U9 | `MAP/boundary-layers.spec.ts` (extend) and new `MAP/boundary-updates.spec.ts` | AC-01, NFR-01, NFR-02; G-13; backlog 6, 9 | Point source holds only the chosen district's points, from zoom 14, the chosen one marked; no element per point. Overlap and gap edge lines differ in dash or width, not only colour. A move updates working borders and points only, never published, problems or names; a drag updates only the sides at the point; showing a place sets only the highlight; new tile addresses change only background sources | same edge line for both; `setData` for every source; dragged update sends the whole district set |
| U10 | `packages/i18n/src/index.spec.ts` (unchanged) | AC-NFR-01 | `uk` and `en` parity covers `admin.boundary.edit.*` | omit one `uk` key |
| U11 | `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | AC-01 | Article equals the 12c-2a text with the 9.2 block inserted after the paragraph "A draft holds changed borders", both languages; names in bold are interface texts; **new:** every row of the spec 4.12 table equals `uk` and `en` of `admin.boundary.edit.*`; no publication is promised (follows from the exact text) | change one 4.12 text in i18n only; drop "Sign out asks first" |
| U12 | `AP/map-imports.spec.ts` (unchanged) | AC-NFR-02 | Covers the new files: no static import of `@msrp/map`, same dependency list | import a helper from `@msrp/map` in `boundary-edit` |

## 3. Contract tests

No `api.yaml` change. Panel to gateway only; `geo-service` answers are already pinned by the gateway's consumer test (draft saved, 400 with `place`, 409 version).

| # | File | Interactions | Deliberate break |
|---|---|---|---|
| C1 | `apps/admin-panel/test/contract/consumer.spec.ts` (extend the boundary table); states in `services/api-gateway/test/contract/provider.spec.ts` (`BOUNDARY_STATES`) | `PUT` with outlines and its 200 with draft and problems; 400 with `SELF_INTERSECTION` and `place`, plus `INVALID` without; 400 `districts.points` `TOO_LONG`; 409 `VERSION_CONFLICT`; 409 on `base`; 413 without field errors (criteria AC-06, 07, 08) | the panel omits `base` or sends `outlines`; the stub renames `districtId` in the 400 |

## 4. API tests

Server code does not change; these pin what the panel relies on. Bodies are built in the test, so they prove the server and the shape, **not** that the panel produces it (U1, U4 do). New cases go into `boundary-problems.spec.ts`, which has the helpers; `boundary-drafts.spec.ts` is already 487 lines.

| # | File | What it holds | Deliberate break |
|---|---|---|---|
| A1 | `API/boundary-problems.spec.ts`, new | (a) C: corner (400,400) moved to (390,400) in both: saved, `total` 0. Control first: West only gives one gap of about 2,000 m². (b) side city (first assert that the read West has the point): point moved to (390,200), East gets it: `total` 0; control as before. Then a second save of both keeps East in the draft | `geo-service` checks the published instead of the drafted outlines (control turns red); store only the first district sent (East survives turns red) |
| A2 | `API/boundary-drafts.spec.ts`, present AC-08 and AC-09 tests | Stale version and changed map are 409. Only a `// stage3-boundary-move AC-08 (the refusals only)` comment is added | accept an older version |

## 5. Storybook

Page stories answer the path themselves with the stand-in map. `boundary-story-kit.tsx` gets: C as a fixture in metres (the present squares are one degree wide and stay for the old stories), a side city, `saveBoundaryDraft` in `fakeBoundaries` (keeps the draft, counts versions, can hold an answer, fail or lose it), and stand-in controls for chosen point, new place, cancelled gesture and middle of the map. The work store outlives a story: **every boundary story clears it in `beforeEach`**, and `open` fails if it is not empty. Conflict and draft times use the present far city (`Pacific/Auckland`); each such story also asserts that the Kyiv and UTC renderings are absent. A story about time zones with a city near the browser's zone proves nothing.

| # | File; criteria, gaps | Stories and assertions | Deliberate break |
|---|---|---|---|
| E1 | new `boundary-edit.stories.tsx`; AC-01; G-14 | Keyboard only, `NONE` and `CURRENT`: nothing chosen at first; West, "With East", number, previous, next, nearest (stand-in middle); counts 4, 2, 2; 7 decimals with the language's decimal mark; distance, "Shared with: East"; ends unavailable; map is given only West's points and the chosen one; zoom-in sentence; outside sentence | give the map all points; wrap at the ends |
| E2 | same; AC-02 | Step 10 selected at first; "Move west" and typed coordinates with a comma: the request body shows the move in West and East, nothing else changed; announcement "Point moved: ..."; "Unsaved changes: ...", "only while this tab stays open"; dashed lines and "changed in the draft" show the working map; problems and legend "without unsaved changes"; absent `problems` stays "not checked" | send the published East; keep the old legend text |
| E3 | same; AC-03; G-8 | Stand-in: armed text, one place moves once, a second does nothing; "Cancel" and Escape end without a step; a drag report is one step; cut short leaves point and history; session warning opening while armed disarms | stay armed after a place |
| E4 | same; AC-04; G-9, G-10 | Onto a point by button, coordinates and map: alert text, no step ("Undo" unavailable); far: dialog with metres, Cancel keeps, Escape keeps, "Move" is one step; field errors per field; a crossing move is accepted | announce a refusal as a move; skip the dialog for typed values |
| E5 | same; AC-05 | Three moves, three presses: district and point chosen again, "Undone", then no "Unsaved changes", Undo and Save unavailable, problem marks gone; no redo button | keep the marks after the last undo |
| E6 | same; AC-NFR-01 | At 360 px, 60-character names, unsaved changes, with the map and after it reports "cannot be created": the whole path by keyboard (choose, both ways of moving, undo, save, each dialog); without map only drag, "Put it on the map" and "Nearest" are absent; buttons and fields measured at least 24 by 24; no horizontal scroll; one live region carries each result; "Show on the map" names are unique, **with two problems of equal kind, districts and area, and with refusal lines**; legend has a name | same `fullName` for a refusal line and its district; remove the controls with the map |
| V1 | new `boundary-save.stories.tsx`; AC-06; G-3, G-4, G-12 | C with PL2's draft of East, West moved: a held answer leaves moving, undo, save and discard unavailable and a second press sends nothing; one `PUT` with the opening's version and base and both districts; "The draft was saved.", problems of the answer, "Checked: the map with the saved draft.", history empty. Answer without `problems`: "were not checked". 401: sign-in (W2) | send only West; allow a double press |
| V2 | same; AC-06; G-3 | Draft moved back by coordinates: dialog; Cancel and Escape send nothing and keep the work; confirm sends `[]`, reads again, "The boundaries are the same ... There is no draft." | send `[]` without the dialog |
| V3 | same; AC-07; G-11 | 400 with two errors: two lines, "Show on the map" only with `place`, highlighted there; lines go with the next move, and with undo; 413; `TOO_LONG`; over-limit body sends nothing; 503, 502, no network: work and history stay, one call, "Save draft" sends again; other 4xx: panel's problem text | clear history on failure; retry by itself |
| V4 | same; AC-08(a)(c); G-2, G-6, O-3 | Theirs, mine elsewhere, discarded: texts with far-city time; moving and save unavailable until chosen. Open: confirm names the loss; dropped only after the read answers (a failed read keeps). Replace: confirm, new version sent; a newer save asks again. `base` differs, `OUT_OF_DATE`, 409 `base`, 409 `draft`: "published districts have changed", only "Drop my changes" with confirmation, no save or replace; Cancel keeps. Also: "Check again" and reopening that bring a new version do not change what is sent | take the new version on reading; offer replace on a changed map |
| V5 | same; AC-08(b) | Stored but answer lost: next Save gets 409, reads equal districts, "The draft was saved.", no dialog. With a later move: one more `PUT` on the new version, only after that press | show the conflict for an equal draft |
| W1 | new `boundary-work.stories.tsx` (mounted through `panelRoutes`); AC-09(a) | Cities, a settings page, help, another city's boundaries (clean), back: outlines, undo steps and chosen point are there; save carries the old version and base | keep the store inside the page |
| W2 | same; AC-09(b), (d); G-4, G-5 | A save answered 401 (backlog 2: also a discard answered 401): sign-in shows "kept" text, as does the session warning; same person through 2FA gets work and history, nothing was sent by itself; another person: city clean, no marker, no warning | drop the work with `removeQueries`; keep it for the other person |
| W3 | same and `boundary-states.stories.tsx`; AC-09(c) | Reading with unsaved work fails: problem text, "Your changes are kept.", "Try again" (shows it is reading: backlog 1); success returns the work with the old version | replace the work with the new answer |
| W4 | same; AC-09(e); O-1 | Sign out: dialog names the city; Cancel and Escape keep and stay signed in; failed sign-out keeps; "Sign out" drops; without unsaved work no dialog | drop before the server answers |
| W5 | same; AC-09(f) | A `signed-out` message on the session channel: work dropped, no dialog | ignore the message |
| W6 | same; AC-10 (the handler, marker and dialog only) | A cancelable `beforeunload` event is prevented on the page, on another page and on sign-in; not prevented without changes, after undo back, after save, after drop. City list marks C only, no question on leaving. Discard: dialog adds "Your unsaved changes will be lost too."; Cancel, 503 and 409 keep; success drops; also with an `OUT_OF_DATE` draft | register the handler in the page component; drop before the answer |
| M1 | `boundary-map.stories.tsx`, extends `Drawn` (real canvas); AC-01 | Points of one district and the chosen one are drawn at a zoom of 14 or more and not below; the canvas keeps its keyboard order (arrow keys pan) | `minzoom` 18 on the points |
| M2 | same; AC-NFR-02; backlog 6 | Pan, then give other tile addresses: the canvas is the same element and a drawn border stays where it was | build the style from the addresses again |
| B | `boundary-page.stories.tsx`; backlog 3, 10 | "Check again" by keyboard; a check with no change says something (needs a text, SPEC-ISSUE 4) | silent second check |

## 6. Focus after a control goes or stops being possible

Every row is asserted with `toHaveFocus` on the named element; "not the body" is not enough. `Button unavailable` keeps the focus, so those rows assert the button itself.

| What happens | Focus | Story |
|---|---|---|
| "Previous point" reaches 1, "Next point" the last | that button | E1 |
| Last "Undo" | "Undo" | E5 |
| "Put it on the map": click places it, "Cancel", Escape | "Put it on the map" | E3 |
| "Cancel" button of that mode disappears | "Put it on the map" | E3 |
| Map fails while a map-only control has the focus | heading | E6 |
| Save succeeds (button unavailable) | heading | V1, V5 |
| Save refused or failed | "Save draft" | V3 |
| Refusal lines disappear | the control that removed them | V3 |
| Far dialog: Cancel, Move | the control that opened it | E4 |
| Remove-draft dialog: Cancel; confirmed | "Save draft"; heading | V2 |
| Open or Replace: Cancel; confirmed (choices vanish) | that choice; heading | V4 |
| "Drop my changes": Cancel; confirmed | that button; heading | V4 |
| Newer save asks again | "Replace it with mine" or heading, one named | V4 |
| "Try again" disappears after success | heading | W3 |
| Sign-out dialog: Cancel | "Sign out" | W4 |
| Discard dialog: Cancel; success | "Discard draft"; heading | W6 |

## 7. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | U1, U2; E2; A1 | G-9 | U2; E4 |
| G-2 | U5, U6; C1; A2; V4 | G-10 | U2; E4 |
| G-3 | U4; V1, V2; A1 | G-11 | U4, U5; C1; V3 |
| G-4 | U6, U7; V1, V3, W1, W2, W3 | G-12 | E2, E5; W6 |
| G-5 | U6; W2, W4, W5 | G-13 | U3, U9; M2 |
| G-6 | U5; V4, V5 | G-14 | U1; E1 |
| G-7 | U6; W6 | G-15 | U11; B, W3; backlog read |
| G-8 | U8; E3 | | |

## 8. What the slice changes in present tests, stories and lists

The 12c-2a rules "no control moves a point or saves" and "a click on the map changes nothing" are replaced by approved behaviour. Each changed assertion keeps an exact expectation; none is deleted without an equal or stronger one.

| File | Change |
|---|---|
| `AP/boundary-page.stories.tsx` `expectButtons` (`NoDraft`, `OwnDraft`, `DraftOfAnother`) | "nothing edits, saves or resets" becomes the exact ordered list of buttons of each state, which still has no add, remove, redo, reset or publish. Comment rewritten |
| `AP/boundary-discard.stories.tsx` `ByKeyboard` | The one-Tab-at-a-time list gains the edit controls; the count 5 changes with it |
| `AP/boundary-discard.stories.tsx` dialog stories | Unchanged without unsaved work: also assert that "lost too" is absent |
| `AP/boundary-states.stories.tsx` `OutOfDate`, `Loading`/`expectNothingShown`, `NoCanvas`, `NoMapCode` | `OutOfDate` and nothing-shown assert no editing controls; without canvas editing stays and only the three map ways are absent |
| `AP/boundary-states.stories.tsx` `LaterFailure` | Unchanged (no unsaved work); W3 is the case with work |
| `AP/boundary-map.stories.tsx` | `RealMap` passes no editing input in `Drawn`'s present assertions; M1, M2 add it |
| `AP/boundary-story-kit.tsx`, `story-kit.tsx` | Fake save, new fixtures, store reset; `inPanel` provides the store |
| `MAP/boundary-map.tsx` comment, `MAP/boundary-layers.spec.ts` | "To look at only" goes; dash and source assertions extended for points and edge lines |
| `AP/boundary.module.css`, `map-imports.spec.ts` legend test | If legend signs change for the edge lines, the CSS assertions follow |
| `scripts/help.spec.mjs` "article about district boundaries is the approved text" | Compares with 12c-2a 9.3 plus the 9.2 block, not 9.3 alone |
| `packages/ui/src/help/articles.spec.ts` 12c-2a bold-names test | Adds previous, next, nearest, put on the map, undo, save, open, replace, "Sign out" |
| `docs/help/{en,uk}/district-boundaries.md`, `packages/i18n` | Spec 9.2, 4.12 |
| `AP/cities.stories.tsx` | Unchanged without work; the marker is in W6 |
| `session-warning`, sign-in, header stories | Unchanged without work; the added text and dialog are in W2, W4 |

**Fixed lists unchanged, checked:** no route, endpoint or article is added: permission matrix, `gateway-bypass` counts, speed reads, `CHANGE_CATALOG`, `see`/`related` of help and the article lists stay. Look pictures are not run or updated; pages and articles that change will differ at a later `test:look`.

Any other red test is a finding.

## 9. Test data, commands and regression scope

Local disposable stack for API tests; cities of their own from `boundaryCity`, closed by `closeBoundaryCities`. No new setting, credential, stub or flag. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run.

**During the build, affected only:**

```bash
pnpm --filter admin-panel test:unit && pnpm --filter @msrp/map test:unit
pnpm --filter @msrp/ui test:unit && pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm turbo run typecheck
pnpm test:contract
pnpm --filter @msrp/ui test:storybook boundary cities help session sign-in header
pnpm --filter api-tests test:api boundary-drafts boundary-problems
```

**Regression:** all five present boundary story files; panel stories that mount `panelRoutes` or sign out; help stories of the three applications (shared articles); `boundary-*.spec.ts` of the panel and map; `api.spec.ts`, `session.spec.ts`; panel and gateway contract tests.

**Broader gate, once before acceptance:** `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole: root route, shared i18n and help). A run with skipped tests is not a pass. Name as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 10. What stays unproven

- Dragging, tapping, pinching and panning on the real map: U8 uses a fake map, E3 the stand-in. That MapLibre obeys the gesture rules is not observed, nor that points can be picked where many are close.
- The browser's own warning on reload or close: only that the event is prevented.
- Drawing speed on Kyiv: identity and source updates are proven, no time or memory is measured.
- The look: points, chosen point, dashed working lines, edge lines; M1 and M2 read coarse pixels.
- A real screen reader (one live region is not "announced once"), Safari, real phones.
- True races of two admins, a really lost answer, a real slow upload, a real ended session.
- That the panel's body of a shared move is accepted by a real server: U1/U4 and A1 meet only through equal coordinates and the contract.

## SPEC-ISSUE

1. **AC-08, last sentence, contradicts AC-08(b) and spec 4.9.1.** "A reading never gives the unsaved work a new version or base", yet a reading that finds the draft as sent gives it the new version. The plan reads: never, except when the read draft equals what was last sent (U5, V4, V5).
2. **AC-01, spec 4.2: distance at point 1.** "Distance from the previous point of the list" has no value at point 1 (and at the first point of a hole it would cross rings). The plan asserts it only within one ring from point 2; the owner or developer fixes what is shown otherwise.
3. **AC-NFR-02 "Observed by: unit"** cannot prove "the map is not made again and the view stays": `packages/map` unit tests have no DOM or canvas. M2 in Storybook proves it; no criterion needs a change of behaviour.
4. **Backlog 10 (spec 5.4 takes it in) has no texts in 4.12:** what a silent "Check again" says and the name of the legend. Story B and the legend name in E6 need approved texts in `uk` and `en`, or the item moves.

Read as follows, no change asked: AC-08(c) "offers only Drop my changes" is about the unsaved changes; "Discard draft" stays (spec 4.9.2, O-7). AC-02 "no new overlap or gap" is about neighbours; a corner moved inwards from the city's edge leaves a reported gap by design, so A1 moves along the edge.

## 11. Counts

- Primary layer per criterion (12): unit 6 (AC-02, 03, 04, 05, 08, NFR-02), storybook 6 (AC-01, 06, 07, 09, 10, NFR-01); contract, api, integration, e2e, acceptance-only 0.
- Test entries: unit 12 (U1 to U12, two of them unchanged files), contract 1 (6 interactions), API 2 (1 new test, 1 present), Storybook 20 (E1 to E6, V1 to V5, W1 to W6, M1, M2, B).
- Acceptance check: `ui` 0 (no browser tester), `automated` 12.
- **E2E budget: 0.** Nothing for the Playwright agents.
