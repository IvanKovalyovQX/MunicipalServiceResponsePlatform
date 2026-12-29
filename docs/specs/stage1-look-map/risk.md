# Risk: stage1-look-map (slice 10b-1)

Sources: brief, reconcile (D-1 to D-8), both analyses of `stage1-look-residents`, backlog of 10a, code. Written without the spec. Nothing was run; the behaviour of the map below is read from the code and not measured, unless the technical analysis measured it.

## 1. Risk labels

| Label                                    | Applies | Evidence                                                                                                                                                  |
| ---------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`                                     | yes     | D-1, D-2, D-4: new header on every residents' page and a new layout of the map page                                                                       |
| `auth`, `pii`, `money`, `data-integrity` | no      | No route, permission, data or write changes (brief, "Fixed by the requirements"). The sign-in link with its return path only moves                        |
| `external-input`                         | no      | The search field and the address parameters are read as before (`map-location.ts`)                                                                        |
| `public-contract`                        | no      | The optional map padding is inside the workspace (`packages/map`); no API or event changes                                                                |
| `perf`                                   | no      | No new request or list. On a computer the canvas grows under the panel and draws more tiles; the existing NFR-05 measurement covers it (N-3 in section 3) |

## 2. Specialist passes

| Pass          | Required? | Triggered by                                 | Focus                                                                                                                                                                |
| ------------- | --------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **no**    | None of the triggers: layout and styles only | Code review checks that the return path of "Sign in" is unchanged                                                                                                    |
| performance   | **no**    | No `perf` trigger                            | Not a pass: `tests/perf/map-measure.mjs` and the bundle sizes are ordinary checks of the test plan                                                                   |
| accessibility | **yes**   | `ui`, NFR-03                                 | Focus not hidden by the panel (WCAG 2.4.11), order of header and page, reflow at 320 px, low windows, text spacing, forced colours, name of the unknown-address page |

## 3. NFR criteria needed

| ID  | Criterion             | Measure                                                                                                                                                                                                                    |
| --- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N-1 | Small and low windows | At 360 x 640, 320 x 568, 740 x 360, 768 x 1024, 960 x 450 and 320 x 256, in `uk` and `en`: no sideways scroll, nothing cut off or covered, credit and both zoom buttons whole, header at most the agreed height at 360 px  |
| N-2 | Focus is seen         | Every stop of Tab and Shift+Tab, including the map canvas, its buttons and the credit, is not covered by the panel or the window, and its frame is whole. The panel must not hide the left side of the frame of the canvas |
| N-3 | Weight and speed      | Against `9729226`: at most 10 kB more gzip, no new dependency or foreign request; every district at 3.0 s or less at 360 x 740                                                                                             |

## 4. Gaps and traps to settle in spec or test plan

| ID  | Gap                                                                                                                                                                      | Why it matters                                                                                                                        | Proposed                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| G-1 | Zoom after the fit. Padding given to `fitBounds` alone does not move the point that the zoom buttons and the `+`/`-` keys zoom around (`district-map.tsx:63`, inference) | At 768 px the canvas centre lies under the column; one or two steps can push the chosen object out of the free part                   | Say whether it must stay in sight while zooming. Test: two zoom steps after a choice, at 768 and 1280 px |
| G-2 | First view and city map. The padding is also needed at creation (`use-map.ts:65`, `fitBoundsOptions: 24`); `CityMap` never fits again                                    | The whole city or district starts under the panel; `setMinZoom` follows the first zoom, so the city may not zoom out far enough       | Criterion for "city and district whole in the free part" on first load, not only for a chosen object     |
| G-3 | Padding as an effect input                                                                                                                                               | A new value on each render refits and throws away the person's pan; a changed map option that recreates the map reloads it            | Test: pan, then type in the search, switch language, open and close a window: the view stays             |
| G-4 | Resize, rotation, 200% zoom after load                                                                                                                                   | The map keeps its centre and does not fit again; the object can end under the panel                                                   | Decide: fit again when the layout changes, or accept and say so                                          |
| G-5 | D-4 "moves just enough"                                                                                                                                                  | Not defined for an object wider than the free part (street, park) or partly covered; the object data arrives after the window is open | Define: moves only if the clicked point is under the column; no zoom change; stays after closing         |
| G-6 | One breakpoint, three users: screen CSS, `.beside` (`form.module.css:309`, width only) and the padding                                                                   | If low windows stack (business draft, under 500 px), at 960 x 450 the window, layout and camera can disagree                          | One rule for all three, with a test at 960 x 450 and 767/768 px                                          |
| G-7 | `map-object.spec.ts` at 1280 x 480 expects the panel to scroll                                                                                                           | A "stacked under 500 px" rule would make that step test something else                                                                | Choose the height limit with this journey in view                                                        |
| G-8 | CR-2 against the walk in `look-checks.ts`: at most 60 Tab presses; a radio group is one stop                                                                             | "All visible controls are reached" can fail for correct pages, or be cut at 60                                                        | Raise the cap, count a radio group once, and do not drop controls from the comparison to get green       |
| G-9 | Existing measures use the whole canvas (`canvas.ts`, `clickMiddle`, street wider than 80%)                                                                               | Adapted carelessly they pass without a highlight (panel text is close to the selection colour)                                        | Measure the free part; show once that the journey fails without the padding                              |

## 5. Regression areas

| Area                                             | What could change                                                             | Check                                                                                                                     |
| ------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Portal complaint card map (`complaint-map.tsx`)  | Same `DistrictMap` and `map.css`: padding, credit moved for the phone overlap | Default stays 48; residents' overrides stay in `map-screen.module.css`; before/after picture, journey `resolve-complaint` |
| Portal and panel headers                         | `AppHeader`, `.headerLinks`, `LanguageSwitch`, `ui.module.css` are shared     | Residents' variant only; pictures at 320, 360, 1280 px; the administrator's header                                        |
| All pages of the three applications              | `scroll-padding-block` in `tokens.css` (N-2), stricter runner checks          | All stories in both languages; old staff faults go to 10c/10d                                                             |
| Admin panel city lists                           | `LinkList` restyled for the panel                                             | Existing stories and a picture                                                                                            |
| Residents' window and form (10b-2 not yet built) | Wider `.beside` column, `object-search` and `ObjectList` styles               | Open both at 768 x 1024 and 1280 x 800; nearby list, form with files                                                      |
| Residents' other pages                           | Language moves before the links in the Tab order, on computers too            | Card pages of 10a, journeys that walk with Tab                                                                            |

## 6. Exploratory charters

1. Explore the choice of objects with long streets, the large park and objects at the west edge of a district, by click, search, link and Back at 768 and 1280 px, then zoom with buttons, wheel and keys, to discover an object that is under the column or lost.
2. Explore changes of the window while an object or street is chosen (rotate, drag across 767/768 px, 200% zoom, low window) to discover a camera, window and layout that disagree, or a map that jumps after the person has moved it.
3. Explore the panel with a slow network, a failed map, a failed search, two cities, a street with many sections and "Show more" to discover messages, buttons or the city list that are out of reach or covered, and results lost on navigation.
4. Explore the header as a guest and signed in, switching language on sign-in, report form and complaint pages at 320 and 360 px with larger browser text, to discover wrapping, a lost current-page mark, a lost draft or focus that jumps.
5. Explore the portal's complaint card and the headers of portal and panel next to pictures taken before the build to discover changes nobody asked for.

## 7. For a person or a real phone (stay with 9e-2)

- Screen reader (VoiceOver, TalkBack): header order, panel headings, announcements.
- iOS Safari and Android Chrome: the keyboard on the screen over the search field and results; the address bar changing `dvh` and resizing the map.
- A swipe that starts on the map moves the map, not the page: can the person still reach the panel, above all on a phone on its side.
- Pinch zoom of the map against zoom of the page; rotation; safe areas.
- Whether the look is good enough: the human, on before/after pages.
