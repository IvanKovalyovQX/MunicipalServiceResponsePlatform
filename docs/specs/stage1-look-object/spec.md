# Specification: stage1-look-object (slice 10b-2)

**Tier:** Standard. Oracle: `acceptance-criteria.md`.

**Sources,** in order of authority: `REQUIREMENTS.md` (MAP-04, MAP-06, MAP-07, AUTH-05, CMP-01 to CMP-11, HIS-01 to HIS-05, NFR-01 to NFR-05), `reviews/reconcile.stage1-look-residents.md`, `reviews/ba-technical.stage1-look-residents.md`, `reviews/ba-business.stage1-look-residents.md`, `docs/specs/stage1-look-map/spec.md`, `reviews/backlog.stage1-look-map.md`.

## 1. Goal and user value

A resident on a phone goes from the map to a sent complaint through boxes that look like old dialogs, and after a search nothing seems to happen. After this slice the result of a search is in sight, the object window rises from below with the map still visible above it, its main action and complaints are easy to find, and the form has the whole screen and a calm order.

## 2. Scope

**In:** what happens on screen after a search (T-B-1) and its failed state (T-B-3); the object window in all its states, its tabs, complaint cards and nearby list; the complaint form in all its states, similar complaints, files, earlier files, the sent message; backlog N-5, A-4, A-5, CR-3 to CR-8.

**Out:**

- **10b-3:** "My complaints", own, public and followed complaint pages, reopening, account.
- **10c, 10d:** staff applications, except the effects of shared parts named in AC-08.
- The discard question (it stays a small box in the middle), map drawing and the framing of a chosen object, T-B-2, T-B-4, A-3, A-6, animation, a fixed "Send" bar, dragging, a progress bar.
- Any change of routes, roles, permissions, contracts, data, settings, texts, or dependencies.

## 3. Decisions

Agreed by the human on 2026-12-29 (`reviews/reconcile.stage1-look-residents.md`).

| ID  | Decision                                                                                 | Here                |
| --- | ---------------------------------------------------------------------------------------- | ------------------- |
| D-1 | Phone header in two rows                                                                 | done in 10b-1       |
| D-2 | Phone: map above, panel below, the page scrolls                                          | done in 10b-1; kept |
| D-3 | Three slices; 10b-2 is the object window and the complaint form                          | section 2           |
| D-4 | Computer: the map moves just enough to show a clicked object that the window would cover | kept, AC-03         |
| D-5 | Order on a complaint page                                                                | 10b-3               |
| D-6 | Course of a complaint: only the dates known today                                        | 10b-3               |
| D-7 | Object window on a phone from below with a strip of the map; the form full screen; modal | AC-02, AC-05        |
| D-8 | Account page in 10b-3, help in 10c and 10d                                               | later               |

Defaults of the reconciliation that apply here: panel and window share one column on a computer; no animation; no fixed "Send" bar; resolved complaints first (HIS-02); the form keeps everything it has today.

## 4. Functional behaviour

Phone: narrower than 768 px. Computer: 768 px or wider. No role or permission changes: history is public, "My complaints" and the form need a signed-in resident as today.

### 4.1 After a search (T-B-1, T-B-3)

- Applies to the first answer to a search started by the person (Enter, "Знайти", or "Try again" after a failed first search): results, none, error; and to the "too short" or "too long" error. Not to "Show more".
- **What must be in sight:** the search field and, under it, the count with the first result, or the "nothing found" text, or the error with "Try again", or the field error.
- If all of that is in sight already, nothing moves. Otherwise the search is scrolled to the top: the page on a phone, the panel on a computer. No animation.
- If the focus has moved to another control while the answer was awaited, nothing moves.
- Focus, live regions and texts stay as today. No new control.
- A failed search shows its message compactly (no 12rem box); other uses of the message are unchanged.

### 4.2 Object window

| Property | Phone                                                                                                | Computer                       |
| -------- | ---------------------------------------------------------------------------------------------------- | ------------------------------ |
| Place    | lower edge, full width                                                                               | left edge, 408 px, full height |
| Height   | the smaller of the window height and the larger of 65% of it and 400 px; fixed, whatever the content | full                           |
| Corners  | top corners `--radius-card`                                                                          | square                         |
| Edge     | 1 px `--field` at the top                                                                            | 1 px `--field` at the right    |
| Behind   | not dimmed                                                                                           | not dimmed, as today           |

- Modal as today (`showModal`): page unusable, Escape, Back and "Close", return of focus, address, `useBlocker`.
- **Map in the strip:** when an object window opens or changes its object on a phone, the page scrolls so that the top of the map is at the top of the window (today only as far as needed). The chosen object, framed in the middle of the map, is then in the strip. A clicked object is not framed: after that scroll the map moves up only if the window would cover the object, and only so far that the object's lower edge is 16 px above the window. An object too high for the strip is shown from its top. The map does not move back when the window closes, as on a computer (D-4), and no padding stays on it.
- The strip's height at 360 × 640 (224 px) is calculated against a map of 320 px; whether the whole test house fits is not yet measured. If the build cannot meet AC-02, report it.
- The strip is what the window leaves: 35% of the screen height on tall screens, less below 1143 px (224 px at 640, 80 px at 480), and none at 400 px or lower. The object in the strip is promised at 360 × 640 only.
- A tap in the strip does nothing. A swipe there may scroll the page behind, as the browser does with any dialog today; no scroll lock is added. The map credit can be under the window while it is open.
- **Order** (all sizes): heading row (name, "Close"); status line, as today under the name; section detail; "type · district" in one line; "Submit a complaint"; "Sign in" (guest); tabs; tab content; "Nearby". Load errors and "not found" stand under the heading row. "Submit a complaint" is absent for a hidden object, as today; the tabs stay.
- **Cards:** history, own and similar complaints. 1 px `--line` edge, `--radius`, padding 12 px, 8 px apart. Inside a card the order is as today; the category or number link stays the first link of its entry; list names and the headings "Resolved" and "In progress and waiting" stay. "Nearby" stays a list of links, not cards.

### 4.3 Complaint form and sent message

- Phone: the whole screen (width and `100dvh`), square corners. Computer: as the object window.
- Heading row with "Close" (moved from the bottom). Then object name, category, similar complaints, description, files, earlier files, "Send". 24 px between these parts. The form's error alert stays at its top, as today.
- Category: a variant of `RadioGroup` used by residents only: row with 1 px `--field` edge, at least 44 px; the chosen row has a 2 px `--accent` edge and the filled radio button. No scrolling box inside the form, no icons.
- Description: hint and counter keep their one text. Files: today's texts; progress is the percentage in words; each file a card with name, state, preview and buttons; long names wrap.
- Sent message: same size and place as the form; its one "Close" stays under the message.
- Draft: unchanged (in memory, survives sign-in again, not a reload). A change of size or orientation never creates the form anew.

### 4.4 Keyboard focus (N-5, A-4, A-5)

- A field of several lines that gets the focus from the keyboard is scrolled into sight whole (nearest edge). A field higher than the window is shown with its cursor line, as the browser does.
- After "Show more" by keyboard, the button, if it still has the focus, is scrolled into sight after the new entries are drawn.
- The object window and form have `scroll-padding-block: 0.5rem`, so frames at their edges are whole.
- Mouse and touch never cause these scrolls (`revealFocus` behaves so today).

### 4.5 Accepted criteria that touch these pages

All stay true; none is rewritten.

| Criterion                         | How this slice keeps it                                                                                                       |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| map-objects AC-09 to AC-15, AC-37 | title, type, district, nearby, close, states, addresses and focus as before; type and district lose their visible labels only |
| map-objects AC-34, AC-35          | keyboard path and focus return unchanged                                                                                      |
| complaints AC-58 to AC-69         | tabs, texts, form behaviour, draft and limits unchanged                                                                       |
| complaints AC-66 (header link)    | the window covers the header, as today                                                                                        |
| look-map AC-04, AC-05             | column of 408 px and the slide of a clicked object unchanged                                                                  |
| look-map AC-06                    | the house is in sight after closing; the phone page is now scrolled to the map's top                                          |
| look-map AC-08                    | "window and form look as before on a phone" was a limit of 10b-1; this slice changes them                                     |
| look-base AC-02, AC-NFR-02, -03   | 44 px targets, visible labels, whole focus frames                                                                             |

## 5. Technical design

No service, contract, schema, configuration, permission or event change; no migration; going back is a revert. **Shared parts get optional variants with today's look as the default.** Do not change the base rules `.dialog`, `.check`, `.choices`, `.list`, `.block`, `.message`, which staff pages use.

| Part         | Files                                                                                                                              | Change                                                                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Search       | `packages/ui/src/objects/object-search.tsx`, `state-message.tsx`, `ui.module.css`                                                  | scroll after an answer; compact message variant                                                                                                                          |
| Window shell | `packages/ui/src/dialog.tsx`, `form.module.css` (`.beside`)                                                                        | phone shapes (from below, full screen); optional "Close" in the heading row; transparent backdrop; scroll padding. `DiscardDialog` and staff dialogs do not use `beside` |
| Window       | `packages/ui/src/objects/object-window.tsx`, `complaints/{object-complaints,complaint-lists,joining}.tsx`, `complaints.module.css` | order, cards                                                                                                                                                             |
| Form         | `packages/ui/src/complaints/{complaint-form,files-field}.tsx`, `fields.tsx` (variant), `apps/citizen-web/src/report-dialog.tsx`    | rows, spacing, heading row. `FilesField` and `EarlierFiles` are used by portal evidence: cards are a variant                                                             |
| Map          | `packages/map/src/{framing.ts,district-map.tsx}`, `apps/citizen-web/src/map-screen.tsx`                                            | on a phone the map moves up for a clicked object that the window would cover (C-6)                                                                                       |
| Phone scroll | `apps/citizen-web/src/map-screen.tsx`                                                                                              | map top to window top on a phone when an object is chosen                                                                                                                |
| Focus        | `fields.tsx` (`TextField` multiline), `complaints/paged-list.tsx`, `object-search.tsx`, `reveal-focus.ts`                          | 4.4; `TextField` is used by the portal too, `PagedList` by "My complaints"                                                                                               |

The card style made here is used again by 10b-3. Story names, list names, roles and heading levels that the journeys use stay (`reviews/ba-technical.stage1-look-residents.md` section 7).

## 6. Non-functional requirements

Contrast and forced colours, keyboard and screen reader, reflow, weight: `AC-NFR-01` to `AC-NFR-04`. Weight baseline: gzip size of the built JavaScript plus CSS of each application at `4777589`, taken before code changes. The code that moves the map changes (C-6), so the 3 seconds of NFR-05 are measured once more at the end (C-14). Real Safari, screen reader speech and a real phone stay with 9e-2.

## 7. Approval by eye (the human's judgement, not a criterion)

1. Before code: pictures from `4777589`.
2. Early look: the object window and the form on a phone (360 × 640) and on a computer (1280 × 800).
3. Final look: one local page, before and after side by side: object window (guest and resident), form empty, with errors and with files, sent message, at both sizes in Ukrainian; window and form also in English; a portal moderation form and evidence files, where no change is expected.
4. The human answers "yes" or "change this" for each.

## 8. Test-only items for the test plan (not criteria)

| ID   | What to do                                                                                                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CR-3 | `tests/e2e/src/map-object.spec.ts`: use `inFreePart` after reload and after Back from sign-in                                                                                                                                                                |
| CR-4 | check that the panel's edge has the colour `--field` (the window's edges too)                                                                                                                                                                                |
| CR-5 | a story with the sections of a street in the panel, checking their place in the order                                                                                                                                                                        |
| CR-6 | long names of cities and districts in the map stories                                                                                                                                                                                                        |
| CR-7 | in `look-checks.ts` replace the exemption of every `textarea` with named entries (story, check, backlog ID, slice) that fail when stale; none for residents' stories; portal ones only for a failure other than the scroll into sight, with 10c as the slice |
| CR-8 | the signed-in header with larger text spacing at 360 px as well as 320 px                                                                                                                                                                                    |

The story checks (`squeezed()` in `look-checks.ts`) read the header and `main` only, so they never look inside a window. Include `dialog:modal`, and show once that a seeded cut-off fails.

Also: stories of all three applications in both languages; map, keyboard and complaint journeys in Chromium and WebKit. A stricter check that finds an old fault on a staff page is listed in the backlog for 10c or 10d, not weakened.

## Choices made in this spec

Not decided by the human word for word. Approving the criteria confirms them; change any that is wrong. Each recommendation is what the spec and criteria now say.

| #    | Choice                                                                                          | Recommendation and reason                                                                               | Other way                                                  |
| ---- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| C-1  | After a search, scroll the search to the top, only when the result is not in sight (all sizes)  | Yes: no new control, several results are seen at once; the map leaves the view until a result is chosen | scroll only until the first result shows, keeping more map |
| C-2  | On a computer the window keeps covering the header                                              | Cover it: the header cannot be used anyway (modal), and the window keeps its full height                | start under the header                                     |
| C-3  | Phone window height: 65% of the screen, at least 400 px; fixed                                  | Yes: 224 px of strip at 360 × 640, enough window on low phones                                          | a taller or content-sized window                           |
| C-4  | The strip is not dimmed                                                                         | Yes: otherwise the object is hard to see; the edge shows where the window starts                        | dim as other dialogs                                       |
| C-5  | On a phone the page scrolls to the map's top when the window opens                              | Yes: without it the strip can show the header instead of the object                                     | leave the page where it is                                 |
| C-6  | On a phone the map moves up when the window would cover a clicked object                        | Yes, decided by the human on 2026-12-29: D-4 now holds on phones too                                    | leave the object behind the window                         |
| C-7  | "Close" at the right of the heading, in the window and the form                                 | Yes: always at the same place, and "Send" is the only button at the end of the form                     | keep it where it is                                        |
| C-8  | "Type · district" in one line, without the two visible labels (a screen reader still gets them) | Yes: the values explain themselves                                                                      | keep the labels                                            |
| C-9  | "Submit a complaint" comes before "Sign in" for a guest                                         | Yes: it is the main action and leads through sign-in itself                                             | keep today's order                                         |
| C-10 | Form fields keep today's order                                                                  | Yes: it follows CMP-02 and CMP-05; calm comes from space and rows                                       | files first                                                |
| C-11 | Upload progress stays in words, no bar                                                          | Yes: it is read and seen today; a bar adds little                                                       | add a bar                                                  |
| C-12 | The sent message takes the form's size                                                          | Yes: no jump after sending                                                                              | the object window's size                                   |
| C-13 | The focus fix for long fields also applies to the portal and reopening                          | Yes: one shared field, only for keyboard users                                                          | residents' form only                                       |
| C-14 | The speed of the ten Kyiv district maps is measured once more, at the end                       | Yes: the code that moves the map changes, though not the drawing                                        | do not measure                                             |
| C-15 | A swipe on the strip may scroll the page behind the window                                      | Accept: locking the page is unreliable on iOS and is not done for any dialog today                      | lock the page while the window is open                     |
| C-16 | No strip on screens 400 px high or lower; the object is promised in it at 360 × 640 only        | Yes: a low screen needs all its height for the window                                                   | always keep a strip                                        |

## 9. Open items

None.

## 10. As built

Accepted by the human on 2026-12-29. Results: `reviews/acceptance.stage1-look-object.md`.

- **Map on a phone:** every chosen object (tapped, from search, a link or a list) moves into the strip above the window when it would be covered, not only a tapped one (review findings M-1 and M-2). The map also slides when the window opens later than the object is chosen.
- **Order:** the heading row with "Close" comes first, then the status line.
- **Focus:** the frame of the window itself is drawn inside it, so it is in sight at every size. After the last "Show more" the focus goes to the first new entry, counted by entries and not by links.
- **Not in the plan:** long names of cities and districts wrap in the panel of the map (older fault).
- **Not built:** `overscroll-behavior` and a list of named exceptions in the checks were not needed.
- **Checks in every story** also walk with the keyboard and look at the frame of the window (`look-checks.ts`). The walk backwards is made in Ukrainian only. The stories of the map with a window are in `map-window.stories.tsx`.
- **Known:** the minor remarks in `reviews/backlog.stage1-look-object.md`.
