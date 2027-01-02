# Risk: stage3-boundary-points, slice 12c-2c (2027-01-02)

Basis: `reviews/reconcile.stage3-boundary-editor.md` (E-1 to E-15), `reviews/ba-technical.stage3-boundary-editor.md`, `docs/specs/stage3-boundary-move/`, `reviews/code-review.stage3-boundary-move.md` and `.r2.md`, the move slice's backlog and specialist reports, the panel code and the draft check of `geo-service`. The spec of this slice was not read. One read-only probe of `boundary-work.ts` was run (G-1); no test, stack or browser. `GEO` is `services/geo-service/src`, `AP` is `apps/admin-panel/src`.

**Tier: standard.** No rule of authentication, permissions, personal data or money changes, there is no migration, and no server or contract change is planned. A server change to keep a point on a straight side (G-1) would change what a save stores: plan it as a separate decision.

**Not covered by E-1 to E-15, for the spec and the human:** (a) a point added or removed on a straight side cannot be saved by itself without a server change (recommended: say so and do not offer to save it); (b) join: the chosen point moves, the other stays; candidates and distance are limited as in G-4; the confirmation says that after a save the two cannot be separated (E-4); (c) removing a point of the outer edge can enlarge the city, which no check reports (recommended: ask when the border moves far).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `data-integrity` | Rings of several districts change their number of points; `PUT` replaces the shared draft (`GEO/application/boundary-draft.ts`); shared points (E-4) |
| `perf` | Kyiv 6,767 points, up to 940 a district: nearest-point search, side lookup and redraw at each step |
| `ui` | New controls, refusals, one confirmation, undo messages, 360 px (E-5, E-10) |

Not marked: `auth` (session, owner of the kept work and routes unchanged), `external-input` (no new typed value or upload; the positions are computed or already there), `money`, `pii`, `public-contract`.

## 2. Required specialist passes

All by reading only.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | no | none | Turns to yes if the diff changes `BoundaryWorks`, the session, or the way a save is sent or its answer kept (backlog 1 of the move slice) |
| performance | yes | perf | No search over all points on each render or pointer move; only changed districts are new objects; memory of each undo step |
| accessibility | yes | ui | Add, remove, join and undo by keyboard and without the map; each result and refusal announced once and in words; focus after the dialog and when the chosen point disappears; 360 px; `uk` and `en` |

## 3. NFR criteria needed

1. Add, remove, join (with its dialog) and undo work with the keyboard alone at 360 px in `uk` and `en`, also without the map; each result and refusal is announced once and focus is never lost.
2. One add, removal or join in a city of 6,767 points makes new objects only for the districts concerned, keeps the map, and is exactly one undo step.
3. No add, removal or join produces a ring with a repeated position (other than the closing one) or fewer than 3 different points.

## 4. Gaps the criteria and test plan must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | blocker | **A save drops the change and says it was saved.** A point added exactly in the middle of a straight side, or removed from a straight line, counts as unsaved but is not in `draftOf` (probe: unsaved `W`, draft empty). Without a draft `save` sends an empty list, reads again and the change is gone; with one it asks "Remove the draft?". The server would drop it too (`ST_Equals`). The page must not claim to have saved it. Also a midpoint off the line by rounding is kept, so both cases need a test | unit; Storybook; API | `AP/boundary-work.ts` (`draftOf`, `unsavedIn`); `AP/use-boundary-editor.ts` (`save`); `SAME` in `GEO/infrastructure/postgres-boundary-store.ts` |
| G-2 | blocker | **Removal tears neighbours apart.** "Borders meet" must mean more than two different adjacent points over all rings (`sidesAt`), not three districts: the end of a border between two districts at the city edge has two owners and three sides, and removing it opens a wedge. Also a hole and the district inside it, a ring that meets itself or a hole at the point, and the first point of a ring (close it again) | unit; API (shared removal saved, no new problem) | `AP/boundary-shape.ts` (`sidesAt`, `withMoved`) |
| G-3 | blocker | **An added point reaches one district only.** Insert into every ring with both ends, in either direction, the closing side and points given by `joinSides` included. A neighbour that is sent keeps all its shared points; one that is not changed is not sent | unit; API | E-4; `joinSides`, `withoutAdded` |
| G-4 | blocker | **Join makes a broken ring.** A target already in a ring that has the chosen point gives a repeated position or a pinched ring; the server's `ST_IsValid` is not a guard against a repeated position. Candidates: no point of any district that has the chosen point (or refuse with a reason); compared after rounding. State what "another district" means for a shared point. The nearest may be kilometres away: name district and distance, and set a limit. All owners of both points end up on one position, in one undo step | unit; Storybook; API | `move` refuses `taken`; `GEO/domain/boundary-request.ts` (`readRing`) |
| G-5 | major | **Refusal of "fewer than three".** Count different positions per ring of every owner, holes included, after rounding: one small neighbour refuses the removal for all. A refusal changes nothing, adds no step, is said again at each try | unit; Storybook | same |
| G-6 | major | **Which side is "after".** Rings of holes run the other way, a shared or meeting point has several next points, and the next one may lie outside the chosen part. Name or highlight the other end; define the case of two rings. A midpoint that rounds onto an end or an existing point is refused | unit; Storybook | `pointsOf`, `choosePoint`; `AP/boundary-shape.ts` (`rounded`) |
| G-7 | major | **Stale choice and stale confirmation.** After a removal the choice goes to a stated point; after add to the new one; undo restores point and part. Confirm of a join checks again: locked, conflict, new reading, target gone. Waiting for a click and a running drag end when a point is added, removed or joined | unit; Storybook | `AP/boundary-workspace.tsx`, `use-boundary-editor.ts` (`Question`) |
| G-8 | major | **Undo, save and conflicts with a changed number of points.** Undo of each restores every ring exactly; back at the saved state nothing is unsaved; a lost answer is recognised; a point added again where `joinSides` had put one (`added` is matched by place) is still sent when it matters | unit | `bare`, `isStored`; backlog 5 of the move slice |
| G-9 | minor | **Limits reached by adding.** 10,000 positions and 262,144 bytes are checked only at save; one add on a shared side adds a position to each ring | unit | `isTooLarge` |
| G-10 | minor | **Backlog and help.** Move backlog 1 to 5 and 8 to 12 name 12c-2c: take them in or move them with a reason (11: waiting outlives `!canEdit`). The help article, `uk` and `en`, explains the refusals, that a join stays after a save, and G-1 | read; Storybook | `reviews/backlog.stage3-boundary-move.md` |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Insert, remove, join and undo over shared rings and holes; refusals; body to send; straight-side cases; data for the map |
| contract | Only that the present save carries outlines with more and fewer points; no new interaction needed |
| API | Shared add and removal with a move, and a join, saved; what the server does with a straight point |
| Storybook | Controls, refusals, dialog, focus, announcements, keyboard, 360 px, axe, both languages, with a stand-in map |

**Not provable:** the look of the new point and side on the real map, picking close points by touch, drawing speed on Kyiv, a real screen reader.

## 6. Exploratory charters for the final human review

1. Explore a border where three Kyiv districts meet and its ends at the city edge, by removing points one after another, to discover removals that are allowed but tear a border.
2. Explore two borders drawn a few metres apart, by joining and adding points, to discover slivers, pinched shapes or a district that can no longer be saved.
3. Explore a long editing session (add, move, join, remove, undo all the way) to discover an undo that does not return the exact saved state.
4. Explore save and reload after adding and removing points along straight streets, to discover changes that disappear although the page said they were saved.
5. Explore the same steps by keyboard and screen reader without looking at the map, to discover where the admin cannot tell which side or which point will change.
