# Risk: stage3-boundary-move, slice 12c-2b (2027-01-02)

Basis: `reviews/reconcile.stage3-boundary-editor.md` (E-1 to E-15, E-13 timing), `reviews/ba-technical.stage3-boundary-editor.md`, `docs/specs/stage3-boundary-drafts/spec.md`, `docs/specs/stage3-boundary-page/risk.md`, both backlogs, the code with 12c-2a in the working tree. The spec of this slice was not read. Nothing was run. `GEO` is `services/geo-service/src`, `GW` is `services/api-gateway/src`, `AP` is `apps/admin-panel/src`, `MAP` is `packages/map/src`.

**Tier: standard.** No rule of authentication, permissions, personal data or money changes, there is no migration, and the present `PUT` already carries the save. Keeping work through a new sign-in is browser state only. A change of the session, roles or routes, or an incompatible contract change, makes it critical.

**Not covered by E-1 to E-15, for the spec and the human:** (a) unsaved work on an explicit sign-out (recommended: warn, then drop); (b) on leaving for another panel page, the help article included (recommended: keep it in the tab and say so); (c) unsaved work after the published map changed: it can never be saved (recommended: say so, offer only to drop it); (d) a move of many kilometres by a typing error (recommended: ask first, because an outward move is reported by no check).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `external-input` | Typed coordinates and clicks become stored outlines (E-5) |
| `data-integrity` | `PUT` replaces the whole shared draft (`GEO/application/boundary-draft.ts`); versions; shared points (E-4, E-7) |
| `auth` | Work must come back to the same person only, through a new sign-in (E-6; `useEnterPanel`, `useSignOut` in `AP/session.ts`) |
| `perf` | Kyiv: 6,767 points, 362 to 940 a district; dragging redraws the map (`MAP/boundary-map.tsx`) |
| `ui` | Editing controls, dragging, dialogs, 360 px (E-5, E-9, E-10) |

Not marked: `money`, `pii`, `public-contract` (no new field or route expected).

## 2. Required specialist passes

All by reading only.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | Where the work is kept and when it is dropped: another person, sign-out here or in another tab, another city; nothing written to browser storage or logs; typed values checked for number and range before use; district names never set as HTML |
| performance | yes | perf | Work per pointer move and per step (no full rebuild, no `setData` of every source, no name points or point index recomputed); no map remade; no page element for each point; memory of the undo history; backlog 6 of the page |
| accessibility | yes | ui | Every change possible without dragging (WCAG 2.5.7) and without the map; point chooser for 900 points; step announced; focus after undo, save and dialogs; target size; 360 px; backlog 9 and 10 of the page; both languages |

## 3. NFR criteria needed

1. One move or undo in a district of 940 points and a city of 6,767 updates only what changed: no new map, unchanged districts keep the same objects, and one drag is one undo step.
2. Choose, move by each of the other ways, undo and save work with the keyboard alone at 360 px in `uk` and `en`, each result announced once, and also when the map cannot be created.
3. No end of session, failed save, failed reading or warning dialog loses unsaved work or sends it without a press of the admin.

## 4. Gaps the criteria and test plan must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | blocker | **Neighbours drift apart.** A move changes every ring that has the point: 2 to 4 districts, holes and the districts inside them, and both ends of a closed ring. Positions are rounded to 7 decimals when set; untouched ones are sent back exactly as received; undo restores all districts together. A point lying on a neighbour's side without a point there (certain in the square test cities) needs a stated rule: moving it must not open a gap unseen | unit; API (shared move saved, no new problem) | E-4; `GEO/domain/outline.ts`; BA technical, conflict 9 |
| G-2 | blocker | **Old work saved as new.** The work must keep the `version` and `base` it started from. A later reading ("Check again", discard, a new sign-in, which removes the query) must not give it new ones: the server would then accept it over a colleague's draft, or over a newly published map, with no question. "Replace with mine" takes the new version only after the confirmation, and is never offered when `base` differs | unit; Storybook; API (both 409) | `gcTime: 0` in `AP/boundary-page.tsx`; `refusalOf` in `GEO/domain/boundary-draft.ts`; E-7 |
| G-3 | blocker | **A save removes districts of the draft.** The list sent is every district that differs from the published map, including those already in the draft that this admin did not touch, not only those touched now. A district brought back to published leaves it; an empty list is a discard and must not be sent by "Save" without saying so (undo back to published, then save) | unit; API | Spec 12c-1, 4.3 (D-10) |
| G-4 | blocker | **Unsaved work is lost.** On 401 `Protected` unmounts the page, and `useEnterPanel` removes all admin queries, so the work must live above the routes and outside that cache, keyed by person and city. A failed later reading today replaces the page content with an error: the work must stay. Also 503, 502, 413, 400, 409 and no network keep it; edits made while a save is in flight are kept or blocked; two presses send one request | unit; Storybook (401, then the same person) | `AP/pages.tsx`, `AP/session.ts`, `AP/boundary-page.tsx`; E-6 |
| G-5 | major | **Work reaches the wrong person or city.** Another person signing in, sign-out here or in another tab, and another city start clean; the same person after an expired session gets it back with its undo history | unit; Storybook | `channel.onmessage`, `useSignOut` |
| G-6 | major | **Lost answer and conflicts.** After a lost answer the next save gets `VERSION_CONFLICT`: read again and compare, allowing for districts that the server dropped as equal. Equal means saved; `savedByMe` alone proves nothing (another tab of mine). Otherwise both choices are confirmed and say whose draft and from when; "theirs" drops my work only after it was read; a second conflict asks again. Draft discarded by a colleague, `OUT_OF_DATE`, `base` and `draft` refusals each have their own text, without a retry that can never work | unit; Storybook; API | E-7; order of checks, spec 12c-1, 4.4 |
| G-7 | major | **Leaving warnings.** Close and reload warn only with unsaved work. The warning on leaving inside the panel must not stop the redirect to sign-in on an ended session, nor ask after sign-out has already happened. It needs a data router: the app has one, `AP/story-kit.tsx` does not | Storybook (memory router) | E-6; `AP/main.tsx` |
| G-8 | major | **A point moved by accident.** Only points of the chosen district move; panning, pinching and scrolling at 360 px do not drag; a click moves only while "click the new place" is armed and then disarms. A drag cut off by the session warning, `pointercancel`, Escape or a release outside the map ends in one defined state | unit (gesture rules, stand-in map); Storybook | E-5, E-10; `AP/session-warning.tsx` |
| G-9 | major | **A point put onto another** is refused by every way (drag, button, coordinates, click), compared after rounding, also against points of districts not chosen. A refusal adds no undo step and is announced. A move that crosses a boundary is allowed here and refused by the save | unit; Storybook | E-14 |
| G-10 | major | **Wrong numbers.** Latitude and longitude are labelled (stored order is longitude first), ranges checked, empty and text refused, comma or point in `uk` stated. 1, 10 and 100 m are metres on the ground east-west too, not equal degrees | unit | E-5; `GEO/domain/boundary-request.ts` |
| G-11 | major | **Refusal and limits on the page.** A 400 names one fault per district: show district and reason, and `place` (a crossing, often no point of the list) when present. 413 has no field errors and needs its own text. Check 10,000 positions with closing ones, and 262,144 bytes of the body, before sending, counting all districts sent | unit; Storybook; API (400 with place); contract | Spec 12c-1, 4.5 |
| G-12 | major | **Old facts shown as current.** With unsaved changes the problems are marked as of the last save (also on the map), and not after undo back to it; absent `problems` after a save is "not checked". Discard with unsaved work says what happens to it, and does what it says | unit; Storybook | E-8, E-9 |
| G-13 | major | **Map remade or slow while editing.** Borders passed as a new array redraw every source; a point source of the chosen district and the dragged sides need their own updates. A saved or reread answer with a new release remakes the map and loses the view (backlog 6). `BoundaryView` ties the shown place and focus to the identity of `data` | unit (data for the map); Storybook | `MAP/boundary-map.tsx`, `AP/screens/boundary-view.tsx` |
| G-14 | minor | **Point chooser.** "Point n of m", previous and next wrap or stop, a shared point names its districts, the choice survives a move and undo, and a change of district resets it. Removed or hidden districts after a reading leave no dead choice | unit; Storybook | E-5 |
| G-15 | minor | **Backlog and help.** Page backlog 1, 2, 3, 6, 9 and 10 name this slice: take them in or move them with a reason. The help article says that work stays only in the open tab, gives the sentence about strips outside the city (E-11) and promises no publication | read; Storybook | `reviews/backlog.stage3-boundary-page.md` |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Shared-point model, undo, rounding, metres, limits, refusal to place, body to send, kept work and its owner, comparison after a lost answer |
| contract | Panel to gateway: save with outlines, and the 400, 409 and 413 answers |
| API | Shared move saved without a new problem; other districts of a draft survive a second save; stale version and changed map refused |
| Storybook | States, work by keyboard, conflicts, session end and return, leaving warnings, 360 px, axe, both languages, with a stand-in map |

**Not provable:** dragging and touch on the real map, the browser's own close warning, drawing speed on Kyiv, the look, a real screen reader, true races. The E-13 timing covers an idle machine only.

## 6. Exploratory charters for the final human review

1. Explore a border where three Kyiv districts meet, by dragging and zooming, to discover points that split, jump or cannot be picked.
2. Explore the page at phone width by panning and pinching over many points to discover moves that nobody meant.
3. Explore an hour-like session (many moves, session left to end, sign in again) to discover lost work, lost undo steps or a warning that traps the person.
4. Explore two admin windows saving in turn, with the network cut during one save and a map update between, to discover silent overwriting or a conflict that is not one.
5. Explore choose, move, undo and save with the keyboard and a screen reader without looking at the map, to discover places where the admin cannot tell where the point went.
