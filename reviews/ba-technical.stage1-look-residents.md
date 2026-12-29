# Technical analysis: stage1-look-residents (slice 10b)

**Verdict: MINOR QUESTIONS.** Feasible inside the present architecture, without a new dependency, API, contract, data or permission change. It has to be cut into three slices (section 9). Six decisions are for the human (section 8).

Paths: `web/` = `apps/citizen-web/src/`, `ui/` = `packages/ui/src/`, `map/` = `packages/map/src/`, `e2e/` = `tests/e2e/src/`.

## 1. Inputs and evidence

- Brief, `stage1-look-base` (spec, AC-04, AC-07, proposal, backlog), REQUIREMENTS (MAP, CMP, HIS, NFR), PROJECT-SPECIFICATION sections 2, 3.6 and 9, the code, stories, runner checks and journeys named in the task.
- **Measured** (Chromium and WebKit, both gave the same numbers): the header in the Storybook built on 2026-12-29 00:37 (no source file is newer), with trial CSS injected into the page; the camera of the installed MapLibre 6.23.1 on a small test page with the same controls.
- **By reading only:** everything else. No runner story, journey or container was started. A real phone, its keyboard and Safari on iOS were not tried.

## 2. How the pages are built today

| Page | Built from | Also used by staff applications |
| --- | --- | --- |
| Map | `web/map-page.tsx:97-129` puts everything into `MapScreen` (`web/map-screen.tsx:33-43`): header, map, then panel. Phone: map `60dvh`, panel below, the **page** scrolls (`web/map-screen.module.css:6-9`). From 768 px: 320 px column on the left, only the **panel** scrolls (`:31-44`) | `MapScreen`: no. `LinkList`: admin panel (`city-page.tsx`, `cities-screen.tsx`) |
| Map drawing | `map/use-map.ts:59-78`, `map/district-map.tsx:62-64` (`fitBounds`, padding 48 on all sides), `map/city-map.tsx` | **Yes:** portal card, `apps/service-portal/src/complaints/complaint-map.tsx:54`, in a 20rem box |
| Search | `ui/objects/object-search.tsx:47-96`: label, field, button under each other | No |
| Object window | `ui/objects/object-window.tsx:44-84` in `Dialog beside` | `Dialog`: **staff windows in 10 files**. `beside`: only residents |
| Tabs, history | `ui/complaints/object-complaints.tsx:14-33`, `complaint-lists.tsx:30-100` | No (`Tabs` has no other user) |
| Form | `web/report-dialog.tsx:153-183`, `ui/complaints/complaint-form.tsx:140-194` | `RadioGroup`: portal moderation (`decision-form.tsx:135`). `FilesField`, `EarlierFiles`: portal evidence (`evidence-field.tsx:5`) |
| Complaint pages | `web/complaint-screens.tsx`, `ui/complaints/complaint-view.tsx:37-79`, `followed-view.tsx`, `web/reopening.tsx`, `ui/complaints/reopen-form.tsx` | The views: no. Their parts `MediaGallery`, `EarlierEvidence`, `Description`, `StatusBadge`, `Dates`, `Details`: **yes** (`complaint-card.tsx:5,187-225`, `waiting-list.tsx:5`) |
| Header | `web/site-header.tsx:8-49`; phone rules in `ui/ui.module.css:130-151` | `AppHeader`, `HeaderLinks`, `LanguageSwitch` and those rules: **both** |

**Rule for the build:** give a shared part an optional variant whose default is today's look. Do not change the base classes `.dialog`, `.check`, `.choices`, `.list`, `.block`, `.gallery`, `.header`, `.headerLinks`: staff pages would change without anybody asking.

## 3. Requirement to code

| Brief | Status | What changes |
| --- | --- | --- |
| 1 Map page | Partly built | `map-screen.*`, `panels.tsx`, `object-search.tsx`, `objects.module.css`; optional side padding in `map/` |
| 2 Object window | Partly built | `.beside` in `form.module.css:309-323`, `object-window.tsx`, `object-complaints.tsx`, `complaint-lists.tsx` |
| 3 Form | Partly built | a row variant of `RadioGroup`, `complaint-form.tsx`, `files-field.tsx` |
| 4 Pages | Partly built | order in `complaint-view.tsx:54-76`, cards, `complaint-screens.tsx`. "The course": **conflict C-5** |
| 5 Phone header | Not built | `site-header.tsx`, a phone variant in `ui.module.css` |
| 6 Help, account | Question | Q-6 |
| 7 Remarks | Not built | section 7 |

## 4. Floating panel: feasibility

### 4.1 Computer (from 768 px): feasible

The map fills the area under the header; the panel floats at the left. The native modal `<dialog>` lies in the top layer and stands over the same column, as now.

- **Camera.** Today's equal padding centres an object in the whole canvas. Measured at 1280 px: the object spans x 360 to 920, so a panel up to x 416 covers its edge. With left padding 464 it spans 568 to 1128, in the middle of the free part. `fitBounds` takes a padding per side, so `DistrictMap` and `CityMap` need one optional property. Without it the portal keeps 48.
- **Trap: too much padding.** If the padding is larger than the canvas, MapLibre only warns and **does not move**. Measured with left padding 488 at 360 px: the camera stayed at zoom 12. The padding must follow the real layout and be zero on a phone.
- **Trap: resize.** The map keeps its centre but does not fit again. After 1280 to 900 px the object began at x 378, under the panel. Accept it, or fit again when the 768 px limit is crossed.
- **Trap: a clicked object.** `web/map-page.tsx:189-193` does not move the map after a click, because "a clicked object is in sight already". A floating panel can be short and the window is full height, so an object clicked **below** the panel disappears under the window. See Q-3.
- **Layers.** MapLibre's buttons have `z-index: 2`. The map needs its own stacking context (`isolation: isolate`), otherwise they can lie above the panel.
- **Credit and buttons (MAP-09).** Bottom right and top right, free of a left panel. The credit is 184 x 20 px. At 768 px about 350 px of the map stay free, which is enough.
- **Low window and zoom.** 1280 x 800 at 200% is 640 x 400, so the phone layout applies. 1920 x 1080 at 200% is 960 x 540: the panel needs a maximum height and its own scrolling.

### 4.2 Phone: a panel from below

| Variant | Result |
| --- | --- |
| **A. Map on top, panel follows with rounded top edge over the last 1rem of the map; the page scrolls (recommended)** | Looks like a panel from below. Camera, credit, focus and keyboard work as today. The credit must move up by the overlap |
| B. Fixed sheet over a full-screen map | The sheet hides the credit and the middle of the map; needs bottom padding. Measured at 320 x 154 (map area at 320 x 256): with half covered the camera cannot fit at all. The page and the sheet scroll separately |
| C. Sheet that is dragged | As B, plus gesture code, a button for people who cannot drag (WCAG 2.5.7) and new states to test. Not worth it here |

**Keyboard on the screen.** On iOS it does not shrink the page or `dvh`, so a fixed sheet with the search field can end up under it. In A the browser scrolls to the field by itself. For the same reason the form should not get a "Send" bar fixed to the bottom, although the proposal shows one.

**Both in sight.** At 360 x 640 today (Ukrainian, signed in) header 201 + map 384 = 585 px, so 55 px are left for the panel. With a header of 105 px and a map of `50dvh`, 215 px are left. The search must come directly after the heading, with field and button in one row. By calculation the field then ends near 617 px in a district; this has to be measured in the build.

### 4.3 Points that hold for both

- **Focus order.** Map, its buttons, credit, then panel, as now. One order in the code cannot fit both sizes, so keep it.
- **Window on a phone.** Can stand at the lower edge in full width by CSS only. It stays `showModal()`, so MAP-04, Escape, the return of the focus and the unusable background remain. It has a dark backdrop, so the object behind it is not clearly visible (`e2e/map-object.spec.ts:171` knows this).
- **Forced colours.** Shadows disappear, so panel, window and cards need a real 1 px border. A chosen category must not be marked by background alone: the radio button stays visible.
- **Reduced motion.** There are no transitions in the CSS today, and `fitBounds` uses `animate: false`. Add none, or put them under `prefers-reduced-motion: no-preference`.
- **WebKit.** Camera and header measured the same as Chromium. Focus with Tab needs Option there; the runner and journeys handle it already.

## 5. Shorter phone header

Today, measured: Ukrainian, signed in: **201 px** at 360 and 320 px. English: 157. Guest: 111.

| Option | Height, uk signed in, 360 / 320 | Consequence |
| --- | --- | --- |
| **H-1. Two rows: name and language; below, both links as words without icons (recommended)** | **105 / 105** (en 105, guest 67) | Everything stays visible, 44 px high. Slightly smaller mark (28 px). With WCAG text spacing it wraps to 149 / 159 and nothing is lost |
| H-2. The same with icons | 111 / 165 | At 320 px the links do not fit. At 360 only about 10 px are spare, which another system font can use up |
| H-3. One row: mark, two icons, language | 65 / 65 | Name and link words only for screen readers. Two similar unexplained icons. Breaks accepted 10a AC-04 ("full application name") |
| H-4. Menu button | about 65 (not measured) | One more press, new open/close and focus behaviour. 10a AC-04: "none is hidden in a menu" |
| H-5. Bar at the bottom | not measured | Competes with the panel and the keyboard on the screen, takes height on every page |

**H-1 in detail.** In the code the language must come **before** the links, otherwise the focus jumps up a row and `look-checks.ts:210-222` fails. On a computer the order then becomes name, language, links; place both at the right. This is done in `web/site-header.tsx`, so staff headers keep their order. The CSS must be a variant, because `.headerLinks:has(a + a)` is shared. Hidden icons stay in the page, so `web/header.stories.tsx:33-38` still passes. 10a DEF-2 gave these links icons: H-1 changes that on phones only.

## 6. Conflicts and gaps

| ID | Severity | Finding |
| --- | --- | --- |
| C-1 | High | **Journeys measure the whole canvas.** `clickMiddle` clicks its middle (`e2e/map-object.spec.ts:28-35`); with padding the object is about 200 px further right. The street must be wider than 80% of the canvas (`:71-73`); with a 416 px column at most about 60% is possible. Both must use the **free part** of the map, with the same strictness |
| C-2 | High | **Pixel check.** `e2e/fixtures/canvas.ts:12-15` photographs the canvas with everything over it. By calculation, smoothed edges of panel text (`#11252c`) come within its tolerance of the selection colour `#17303a`, so "nothing is highlighted" (`map-object.spec.ts:45`) can fail and "highlighted" can pass wrongly. The picture must leave out the panel. The portal journey uses the same helper (`resolve-complaint.spec.ts:47`) |
| C-3 | High | A clicked object can disappear under the window (4.1, Q-3) |
| C-4 | Medium | Proposal against fixed rules: search without a visible label (10a spec 3.5 asks for one, and the journeys find the field by it), three tabs, icons in categories, video length. The requirements win; no question |
| C-5 | Medium | **"The course" has little data.** `PublicComplaint` and `OwnComplaint` hold the submission, the present closing and, for earlier rounds, closing and reopening. There is **no time at which work began**, and none for a rejection on the own page. See Q-4 |
| C-6 | Medium | "What was done" first applies to `CLOSED` only. A reopened complaint has only "Earlier evidence", which must not look like the present result |
| C-7 | Medium | On the public page the closing comment is not in the contract (`complaint-view.tsx:63-66` shows it to the author only). A public "what was done" can consist of files alone, or only of the note that evidence is not shown |
| C-8 | Low | N-4 is wider than noted: an unknown city or district also has no `h1` (`map-page.tsx:92-95`), and neither do loading and error on `/` (`web/pages.tsx:10-14`) |

**Project specification against code.** No contradiction found in this area. It does not describe the layout, so after acceptance sections 2 and 9 need the panel, and section 9 the header on a phone.

## 7. What depends on the present layout

**Must stay true (change the layout, not the test):**

- `map-object.spec.ts:120-177`: at 360 x 640 and 360 x 400, 95% of the canvas is in sight after a choice, after closing and after Back. Variant A keeps this; B does not without new rules.
- `map-object.spec.ts:179-186`: at 1280 x 480 the panel starts at its top again and the heading has the focus. It relies on the panel being the part that scrolls (`ui/reveal-focus.ts:23-28`).
- `keyboard-object.spec.ts:29-64`: everything by keyboard down to 320 x 256, the focus at least 90% in sight.
- Names, roles and heading levels: `h2` title of the window; label of the search; tab names; list names "In progress and waiting" and "Evidence"; `section` with the heading "Earlier evidence" (`reopen-journey.spec.ts:28-31,103,131`); the object link in `main` whose text equals the window title (`followed-rejected.spec.ts:34-38`), so district or type must stay **outside** that link.
- `[data-entry] a` is the first link of an entry (`paged-list.tsx:26`): cards must keep it.
- `tests/perf/map-measure.mjs:178,196` clicks the middle of the canvas at 360 x 740 for NFR-05. Works with A; with B it could hit the sheet.

**Must change:** the two measures of C-1 and the picture of C-2. Stories: none found by reading that depends on positions of these pages.

**Runner (`packages/ui/.storybook/look-checks.ts`):**

- The map in stories is an empty box (`web/map-screen.stories.tsx:48`), so nothing checks that panel, credit and zoom buttons do not cover each other. Add a stand-in with a credit and two buttons in the same corners.
- Focus stops on that stand-in would be reported as a jump back (buttons at the right, then the panel at the left). Do not switch on the focus walk for that story; check the overlap instead.
- Only widths 360, 1280 and 320 at height 800 are checked. Low windows need `windowSize` and a check in the story's `play`.
- CR-2, CR-3 and CR-6 change checks for **all three** applications. They can find old faults in staff pages; those go to 10c and 10d, and the check is not weakened.
- N-2: `scroll-padding-block` on `html` sits in the shared `tokens.css`, so it also affects staff pages. It does not reach parts that scroll by themselves: the panel and `.dialog` need their own (this should also solve N-3).

## 8. Decisions for the human

| ID | Question | Recommended | Otherwise |
| --- | --- | --- | --- |
| Q-1 | Phone header | **H-1:** two rows, 105 instead of 201 px, words without icons | H-3 saves 40 px more, but removes the visible name and words and changes accepted AC-04 |
| Q-2 | Panel on a phone | **A:** map above, panel attached below, the page scrolls, map `50dvh` | A sheet over the map costs new behaviour and hides the credit and part of the map |
| Q-3 | Object that the window would cover after a click on a computer | **The map moves just enough to show it,** only in that case. A small change of behaviour | Never move: the person does not see what they chose |
| Q-4 | The course of a complaint | **Only dates the API gives:** submitted, resolved, reopened, resolved again; the present status without a date | "Taken to work on…" needs a contract and service change, so a slice of its own |
| Q-5 | Cut into 10b-1, 10b-2, 10b-3 | **Yes,** in this order | One slice does not fit into 12 criteria |
| Q-6 | Help and account pages | Residents' **account page into 10b-3**. Residents have no help. **Portal help into 10c, panel help into 10d** | They stay in the old layout |

**Defaults, unless the human objects:** panel and window share one column of the same width (about 392 px, one token); the window on a phone stands at the lower edge in full width; no animation; the search keeps its visible label; no fixed "Send" bar; map colours unchanged.

## 9. Proposed cut

Each slice leaves a working application and can be accepted alone.

**10b-1. Header and map page** (brief 1, 5, 7), about 10 criteria

1. `look-checks.ts`: CR-2, CR-3, CR-6 first, so that the new layout is checked by them.
2. `web/site-header.tsx`, `ui/ui.module.css` (variant), `ui/app-header.tsx`.
3. `map/district-map.tsx`, `city-map.tsx`, `use-map.ts`: optional padding.
4. `web/map-screen.*`, `map-page.tsx`, `panels.tsx`, `ui/objects/object-search.tsx`, `objects.module.css`.
5. `web/pages.tsx` (N-4), `ui/tokens.css` (N-2, column width), `.beside` in `form.module.css` (**width only**, so window and panel match at once).
6. `e2e/fixtures/canvas.ts`, `e2e/map-object.spec.ts`.

**10b-2. Object window and complaint form** (brief 2, 3, N-3), about 9 criteria: `.beside` on a phone, `object-window.tsx`, `object-complaints.tsx`, the history in `complaint-lists.tsx`, `joining.tsx`, `complaint-form.tsx`, `files-field.tsx`, a variant in `fields.tsx`, `web/report-dialog.tsx`.

**10b-3. Complaint pages and account** (brief 4, 6), about 8 criteria: `web/complaint-screens.tsx`, `complaint-view.tsx`, `followed-view.tsx`, the own list in `complaint-lists.tsx`, `reopen-form.tsx`, `web/reopening.tsx`, `web/account-screen.tsx`.

10b-1 comes first because it sets the column, the camera and the checks. 10b-2 and 10b-3 share the complaint card in `complaints.module.css`: 10b-2 creates it, 10b-3 uses it.

## 10. Weight

The build of 2026-12-29 00:37, gzip: application 186.8 kB, map 259.6 kB, map worker 143.2 kB, CSS 3.6 + 10.2 kB. Estimate for all three slices: 1 to 2 kB of CSS and at most 2 kB of JavaScript. **No new dependency:** native `<dialog>`, CSS and the installed MapLibre are enough. NFR-05 is not at risk from weight; it is measured again before the release.

## 11. Risks and the lowest layer that proves them

| Risk | Test |
| --- | --- |
| R-1. The object lies under the panel or window, or the camera does not move because of too much padding | Unit test in `packages/map` for a pure function that turns sizes into padding (never more than the canvas allows). One existing journey with the corrected measure |
| R-2. Journeys get weaker while they are adapted | The free part comes from the real edges of panel and canvas, the 80% stays. Check once that they fail without the padding |
| R-3. Credit or zoom buttons covered (MAP-09) | Story with the stand-in, at 360, 768 and 1280 px, and with a low window |
| R-4. Staff pages change through shared parts | Existing portal and panel stories; before/after pictures of a portal card, a moderation form, a staff window and both headers |
| R-5. Focus lost or out of sight in low windows | Story with `windowSize` for panel and window; the existing keyboard journey in Chromium and WebKit |
| R-6. The keyboard on the screen covers a field or "Send" | No automatic layer shows it. A person tries it on a phone (iOS and Android) in 9e-2 |

After each slice: the stories of all three applications in both languages. The map and keyboard journeys in both browsers after 10b-1 and 10b-2, the complaint journeys after 10b-2 and 10b-3.

## 12. Not inspected

Services, API tests, registration and sign-in pages (done in 10a), the layout of the staff help pages, the texts of all locales, real tiles with the new layout.
