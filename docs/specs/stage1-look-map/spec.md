# Specification: stage1-look-map (slice 10b-1)

**Tier:** Standard. Oracle: `acceptance-criteria.md`.

**Sources,** in order of authority: `REQUIREMENTS.md` (MAP-01 to MAP-09, CMP-01, AUTH-05, HIS-06, NFR-01, NFR-02, NFR-03, NFR-05), `reviews/reconcile.stage1-look-residents.md`, `reviews/ba-technical.stage1-look-residents.md`, `reviews/ba-business.stage1-look-residents.md` (its drafts assumed another phone panel; where they differ, this spec wins), `docs/specs/stage1-look-base/spec.md`.

## 1. Goal and user value

A resident on a phone sees four lines of header before anything else, and the map page looks like a map with a column of text beside it. After this slice the header is two rows, the map and the way to an object (search and lists) are in sight together on a phone, and on a computer a panel floats on a map that fills the page and shows what was chosen where nothing covers it.

## 2. Scope

**In:** the residents' header at all widths; the map page (city, district, street; search, lists, legend, city list; loading, error, empty and unknown address); map framing beside the panel; the width of the residents' left-hand windows on a computer; remarks T-B-1, N-2, N-4, CR-2, CR-3, CR-6 of `reviews/backlog.stage1-look-base.md`.

**Out:**

- **10b-2:** the look of the object window and complaint form, on a computer and a phone (D-7), tabs, complaint cards, nearby list, N-3.
- **10b-3:** "My complaints", own, public and followed complaint pages, reopening (D-5, D-6), the account page (D-8).
- **10c, 10d:** staff portal and admin panel, their headers and help pages; old faults found in them by the stricter checks.
- Map colours and drawing, map services, animation, a fixed "Send" bar, a sheet or dragging on a phone, new dependencies.
- Any change of routes, roles, permissions, contracts, data, settings or texts.

## 3. Decisions

Agreed by the human on 2026-12-29 (`reviews/reconcile.stage1-look-residents.md`).

| ID  | Decision                                                                                                                                              | Here                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| D-1 | Phone header in two rows: name and language; "My complaints" and "Account" as words without icons. On a computer the language stands before the links | AC-01               |
| D-2 | Phone: map above, panel below, the page scrolls (choice A)                                                                                            | AC-02, AC-03, AC-04 |
| D-3 | Three slices: 10b-1 header and map; 10b-2 window and form; 10b-3 complaint pages and account                                                          | section 2           |
| D-4 | Computer: if the window would cover a clicked object, the map moves just enough to show it                                                            | AC-05               |
| D-5 | Order on a complaint page                                                                                                                             | 10b-3               |
| D-6 | Course of a complaint: only the dates known today                                                                                                     | 10b-3               |
| D-7 | Object window on a phone from below; the form on the full screen                                                                                      | 10b-2               |
| D-8 | Account page in 10b-3, portal help in 10c, panel help in 10d                                                                                          | later               |

Defaults of the reconciliation that apply here: the search keeps its visible label; panel and window share one column on a computer; no animation; the panel heading stays 22 px; CR-2, CR-3 and CR-6 come first.

## 4. Functional behaviour

Phone: narrower than 768 px. Computer: 768 px or wider. The window's height does not change the arrangement. No role or permission changes.

### 4.1 Header (residents only)

| Person    | Phone                                                            | Computer                                                            |
| --------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| Signed in | row 1: mark, name, language; row 2: "My complaints", "Account"   | name on the left; language, "My complaints", "Account" on the right |
| Guest     | name, language, "Sign in" (on a second row when it does not fit) | name on the left; language, "Sign in" on the right                  |

- In the page code the language switch comes **before** the links at all widths, so that the keyboard order matches what is seen. Staff headers keep their order (links, language).
- On a phone the link icons are not shown and the mark is 28 px; the gap between name and switch is at most 8 px. From 768 px icons and mark are as today.
- Measured on a trial (technical analysis): signed in 105 px at 360 and 320 px (today 201), English 105; with larger text spacing 149 at 360 and 159 at 320. A second trial for this spec, with looser spacing, gave 111 px, and 157 px at 320 px in Ukrainian, where name (192 px) and switch (88 px) leave 8 px of the 288 available. Hence the limits: 115 px at 360; 170 px at 320, where a third row is allowed. With larger text spacing there is no height limit, only that nothing is lost: the second trial reached 201 px in Ukrainian, against 149 and 159 in the first.
- A guest today has 111 px at 360 px, so a guest gains little or nothing; the trials disagree (67 and 111 px).

### 4.2 Map page on a phone

- Order: header, map, panel. The page scrolls; the panel does not scroll by itself.
- The map is half the height of the window (`50dvh`, today 60).
- The panel follows the map and has top corners of `--radius-card`, so it reads as attached to the map. The corners are drawn over a strip of plain map background **below** the map picture, never over the map itself: map, credit and zoom buttons stay whole.
- Order in the panel: way back (district), heading, the chosen street's sections (when a street is chosen), search, then hint and district list (city) or legend (district), then the city list. The hint of the city page moves from above the search to below it, at all widths.
- Search: visible label above; field and button in one row, the button may wrap under the field when there is no room (320 px, text spacing). Error text stays with the field.
- At 360 × 640 the field should end near 617 px on a district page. This is a calculation, not a measurement. If the build cannot meet AC-02, report it; do not shrink text or targets.
- Choosing a result or a street section scrolls the page to the map, as today.

### 4.3 Map page on a computer

- The map fills the area under the header. The panel lies on it: 392 px wide (one token), 16 px from the left and top, at most the map height minus 32 px, scrolling by itself, radius `--radius-card`, `--shadow`, a real 1 px `--field` border (shadows vanish in forced colours).
- The map has its own stacking layer, so that its buttons never lie above the panel.
- Low windows (for example 960 × 540, which is 1920 × 1080 at 200%, or a large phone on its side) keep this arrangement; the panel scrolls. At 200% on 1280 px the page is 640 px wide and takes the phone arrangement.
- A panel with nothing in it is not drawn.
- **Free part:** the map to the right of the column of 408 px (16 + 392). A short panel does not enlarge it.
- City, district, object and street are framed inside the free part: on first opening, and whenever the view changes. Margin inside the free part: 48 px (24 px for the first framing of the city, as today).
- **The framing margins must never exceed the map.** MapLibre then only warns and does not move. They are taken from the real layout at the moment of framing, are zero for the column on a phone, and in a small map the extra margin is reduced so that at least half of the free width and height remains.
- Resizing or turning the window does not move the map by itself, as today. The next choice frames correctly.
- **Zooming** with the buttons or the `+` and `-` keys keeps the middle of the free part in its place, not the middle of the whole canvas; otherwise a chosen object drifts under the panel, most of all at 768 px.
- **The map keeps the view that a person has dragged:** new margins alone never frame the map again and never create it anew. Typing in the search, changing the language, and opening or closing a window do not move it, apart from 4.5.
- On the city page a change of the language creates the map anew today (`cityStyle` depends on it), and the dragged view is lost. That changes: the names change and the view stays. With a street chosen, closing the window of one of its sections still frames the whole street, as today.
- The width of 768 px is one rule for the page, the window and the margins.
- Initial view, object link, reload, list choice, nearby object in the window: framed as above.

### 4.4 Panel and window until 10b-2

- The residents' left-hand windows (object, complaint form, sent complaint) keep their present look: full height, against the left edge, square corners, not dimming the page. Only the width changes on a computer, from 320 to 408 px, so that the right edge of the window is the right edge of the panel. The panel is completely under it, and the free part is the same with and without a window.
- On a phone these windows stay exactly as today.

### 4.5 A clicked object (D-4)

- Only on a computer, only for a click in the map, and only when the object's surrounding box lies at least partly within 408 px of the left edge.
- Once the object's data has arrived, the map slides horizontally so that the box's left side is 16 px to the right of the window. Zoom and vertical position stay; no animation. An object wider than the free part is placed the same way.
- After closing, the map stays where it is.
- Otherwise the map does not move, as today.

### 4.6 States and unknown address

- Loading, error with "Try again", "no city", "map cannot be opened": today's messages, centred in the free part. Without a map, search, lists and object window work.
- Unknown address, unknown city, unknown district: the existing text `state.notFound` becomes the `h1` (22 px, as the panel heading), exactly once on the page. No new text. Loading and error pages of `/` keep having no heading.

### 4.7 Accepted criteria that touch this page

All stay true; none is rewritten.

| Criterion                | How this slice keeps it                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| map-objects AC-08        | the house is framed right of the window (4.3, 4.5); on a phone it is visible after closing; outline unchanged |
| map-objects AC-10, AC-21 | link, reload and search frame the house wholly in the free part                                               |
| map-objects AC-29        | both East sections are framed in the free part and listed west to east in the panel                           |
| map-objects AC-34        | keyboard path unchanged; focus returns to the chosen result, and the panel scrolls or the page scrolls to it  |
| map-objects AC-39        | city list stays in the panel on city and district pages                                                       |
| map-objects AC-41        | legend stays on district pages, same texts                                                                    |
| map-objects AC-49        | first screen, district by map and list, way back and credit stay; the click lands in the free part            |
| look-base AC-01          | type sizes unchanged; panel heading 22 px                                                                     |
| look-base AC-02          | search keeps a visible label; buttons and fields at least 44 px                                               |
| look-base AC-04          | mark, full name, the same links and switch, all seen, none in a menu; current page and language bold          |
| look-base AC-07          | every control of the map page and window still works; addresses, messages, texts unchanged                    |

The specification of 10a (DEF-2) gave residents' links icons; D-1 removes them on phones only. They stay in the page, hidden.

## 5. Technical design

No service, contract, schema, configuration, permission or event change; no migration; going back is a revert. **Shared code gets optional variants only, with today's behaviour as the default.** Do not change the base rules `.dialog`, `.header`, `.headerLinks`, `.list`, `.block` in `ui.module.css` and `form.module.css` that staff pages use.

| Part                                       | Files                                                                                                        | Change                                                                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                                     | `apps/citizen-web/src/site-header.tsx`, `packages/ui/src/app-header.tsx`, `ui.module.css`                    | switch before links; a variant used by residents only                                                                                                                                         |
| Map package (also used by the portal card) | `packages/map/src/{district-map,city-map,use-map}.tsx/ts`                                                    | optional left column for framing and optional "keep clear" for D-4. Without them the portal's `complaint-map.tsx` behaves as today (48 and 24 px). A changed margin must not recreate the map |
| Framing arithmetic                         | `packages/map`                                                                                               | a pure function from sizes to margins and to the D-4 slide, unit tested                                                                                                                       |
| Page                                       | `apps/citizen-web/src/{map-screen.tsx,map-screen.module.css,map-page.tsx,panels.tsx,pages.tsx,map-data.tsx}` | floating panel, phone order, heading of unknown pages                                                                                                                                         |
| Search                                     | `packages/ui/src/objects/{object-search.tsx,objects.module.css}` (residents only)                            | field and button in one row                                                                                                                                                                   |
| Windows                                    | `.beside` in `packages/ui/src/form.module.css` (residents only)                                              | width only                                                                                                                                                                                    |
| Focus (N-2)                                | `packages/ui/src/tokens.css`; panel CSS                                                                      | `scroll-padding-block: 0.5rem` on `html`, and on the panel for its own scrolling                                                                                                              |

**One named shared change:** the `scroll-padding-block` on `html` also applies to staff pages. It draws nothing and N-2 names a portal page (access request), so it is meant to apply there.

**Checks (first in the build).**

- CR-2: the Tab walk compares its stops with all visible, enabled links, buttons and fields (one stop for a radio group).
- CR-3: the runner restores the window width after the narrow checks.
- CR-6: where overflow is hidden or clipped, compare `scrollHeight` with `clientHeight`.
- The map stories get a stand-in map with a credit and two buttons in the real corners; they check that panel, window column, credit and buttons do not overlap, at 360, 768 and 1280 px and in a low window (`windowSize`). No focus walk on the stand-in.
- **Old faults on staff pages** found by the stricter checks are listed in `reviews/backlog.stage1-look-map.md` for 10c (portal) or 10d (panel). Each is named in `look-checks.ts`: story, check, backlog ID, slice. Only that check on that story is excused; an entry that no longer fails makes the run fail. Never skip a check silently, and excuse nothing that this slice changes. An old fault on a residents' page of 10b-2 or 10b-3 is handled the same way, naming that slice.

**Journeys** must be as strict as before: `clickMiddle` clicks the middle of the free part; the street is wider than 80% of the **free part**; the free part is read from the real edges of map and panel; the picture in `tests/e2e/src/fixtures/canvas.ts` leaves out the panel (panel text is close to the selection colour), with the portal journey unchanged in effect. Show once that the changed checks fail without the framing margins. The phone checks (95% of the map in view at 360 × 640 and 360 × 400) and the panel-scroll check at 1280 × 480 stay as they are.

## 6. Non-functional requirements

Contrast and forced colours, keyboard and screen reader, reflow, weight: `AC-NFR-01` to `AC-NFR-04`. Weight baseline: gzip size of the built JavaScript plus CSS of each application at `9729226`, taken before code changes. The 3 seconds of NFR-05 are measured again for the ten Kyiv districts, because the camera of the map changes. Real Safari, screen reader speech and a real phone (with its on-screen keyboard) stay with 9e-2.

## 7. Approval by eye (the human's judgement, not a criterion)

1. **Before code:** take the "before" pictures from `9729226`.
2. **Early look,** before the rest is built: the header and the district page on a phone (360 × 640), and the district page with the floating panel on a computer (1280 × 800).
3. **Final look:** one local page, before and after side by side, same data and size: city, district, street, search results and object window at 1280 × 800 and 360 × 640, district at 768 × 1024, in Ukrainian; header and district page also in English; the unknown-address page; a portal complaint card and both staff headers, where no change is expected.
4. The human answers "yes" or "change this" for each. Remarks about the window, form or complaint pages go to 10b-2 or 10b-3.

## 8. Choices made in this spec

Not settled word for word by a decision; the human confirms them by approving the criteria, or changes them.

1. The rounded corners lie below the map picture, not over its last strip as in the drawing, so that nothing covers the map.
2. The phone map is half the window height (technical analysis), not 60% as today.
3. The panel is 392 px wide, and the computer window grows from 320 to 408 px.
4. The city page's hint moves below the search.
5. Header limits of 4.1, including a possible third row at 320 px; a guest's header may stay about as high as today.
6. Resizing does not move the map.
7. An unknown address uses the existing sentence as its heading.

## 9. Open items

None.

## 10. As built

Accepted by the human on 2026-12-29. Results: `reviews/acceptance.stage1-look-map.md`.

- **Parts:** `map-panel.tsx` in `citizen-web`; `framing.ts` in `packages/map` (which part of the map is free, how far to slide); `compact` of `AppHeader`; `heading` of `StateMessage`; search field and button in one row.
- **Turning or resizing:** when the covered width changes, only the padding of the map changes, so the middle of the free part and the scale stay (review finding CR-1). This refines decision 6 of section 8.
- **Not in the plan:** the map buttons have the same focus frame as the rest, with a second ring and an edge in forced colours; the legend keeps its colours in forced colours. Both faults were older than this slice.
- **Checks in every story** also look at the legend's colours and at the frame of the map buttons (`look-checks.ts`).
- **Known:** on a small phone the results of a search are below the first view (T-B-1, next slice).
