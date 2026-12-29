# Risk: stage1-look-object (slice 10b-2)

Sources: brief, reconcile of `stage1-look-residents` (D-1 to D-8), both its analyses, backlog and acceptance of 10b-1, code. Written without the spec. Nothing was run or measured; behaviour below is read from the code.

**Tier: standard.** Layout of existing screens, no change to rules of permissions, personal data, API or data. Not fast: two applications' shared parts and two new phone behaviours. With the backlog items it may exceed 12 criteria; the analysis then gives the form its own slice.

## 1. Risk labels

| Label                     | Applies | Evidence                                                                                                                             |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `ui`                      | yes     | D-7: object window and form change shape on a phone; T-B-1; restyled window, tabs, cards, form                                       |
| `auth`, `pii`             | no      | Sign-in redirects, owner of the draft and public DTOs are not touched (`report-dialog.tsx`). The form is moved, its data path is not |
| `external-input`          | no      | Same fields, `accept` list, file checks and limits; "all fields, rules and the draft kept"                                           |
| `money`, `data-integrity` | no      | No write changes. The key against double sending lives in the draft (`report-draft.ts`) and stays there as long as G-6 holds         |
| `public-contract`         | no      | No API or event change. A new option of the map (space covered from below) would stay inside the workspace                           |
| `perf`                    | no      | No new request or list. If the camera code changes, the existing map measurement covers it                                           |

## 2. Specialist passes

| Pass          | Required? | Triggered by | Focus                                                                                                                                                                                                                                       |
| ------------- | --------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **no**    | No trigger   | Code review checks that the return paths of "Sign in" and the draft owner check are unchanged                                                                                                                                               |
| performance   | **no**    | No trigger   | Bundle sizes, and `tests/perf/map-measure.mjs` if `packages/map` changes, are ordinary checks of the test plan                                                                                                                              |
| accessibility | **yes**   | `ui`, NFR-03 | Focus into, inside and out of both windows; frames whole (N-5, A-4, A-5); reflow at 320 px and 320 x 256; text spacing; forced colours (edge of a bottom window); contrast of the outline in the strip; announcements after search and send |

## 3. NFR criteria needed

| ID  | Criterion                        | Measure                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N-1 | The strip shows the object       | At 360 x 640, 360 x 740 and 390 x 844, `uk` and `en`, object chosen by click, search, link and nearby list: the highlighted object is wholly in the strip, and the top of the window does not move while its content loads. State the least strip height, and below which window height there is no strip |
| N-2 | Window and form in small windows | At 360 x 640, 320 x 568, 740 x 360, 320 x 256, 768 x 1024 and 1280 x 800: no sideways scroll, nothing cut off; every Tab stop, also the description field, has a whole frame; the refused-send message and the success are in sight; "Close" is reachable                                                 |
| N-3 | Weight                           | Against the build before this slice: at most 10 kB more gzip, no new dependency or foreign request; if the camera changes, every district at 3.0 s or less at 360 x 740                                                                                                                                   |

## 4. Gaps and traps to settle in spec or test plan

| ID   | Gap                                                                                                                                                                                                                                                | Why it matters                                                                                                                      | Proposed                                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G-1  | The strip is a part of the screen, not of the map. The page may be scrolled (nearby list, results); header plus `50dvh` of map puts the middle of the map about 270 px down at 360 x 640. `framing` and `keepClear` know only a column on the left | The window can cover the very object the strip is for                                                                               | Say who moves: page scrolls the map to the top, camera centres in the strip, or both. N-1 measures the result                                                                                 |
| G-2  | Camera and scroll after the strip: close, "nearby" choice, click on a house low on the map, link opened before the object has loaded, window to form and back                                                                                      | `showArea` keeps its padding on the map, so a bottom padding can stay after closing; `map-screen.tsx` also scrolls on every choice  | After closing, the object is in sight and the view is not shifted. Test: close, then zoom                                                                                                     |
| G-3  | The backdrop is 60% dark (`tokens.css`), transparent only on a computer. The strip is visible but inert, and a swipe on it may scroll the page behind                                                                                              | A dimmed outline is hard to see (`map-object.spec.ts` checks colour only after closing). A clear strip invites taps that do nothing | Choose the backdrop for the strip; a tap there does nothing (MAP-04 unchanged); the page behind does not scroll. The map credit is covered while the window is open: accept and say so        |
| G-4  | T-B-1: "come into sight" is not defined                                                                                                                                                                                                            | Scrolling late or on "Show more" takes the person away from what they read; choosing a result scrolls back to the map               | Only after "Search" or Enter: count, "nothing found" and failure in sight, focus stays. No scroll on "Show more", after the person has scrolled or left, or on city change. 1280 px unchanged |
| G-5  | Full-screen form: "Close" is only at the end of a long form, there is no Escape on a phone                                                                                                                                                         | The person may see no way out; adding a second button changes the Tab order and first focus                                         | Say whether "Close" is also at the top. Back still asks before discarding                                                                                                                     |
| G-6  | Two layouts must be one tree. Refused files (`FilesField`), form errors and the chosen tab are local state                                                                                                                                         | Choosing layout in JavaScript remounts on rotation: messages vanish, and focus jumps                                                | CSS only. Test: rotate and cross 767/768 px with text, category, a file uploading and an error shown                                                                                          |
| G-7  | `.dialog` is the base of all staff windows, the account deletion and the discard question; `.beside` belongs to the residents' three (object, form, sent). The browser's own `max-width` and `max-height` of `dialog` also apply                   | A change in the base alters staff screens; a full-width sheet stays 1 to 2 rem short without the overrides                          | Change `.beside` only. Say which shape "sent" and "loading" have on a phone                                                                                                                   |
| G-8  | **The runner does not look inside windows.** `squeezed()` in `look-checks.ts` reads `header *, main, main *`, and the list that scrolls is sought under `main`; the dialogs stand outside `main`                                                   | "Nothing cut off or covered" can pass for the window and form without having looked                                                 | Include `dialog:modal`; show once that a seeded cut-off fails                                                                                                                                 |
| G-9  | N-5 and CR-7: the walk skips every `textarea`                                                                                                                                                                                                      | The form's description is the field in question                                                                                     | Scroll the dialog so that the whole frame shows (`scroll-margin`, `scroll-padding` on the window itself); skip only named fields                                                              |
| G-10 | On a computer the window has been the 408 px column since 10b-1 (`form.module.css`, `.beside`)                                                                                                                                                     | A criterion only about the column passes without any work                                                                           | Criteria for computers name the content: tabs, cards, form                                                                                                                                    |

## 5. Regression areas

| Area                                                        | What could change                                                                   | Check                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Staff and admin windows, account deletion, discard question | `Dialog`, `.dialog`                                                                 | Existing stories; pictures of one window of each application at 360 and 1280 px   |
| Portal evidence form                                        | `FilesField`, `EarlierFiles`, `complaints.module.css` (`.file`, `.list`, `.picker`) | Stories; journeys `resolve-complaint` (on a phone), `reopen-journey`              |
| Portal moderation                                           | `RadioGroup`, `.check`, `.choices`                                                  | Stories; `reopen-journey`                                                         |
| Portal card and residents' complaint pages (10b-3)          | `MediaGallery`, `Description`, `StatusBadge`, `Dates`, shared `.block`              | Before/after pictures                                                             |
| Messages in all applications                                | `StateMessage` (T-B-3), `TextField` (N-5), `tokens.css`                             | Optional variants with today's look as default; stories in both languages         |
| Map page on phone and computer (10b-1)                      | Camera padding, scroll on choice, search scroll                                     | First screen at 360 x 640; D-4 slide at 1280 px; view kept on typing and language |
| Sending a complaint                                         | Draft, sign-in again, discard on Back and link, double click                        | `report.stories.tsx` unchanged in what it asserts                                 |

## 6. Browser journeys affected

The previous slice was accepted without repeating them on the final code, and its last repair was not tried in WebKit. A failure here may come from 10b-1.

| Journey                                  | Why                                                                                      | Suggested                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------- |
| `map-object` (3 tests)                   | Window on 360 x 640 and 360 x 400, its box at 1280 and 768 px, camera, focus after close | Run, Chromium and WebKit   |
| `keyboard-object` (1280, 360, 320 x 256) | Search, window, nearby, close by Escape and Back; T-B-1 changes scroll after Enter       | Run, Chromium and WebKit   |
| `submit-complaint` (3 tests)             | The whole form, discard question, "sent". Desktop size only                              | Run, Chromium and WebKit   |
| `followed-rejected`                      | History and "Your complaint" inside the object window                                    | Run, one browser           |
| `resolve-complaint`, `reopen-journey`    | Only through the shared file and choice parts                                            | Only if those parts change |
| `sign-in`, `admin-categories`            | Only if `.dialog` base changes                                                           | Otherwise leave out        |

No journey opens the window or sends a complaint on a phone and looks at the strip or the full-screen form. That needs runner stories at phone sizes, or one added step in a journey.

## 7. Exploratory charters

1. Explore the choice of objects on a phone with long streets, the large park and houses at the lower and side edges of the map, by click, search, link, nearby list and Back, with the page scrolled before, to discover an object that is under the window or a map left shifted after closing.
2. Explore the form with every category, similar complaints, five photos, a video, earlier files and refused files, rotating and resizing during an upload, to discover lost input, a jump of the screen or a message out of sight.
3. Explore leaving the form (Close, Back, the phone's back gesture, header link on a computer, session end, sign in again, reload) on a slow network to discover a draft lost without the question, or a second complaint.
4. Explore search on a slow and failing network, typing or scrolling while it runs, then choosing a result and coming back, to discover a page that moves under the finger or results that stay unseen.
5. Explore one window of the portal and of the admin panel and the portal's evidence and moderation forms next to pictures taken before the build, to discover changes nobody asked for.

## 8. For a person or a real phone (stay with 9e-2)

- The keyboard on the screen over the description, "Send" and the search results: `dvh` does not shrink for it on iOS.
- Address bar collapsing while a bottom window is open; swipe on the strip and at the end of the window's scroll.
- Camera and file picker from the full-screen form, also on a phone low on memory: is the draft still there.
- VoiceOver and TalkBack: title of each window, order, what is said after search and send.
