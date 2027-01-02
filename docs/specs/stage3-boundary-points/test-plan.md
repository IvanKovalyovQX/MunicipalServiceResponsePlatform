# Test plan: stage3-boundary-points (slice 12c-2c)

Base: `main` with 12c-2b. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (standard). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run**, no browser tester, no CI. E2E budget 0. Nothing was run for this plan. Development runs at the same time, so names of new functions and files may differ.

Short paths: `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. C, T, PL, "the page" and "the path" are as in the criteria; places are in metres (`AP/boundary-example.ts`).

**Titles.** New titles start with `stage3-boundary-points AC-NN` and the requirement IDs, and say in brackets which part they prove: `(the model only)`, `(the stand-in map)`, `(the server only)`.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different thing.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Add a point to every ring with the side; no room | unit (P1); storybook (S1) | Ring rules; button, choice and announcement | new `AP/boundary-points.spec.ts`; new `AP/boundary-points.stories.tsx` | automated |
| AC-02 | Added point moved and saved for both; kept for one only | api (A1, A2); unit (P2) | Only PostGIS drops an outline and finds gaps; sharing again is a panel rule | `API/boundary-problems.spec.ts`; `boundary-points.spec.ts` | automated |
| AC-03 | A change that changes no border | unit (P3); storybook (S1, W1) | The rule is data; sentence, buttons, mark and warning are page | `boundary-points.spec.ts`; `boundary-points.stories.tsx`, `AP/boundary-work.stories.tsx` | automated |
| AC-04 | Remove a point | unit (P4); storybook (S2); api (A3) | Ring rules; focus and announcement; stored result | `boundary-points.spec.ts` and stories; `boundary-problems.spec.ts` | automated |
| AC-05 | Refused removals | unit (P5); storybook (S2) | Counting neighbours is a rule; the alert is page | same | automated |
| AC-06 | Join after a dialog | unit (P6); storybook (S3); api (A4) | Target and sharing are rules; dialog; the gap is the server's | same | automated |
| AC-07 | Join targets and limit | unit (P7); storybook (S3) | Selection and rounding are rules | `boundary-points.spec.ts` and stories | automated |
| AC-08 | Undo; a point put on a vacated place | unit (P8); storybook (S1 to S3) | History is data; focus and "Undone" are page | same | automated |
| AC-09 | Save outcomes with added and removed points | unit (P9); storybook (S4) | Comparison and limits are rules; messages are page | `boundary-points.spec.ts` and stories, `AP/boundary-save.stories.tsx` | automated |
| AC-10 | Locked states and stale things | storybook (S4, W2, M); unit (P9) | Only the page has a running save, a conflict and an armed map | `boundary-work.stories.tsx`, `boundary-save.stories.tsx`, new stories | automated |
| AC-NFR-01 | Keyboard, 360 px, languages, help | storybook (S5); unit (H1 to H3) | The runner checks axe, width and targets; texts are files | new stories; `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | automated |
| AC-NFR-02 | Only affected districts are new objects | unit (P10) | Identity is data | `boundary-points.spec.ts`; `AP/map-imports.spec.ts` unchanged | automated |

**Placement rules applied:** rings, refusals, targets, history, the unsaved rule and limits in unit; what PostGIS drops, stores or lists in API; what an admin presses, sees and hears in Storybook. Contract gets nothing new.

## 2. Unit tests

New `AP/boundary-points.spec.ts` (`boundary-work.spec.ts` has 350 lines). Every "nothing happens" and "only these" case first shows that its arrangement is what the title says.

| # | Cases | Arrangement that must be shown | Deliberate break (must turn red) |
|---|---|---|---|
| P1 add | AC-01(a) to (e): shared side; south-west corner; district in a hole; partial side; too short. Last point of a ring goes to the first; two rings of the chosen district: the first counts; two parts. Middle at 7 decimals, chosen, number n+1, part widened, one step; no ring repeats a position | (c) the hole and the inner ring hold both ends before; (d) the other point is an editing point in `added` before; direction of the side differs between the two districts; (e) the middle, rounded, equals an end | insert into the chosen district only; match the side in one direction only; skip the closing side |
| P2 | A new point on a straight shared side that only West keeps: after `settle` with West drafted and East published it is shared, and a move changes both | East's drafted outline is absent in the reading | share only on first opening |
| P3 unsaved | Added and not moved, on a straight and on a slanted side: no unsaved district, `draftOf` empty, steps 1, nothing in `BoundaryWorks.unsaved()`. Straight point removed, and moved along its side: same, on a published-equal district, with state `NONE` and beside a draft. On a district that differs from published, a straight removal **is** unsaved. Then another point of West moved: West sent with the new point, East not. Unmoved work is kept on the same reading and rebuilt on a new version | Slanted: assert the middle is off the line (`isSameArea` of with and without is false). Beside a draft: the draft does not hold the district under test | compare positions only; ignore slanted new points' set; send the new point's neighbour |
| P4 remove | AC-04: shared and unshared point; first point of a ring (ring closes on the new first); every other position identical; previous point on the ring chosen, part widened; one step | The removed point is at both ends of one ring in one case | remove from the chosen district only; leave the old closing position |
| P5 refusals | AC-05: three districts (T), end of shared side at the city edge, two districts touching in one point, ring touching itself, triangle, triangular hole, triangular neighbour of a four-point ring. Result names the reason; same work object; the point still moves | City edge: exactly two owners and three neighbours. Triangle neighbour: the chosen ring has four points | count owners instead of neighbours; check the chosen district only; count the closing position |
| P6 join | AC-06: target, metres rounded up, names, confirm puts the exact position in all rings, further East point on the new side shared, one step; undo removes both. Confirm again when locked work is not asked (page); target gone: nothing | Distance is not a whole number (29.5 m gives 30); the further point is not shared before | `Math.round`; do not run `joinSides` again |
| P7 targets | AC-07(a) to (c): 100 m offered, just over not (last and next writable place, as in the present 1,000 m case); own districts' points never, although nearer; tie: district first in the list; every owner of the target named; no repeated position | (b) the own point is nearer than the offered one; tie: both distances equal by assertion | take the nearest of all; exclude only the chosen district; `<` for `<=` |
| P8 undo | AC-08: add, move, remove, join, then four undos, each with its choice; equal to the opening, no steps. A point moved, and one joined, onto the place of a removed point and of a neighbour's editing point is sent for every district of it (backlog 5) | The target place was in `added` (or held a removed point) in the earlier state; the result differs from published | keep the new and editing point sets once per work |
| P9 save | AC-09: `withSent` then `settle` with the stored draft after a removal and after an add: stored, no conflict. A new point adds one position per ring: 10,000 sent, 10,001 not, and the bytes limit | The work is sendable before the add and move | compare with straight points counted |
| P10 | AC-NFR-02: the 6,810-position model of `boundary-work.spec.ts` with one district of 940: add, remove, join, each undone | Number of positions and of districts with the side asserted | clone all districts |

Present boundary specs (`boundary-shape.spec.ts`, `boundary-work.spec.ts`) keep their expected values. Only the access to the editing-point set (`opened.added`, AC-02(b)/08(b) cases) may follow its new place in the type.

### Text and help checks

| # | File | Change | Deliberate break |
|---|---|---|---|
| H1 | `scripts/help.spec.mjs`, "the page says what was approved" | Expected `admin.boundary.edit` = 12c-2b 4.12 overlaid with the 15 rows of 12c-2c 4.9; assert 15 rows and the resulting count (68 + 14) | old `title` in one language |
| H2 | same, "article about district boundaries" | Composed text with spec 8.2 applied: new heading and the replacement of the "cannot yet be added" paragraph, both languages | keep the old sentence |
| H3 | `packages/ui/src/help/articles.spec.ts`, 12c-2a bold names | Adds `add`, `remove`, `join` | bold text differs from the button |

`packages/i18n` parity and `complaint-texts.spec.ts` (it leaves `edit` out) stay unchanged.

## 3. Contract tests

No change. The present consumer and provider cases of the save already carry outlines as lists of any length. They are rerun.

## 4. API tests

New cases in `API/boundary-problems.spec.ts` (364 lines), one city each. Bodies are built in the test: they prove the server, **not** that the panel produces them (P1 to P9 do).

| # | Criterion | Case and control | Deliberate break |
|---|---|---|---|
| A1 | AC-02 | C: point added at (400,200) and moved to (420,200). Control first: West only gives an overlap of about 4,000 m². Both: saved for both, `total` 0 | server stores the first district only |
| A2 | AC-02 second case | West really changed elsewhere and with (400,200); East with (400,200) only: the draft holds West only, and the read East has no such point | server keeps an outline equal by area (the control turns red) |
| A3 | AC-04 | **Published** city with the shared point already off the line (390,200) in both. Control: removed from West only lists a gap or overlap. From both: stored, no new problem | as A1 |
| A4 | AC-06 | Published squares. Control first: a draft that opens a 30 m wedge **lists a gap**. Then the joined draft, with East's point on the new side in both: that gap is gone, `total` 0 | check the published instead of the drafted outlines |

The controls matter: a wedge that is open to the city edge and outside the published map is never listed, so A4 without its control proves nothing. A3 from a moved and saved point back to the published line would store no draft at all.

## 5. Storybook

New `AP/boundary-points.stories.tsx` (`boundary-edit.stories.tsx` has 487 lines), with the present kit and stand-in map. Buttons are pressed by keyboard. Every story starts with empty kept work.

| # | Criteria | Story and assertions | Arrangement shown | Deliberate break |
|---|---|---|---|---|
| S1 Add | AC-01, 03(a)(b), 08 | Add: chosen number n+1, "Shared with", "added" said once, focus on the button; `noChange` sentence, Save off, Undo on, no "Unsaved changes", nothing sent; undo; straight removal gives the same sentence; too short: alert again at a second try, no step; move the added point: unsaved, sentence gone | Map is given the new point before the move | offer Save for an unmoved point |
| S2 Remove | AC-04, 05, 10(d) | Removal without dialog, previous point chosen, focus, "removed", undo; both refusals (T and triangle): alert, focus stays, no step, said again; the alert goes with another choice; the point still moves | Undo is off before each refusal | remove the message only on the next action |
| S3 Join | AC-06, 07, 08 | Dialog title and text with metres and names; Cancel and Escape change nothing and return focus; Join: "joined", `sentTo` holds the target position in both; no-target alert and no dialog; typed coordinates of the target stay refused | Map positions equal before Cancel; target owners as named | join without the dialog |
| S4 Save | AC-03(c), 09, 10(b) | Add unmoved plus a move of another point of West: sent West with the new point, East absent; removal then 400 `SELF_INTERSECTION`: district named, steps stay; lost answer after a removal: next Save says saved, no dialog; during a conflict add, remove, join send and change nothing | `sentTo` length and content at each point | clear steps on refusal |
| S5 Phone | AC-NFR-01 | Twice, with and without a map: 360 px, 60-character names, keyboard only: add, move both ways, remove, join and dialog, undo, discard, save; targets 24 px, no horizontal scroll, axe, group "Change points", focus never on the body; both languages as the runner sets them | `noCanvas` shown before the path without map | hide the three buttons without a map |
| W1 | AC-03(a)(b) | In `boundary-work.stories.tsx` (`panelRoutes`): after an unmoved add, no city mark, `beforeunload` not prevented, no sign-out dialog; after a move, all three | The second half proves that the first could have failed | take `steps.length` for unsaved |
| W2 | AC-10(a) | Same file: hold the save, leave, come back: add, remove, join, move, undo, save are off; release: one `PUT` in all | Assert the answer is still held while pressing | saving kept in component state |

Changes of present stories:

| Story | Change |
|---|---|
| `boundary-save.stories.tsx` `MapChanged` | AC-10(e): "Undo" and "Save draft" are **absent**, not unavailable; `isLocked` is split for this case. `MapChangedOutOfDate`, `MapChangedFoundByCheck` also assert no "Undo" |
| `MapChangedFoundByCheck` | AC-10(c): arm "Put it on the map" before "Check again"; no editing controls; after discarding the draft they return and `armed` is false |
| `TooLargeToSend` | AC-09(c): a second case just under the limit, where an added and moved point takes it over; before the add it is sendable |

**Must change only because of spec 4.9, 4.6 and 5.4:** H1, H2, H3 and the three rows above. The title "Change points" needs no story edit: they read the key.

**Must not change:** `boundary-page.stories.tsx` button lists and `boundary-discard.stories.tsx` `ByKeyboard` (no point is chosen, so no new button; a change there is a finding); `boundary-states`, `boundary-map`, `boundary-ways` stories; the move, refusal, far and **12c-2b AC-05 `Undo`** tests (story and model). That rule, "after every step is undone, Undo and Save are unavailable", still holds; 4.6 only adds states where Undo is available and Save is not (S1, P3). Their moves are all off the line. `OnAPhone` gains Tab stops within its limit of 40. Any other red test is a finding.

## 6. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | P3; S1, S4, W1; A2 | G-6 | P1; S1 |
| G-2 | P4, P5; A3 | G-7 | S2, S3; `MapChangedFoundByCheck` |
| G-3 | P1, P2; A1 | G-8 | P8, P9; S4 |
| G-4 | P6, P7; S3; A4 | G-9 | P9; `TooLargeToSend` |
| G-5 | P5; S2 | G-10 | H1 to H3; W2 (backlog 1), P8 (5), S5 (2) |

## 7. Data, commands and gate

Local disposable stack for API tests; cities from `boundaryCity`, closed by `closeBoundaryCities`. No new setting, credential, stub or flag. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run.

**During the build, affected only:**

```bash
pnpm --filter admin-panel test:unit && pnpm --filter @msrp/ui test:unit
pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm --filter @msrp/ui test:storybook boundary
pnpm --filter api-tests test:api boundary-drafts boundary-problems
```

**Gate, once before acceptance:** `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole: shared i18n and help). A run with skipped tests is not a pass. Named as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 8. What stays unproven

- The real map: the new point and side, picking close points, redraw. "The map is not made again" for AC-NFR-02 rests on the unchanged `packages/map` and its present specs and `Points` story; a unit test cannot show it.
- Speed and memory on Kyiv (nearest-point search, undo states); thousands of points on one meridian.
- That a real server accepts the panel's own body of an add, removal or join: P and A meet only through equal coordinates and the contract.
- A real screen reader ("announced once" is one live region), Safari, real phones.
- Two admins at once, a really lost answer.
- The millimetres by which a sent new point on a slanted side differs from a neighbour that is not sent.

## SPEC-ISSUE

None blocks the build. The criteria are not edited.

1. **AC-04 against AC-03(b).** AC-04 says "removes ... and saves", but a point in the middle of a straight side of C gives nothing to save. Tests use points off the line (bent published outlines).
2. **AC-10(c).** "Discards the draft ... there are no editing controls": after the discard the state is `NONE` and editing is offered again. Read as: none while out of date; after the discard no waiting comes back.
3. **AC-05.** No message is fixed when both reasons apply (borders meet on a triangle). The tests do not mix them; the order is the developer's.
4. **AC-06.** Metres are rounded up, so "30 m" needs a distance just under 30; exactly 30 at 7 decimals may read 31. Same for the 100 m limit: tests use the last and next writable place.
5. **AC-NFR-02 "Observed by: unit"** cannot prove "the map is not made again" (see section 8).

## 9. Counts

- Primary layer per criterion (12): unit 9 (AC-01, 03 to 09, NFR-02), storybook 2 (AC-10, NFR-01), api 1 (AC-02); contract, integration, e2e, acceptance-only 0.
- Test entries: unit 10 new (P1 to P10) and 3 changed checks (H1 to H3); contract 0; API 4; Storybook 7 new (S1 to S5, W1, W2) and 3 changed.
- Acceptance check: `ui` 0, `automated` 12.
- **E2E budget: 0.**
