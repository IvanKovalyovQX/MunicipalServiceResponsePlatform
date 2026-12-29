# Business analysis: stage1-look-residents (slice 10b)

Verdict: **MINOR QUESTIONS**. 10b is too large for 12 criteria and must be cut. The first slice (10b-1) can start after decisions 1 to 3.

## 1. Inputs reviewed

- `brief.md`, `REQUIREMENTS.md`, `SLICES.md`, `PROJECT-SPECIFICATION.md` (sections 3.6, 9, 9.1, 11), `proposal.html` (markup; not viewed as pictures).
- Locked criteria: stage1-map-objects and stage1-look-base in full; stage1-complaints part B; stage1-moderation and stage1-media only where they touch residents' screens.
- `reviews/backlog.stage1-look-base.md`; help texts, searched for "resident".
- Code: `apps/citizen-web/src` (header, map page, panels, object window, form, complaint pages, reopening, account), `packages/ui/src` (dialog, header, page, `objects/`, `complaints/`), the `OwnComplaint` contract.
- Header heights: measured in Chromium and WebKit on a small copy of the header that uses the real style files. It gives the known 201 px. The running application was not opened.

Not inspected: other analyses of this slug, `reviews/acceptance-state`, services, email templates, and whether today's e2e tests would survive the new layout.

**Short names below:** MO = stage1-map-objects, CO = stage1-complaints, MOD = stage1-moderation, LB = stage1-look-base.

## 2. What must not be lost

| Page | What a resident can do or see today | States | Source |
|---|---|---|---|
| Header, every page | Go to the first page by the name; "My complaints" and "Account", or "Sign in" that returns here; switch language | guest, signed in, current page | LB AC-04, AUTH-05 |
| City map | Choose a district on the map or in the list; search; choose another city when there are several; read the OpenStreetMap credit | loading, error, no city; map failed while search and list still work | MAP-01, 02, 06 to 09; MO AC-38 to 40, AC-49 |
| District map | Go back to the city; click an object; zoom; search; read the legend; choose another city | as above, unknown address | MAP-02 to 05, 08; MO AC-39, AC-41 |
| Search | Start with Enter or the button; "Show more"; try again; results name type and district | too short, too long, loading, nothing found, error | MAP-06; MO AC-21 to 33 |
| Street | See all its sections highlighted and listed; open one; come back to the list | loading, error | MO AC-29 |
| Object window | Title, detail, type, district; close by button, Escape or Back; sign in; submit; two tabs; show evidence; "Show more"; own complaints marked; nearby objects | loading, error, not found, no longer on the map (tabs stay, no submitting), guest, empty | MAP-04, MAP-07, CMP-01, HIS-01 to 05; MO AC-09 to 15, AC-34 to 37; CO AC-58, 59; MOD AC-53 |
| Complaint form | Category with examples; similar complaints with joining and leaving; text with counter; files with limits, progress, retry, removal; earlier files; send; close | field errors, file refused or failed, daily limit, service down, category switched off, session ended, discard question, reload warning, sent with number | CMP-02 to 11; CO AC-60 to 69 |
| "My complaints" | All own ones with number, category, object, status, dates, rejection reason, failed-files note; "Show more" | guest, empty, loading, error | HIS-06; CO AC-70 |
| Own complaint | Facts, link to the object, text, files, evidence and comment, earlier evidence, "not public" marks, rejection reason and comment, reopening with its end | four statuses, reopening possible or over, form, sending, uncertain result, files unavailable, not found | HIS-06, LIF-09, PRV-04; MOD AC-49 to 51 |
| Public complaint | Facts, evidence, earlier evidence, notes on what is not shown; join, leave; link to the own page or to sign-in | guest, author, subscriber, not found | PRV-01, 02, 06; CO AC-71; MOD AC-47 |
| Followed, rejected | Status, category, both dates, reason, warning, "Unsubscribe"; nothing else | error on leaving; a guest is told to sign in | HIS-07; MOD AC-52 |
| Account | Email, status, sign out, delete with a question | errors, deleted | PRV-07; CO AC-72 |
| Unknown address | Message under the header | no level 1 heading today (N-4) | NFR-03 |

## 3. Conflicts and gaps

| ID | Severity | What collides | Evidence | Proposed handling |
|---|---|---|---|---|
| C-1 | High | The proposal hides the phone's links behind a menu icon. LB AC-04 (locked): all links are seen, none is hidden in a menu | `proposal.html` screen 6 | Decision 1. The recommended option keeps AC-04 |
| C-2 | High | The proposal's "Course of work" gives a time for "taken into work". The resident's data has no such time, and none for a rejection. The brief forbids data changes | `api.yaml`, `OwnComplaint`, `ComplaintRejection` | Decision 5 |
| C-3 | High | A panel floating over the map can cover the chosen object. MO AC-08, AC-10 and AC-21 want it visible. Today the map stands beside the panel and centres objects in its whole area | `map-screen.module.css`; `district-map.tsx:63` | Draft AC-02 and AC-05: centre in the part that is free |
| C-4 | High | Phone: after the window closes the object must be visible (MO AC-08), but focus must return to the chosen search result (MO AC-34). A lowered panel hides that result | `reveal-focus.ts` already treats keyboard and touch differently | Same rule: after a tap the panel is lowered, after the keyboard it stays raised |
| C-5 | Medium | The proposal's panel has no way back to the city, district list, city list, street sections or legend | MAP-07, MAP-08; MO AC-29, 39, 41, 49 | All stay in the panel |
| C-6 | Medium | The proposal's search has only a placeholder. LB AC-02 (locked): every field has a visible label | `proposal.html` screens 1 and 6 | The label stays |
| C-7 | Medium | The proposal lists active complaints before a resolved one, renames the tabs and makes "Nearby" a third one | HIS-02, CMP-01, MAP-07 | Requirements win. The brief settles the tabs, but not the order |
| C-8 | Medium | "What was done" replaces the approved text "Evidence", and headings like "Complaint No. 100001" may change. CO AC-73 (locked) fixes the texts of step 5 | CO `spec.md` 4.11; `complaint-view.tsx` | Decision 4; new texts are named in the criteria of 10b-3 |
| C-9 | Medium | The proposal's form leaves out similar complaints, earlier files, limits, counter and file states | CMP-03, 05, 06, 11; CO AC-62, 68, 69 | All stay; 10b-2 |
| C-10 | Low | The map panel's heading is 24 px in the proposal; LB AC-01 (locked) keeps 22 px | `proposal.html` screen 1 | 22 px stays |

**Gaps in the brief**

- It does not say how the phone panel is moved. Dragging alone would fail WCAG 2.2 (2.5.7), so a button is needed.
- It does not say what happens in a low window: a phone on its side, or 200% zoom. A fixed panel would leave no map.
- "Large rows" for categories: the admin decides how many there are. Today the list scrolls inside a box 20rem high. To settle in 10b-2.
- "Level of leading product companies" cannot be tested. The human judges the look on before/after pages, as in 10a.

**Lower priority**

- `SLICES.md` gives 10b the requirement "OBJ", which does not exist. The IDs are MAP, CMP, HIS, LIF-09, PRV, NFR.
- MO AC-09 (no tabs in the window) was replaced by step 5 (CO AC-58). It is not a conflict.
- CO AC-66 names a header link while the form is open. The window covers the header, as the specification already records.
- The proposal's menu item "Map" and the length of a video are not taken over.

## 4. Task against specification and code

- **New, not in the project specification:** a floating panel, a phone panel with two positions, the order of the complaint page, a course of the complaint. After acceptance section 9.1 changes for the header and section 3.6 for the pages.
- **Overlap:** every function exists already, except the course of the complaint. The rest is arrangement; nothing should be built twice.
- **Drift:** none found in the sections read. Section 9.1 records the tall header and the missing heading correctly.
- **Help:** no article was found that describes residents' screens, so none changes in 10b.

## 5. Decisions for the human

| # | Question | Options | Recommended |
|---|---|---|---|
| 1 | Phone header | **A.** Two lines: name and language, then both links as words, without their small icons. 111 px instead of 201 at 360 px, Ukrainian. **B.** One line with a menu button: about 65 px, but the links are hidden and an approved rule must change. **C.** One line with icons only: the name does not fit beside them, and icons alone are harder to understand | **A.** Nothing is hidden, no approved rule changes |
| 2 | Map and panel on a phone | **A.** Panel from below with two positions, moved by a button: low shows heading and search, high shows the lists. **B.** As today, map above and the rest below by scrolling, only with search first. **C.** Panel moved by dragging, as in map apps, plus the button | **A.** Map and search are in sight together, and it works for everybody. Costs one button with two new texts. Dragging can come later |
| 3 | How to cut 10b | **A.** Three slices (section 6). **B.** Four, with the form on its own. **C.** One slice with more than 12 criteria | **A.** If 10b-2 exceeds 12 criteria, the form becomes its own slice |
| 4 | Order on the complaint page | **A.** Resolved: what was done, reopening, what was reported, course, earlier evidence. Rejected: reason first. Waiting or in progress: what was reported, then course. **B.** As in the proposal: reopening last on a phone. **C.** As today | **A.** Reopening has a time limit and should not be at the bottom. "Evidence" becomes "What was done" on residents' complaint pages |
| 5 | Course of the complaint | **A.** Only the dates known today: submitted, resolved, reopened. "In progress" and "Rejected" without a date. **B.** Add the missing times: the service and its contract change, as a slice of its own. **C.** No course | **A.** True and needs no new data |
| 6 | Object window on a phone | **A.** From below at full width, with a strip of the map above that shows the object. **B.** Full screen. **C.** As today, a box in the middle | **A** for the object, **B** for the complaint form, which needs the room. Both stay modal (MAP-04) |
| 7 | Help and account pages | **A.** Residents' account page into 10b-3; portal help and "My profile" into 10c; panel help into 10d. **B.** A slice of their own after 10d. **C.** Leave as they are | **A.** Each page changes with its application. Residents have no help pages, and DOC-01 asks for none |

Decisions 1 to 3 are needed now. 4 to 7 can wait for their slices, but agreeing now avoids another stop.

## 6. Proposed cut

| Slice | Contains | Remarks from 10a | Result the human can accept |
|---|---|---|---|
| **10b-1** Header and map | Phone header on all residents' pages; city, district and street view; search, lists, legend, cities; map errors; unknown address | T-B-1, N-2, N-4, CR-2, CR-3, CR-6 | The first screen looks finished on computer and phone |
| **10b-2** Object window and form | Window in all states, tabs, complaints as cards, nearby; form in all states, similar complaints, files, discard question, success | N-3 | From the map to a sent complaint |
| **10b-3** Complaint pages and account | "My complaints", own, public and followed complaint, reopening, earlier evidence, account, account deleted | none | Following a complaint to its end |

Order: the header comes first because every page has it. Until 10b-2 and 10b-3 are accepted, their pages keep today's layout and must keep working (draft AC-08). CR-2, CR-3 and CR-6 are repairs of the checks; they belong in the test plan, not in criteria.

## 7. Draft criteria for 10b-1

They assume decisions 1A, 2A and 3A. "Phone" means a window narrower than 768 px, "computer" 768 px or wider. Pixel limits marked * are proposals to be confirmed by a first build.

**AC-01** (P1) Phone header ← NFR-01, NFR-02, LB AC-04
- Given a guest and a signed-in resident, in Ukrainian and English
- When any residents' page is open at 360 and 390 px
- Then the header has two lines and is at most 115 px high: the mark, full name and language switch, then "Sign in", or "My complaints" and "Account" as words; nothing is in a menu; the current page and language are marked as today; every link and button is at least 44 px high

**AC-02** (P1) Map page on a computer ← MAP-01, MAP-02, MAP-04, MAP-09
- Given a city and a district at 1280 x 800 and 768 x 1024
- When the page opens, and when an object or street is chosen by search or link
- Then the map fills the area under the header and the panel floats on it with a visible edge; the district, object or street is shown whole in the part that the panel and object window leave free; the zoom buttons and the OpenStreetMap credit are not covered; the map can be dragged, zoomed and clicked everywhere outside the panel

**AC-03** (P1) First sight on a phone ← MAP-01, MAP-06, MAP-09, NFR-02
- Given the city page and a district page at 360 x 740, in Ukrainian, signed in
- When the page opens
- Then without scrolling one sees the header, at least 320 px* of map height with district or object shapes, the zoom buttons, the credit, the page heading, and the search field with its visible label and button

**AC-04** (P1) Raising and lowering the panel ← MAP-07, NFR-02, NFR-03
- Given the page of AC-03
- When the panel's button is tapped or pressed by keyboard, and pressed again
- Then the panel rises and its whole content can be reached by scrolling inside it, with at least 100 px* of the map still in sight; then it goes back; the button says what it will do; no dragging is needed; typed text, results and the map view stay

**AC-05** (P1) From search to object ← MAP-04, MAP-06, MAP-07, AUTH-05
- Given results for "центральна 4" on a phone and on a computer
- When a result is chosen and its window is closed, once by tap or click and once by keyboard
- Then results raise the phone panel; the window opens as today; after closing by tap or click the highlighted object is in sight; after the keyboard the focus is on the chosen result, in sight; Back, reload and signing in from the window lead to the same places as today

**AC-06** (P1) Nothing missing in the panel ← MAP-03, MAP-07, MAP-08
- Given one published city, then two
- When the city page, a district page and a street with several sections are opened
- Then the panel has: on the city page the hint, search and district list; on a district page the way back to the city, search and legend; for a street its sections, each opening its window; with two cities also the city list with the current one marked, with one city no such list

**AC-07** (P2) Loading, errors, unknown address ← NFR-03, MAP-07
- Given slow or failing city data, a map that cannot be opened, no published city, a search that fails or finds nothing, and an unknown address
- When the page is opened
- Then each shows the message and any "Try again" button that it has today, not covered by the panel; without the map, search, lists and object window still work; the unknown-address page has a level 1 heading that names the problem

**AC-08** (P1) Everything else as before ← CMP-01, HIS-06, NFR-01
- Given the object window, complaint form, complaint pages, account and sign-in pages, and the staff portal and admin panel
- When the same actions are done as before this slice
- Then all controls, addresses and results are the same; the only new texts are those of the panel's button and the heading of the unknown-address page, in both languages; the headers of portal and panel, the map drawing and its colours are unchanged

**AC-NFR-01** (P1) Contrast and forced colours ← NFR-03
- Given the header and map page, with the panel over light and dark parts of the map
- When colours are measured, and when forced colours are on, dark and light
- Then text is at least 4.5:1; field and button borders, meaningful icons, the focus frame and the panel's edge against the map are at least 3:1; in forced colours the panel, its button and the search field keep a visible edge, and the current page, city and language differ from the others

**AC-NFR-02** (P1) Keyboard and screen reader ← NFR-03, MAP-07
- Given the header and map page in both languages
- When only the keyboard is used, and the names and announcements given to a screen reader are read
- Then every visible control is reached in the order seen; focus is never in a hidden part of the panel, and its frame is whole, also in a window 360 x 480; the panel's button has a name and tells whether the panel is raised; new page headings, result counts, "nothing found" and errors are announced as today

**AC-NFR-03** (P1) Narrow, zoomed and low windows ← NFR-02, NFR-03
- Given both languages and the longest names in the test data
- When the header and map page are shown at 320 x 568, 360 x 640, on a phone on its side (740 x 360), at 1280 px with 200% zoom, and at 320 px with the larger text spacing of LB AC-NFR-03
- Then nothing scrolls sideways, no text or control is cut off or covered; where the height is under 500 px* the map and panel stand one under the other and the page scrolls

**AC-NFR-04** (P2) Weight and speed ← NFR-05
- Given a production build, compared with commit `9729226`
- When sizes are compared, requests recorded, and the ten Kyiv districts measured as in `SPEED.md`
- Then compressed JavaScript plus CSS of the residents' application has grown by at most 10 kB, nothing new is loaded from another site, no runtime dependency is added, and every district stays at 3.0 s or less (middle of five)

A real screen reader, a real phone and real Safari stay with 9e-2, as agreed for 10a.
