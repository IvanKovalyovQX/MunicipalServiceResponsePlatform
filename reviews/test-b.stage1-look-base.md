# Test B (validation and impact regression): stage1-look-base, round 1

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. Minors: 2.

## 1. Build and environment

- Working tree on `bc5cff7` with the uncommitted slice 10a changes; tester B's own copy (8573 residents, 8574 portal, 8575 panel, 8526 mail, 8590 control).
- Headless Chromium (Playwright browser tool), one context per person. Widths used: 320, 360, 640x400 (stand-in for 200% zoom at 1280), 1280.
- No test suites run, no sources changed, `.env` not read.
- Pictures: `reviews/acceptance-state/stage1-look-base/b/`.

## 2. Validation per journey

| # | Journey | Result | Notes (pictures) |
|---|---|---|---|
| 1 | Guest at 360: map, building, sign in from its window, back to the object, complaint with a photo; register, confirm by email; recover password | **PASS** | Returned to the same `?object=`; complaint 100003 submitted; empty, wrong-password, short-password errors readable and recoverable; typed email kept on language switch (01-21) |
| 2 | New executor: access request, approval by portal admin, password, second step, codes, portal; sign in again with a recovery code | **PASS** | Wrong/missing units and unticked "codes saved" explained; QR and codes readable in the card (30-45) |
| 3 | Executor takes, closes with evidence, rejects; portal admin moderates, opens staff dialogs; controller list; author reopens | **PASS** | Close button unavailable without evidence, with the reason shown; confirm dialogs intact; "Waiting", "In progress", "Resolved", "Rejected" and "Priority" all distinct (50-77, 96, 99) |
| 4 | Platform admin: add and disable a category, view services, routes, reasons, save settings with an error first; panel without access | **PASS** | All controls present (80-95). Editing services, routes and reasons: NOT RUN |
| 5 | Help, account, delete account, dialogs, error and retry, session ended, language switch mid-form | **PASS** | Delete removed my own test resident; stopped complaint-service gave an alert with a working retry; ended session (cookies cleared) gave the sign-in card; on the access request the role, city, unit and name survived the switch to English (100-113) |
| 6 | risk.md charters | **PARTIAL** | Headers per role at 320, 360, 640, 1280 in both languages: no sideways scroll, no link off screen. Long names, filters, greyscale/priority, forced colours dark on sign-in looked at. Real phone, Safari, password manager: NOT RUN |

The pages look like one product: same header, mark, fields, buttons, statuses and card. Old arrangements (admin city menu, staff card action column) remain as announced for 10b-10d. Nothing that was reachable or readable before was found missing. No page errors were raised in the browser.

## 3. Impact regression

| Workflow (from the diff) | Result |
|---|---|
| Every header, all roles (guest, resident, executor, controller, portal admin, platform admin on portal and panel, panel without access) | PASS, see T-B-1 for height |
| Shared select (new arrow): access request, approval, role dialog, category dialog, queue filters | PASS, see T-B-2 |
| Shared buttons incl. retry in error state, confirm dialogs, danger buttons | PASS |
| Status badges: resident list and card, staff queue, moderation, object window | PASS |
| Map with object window and report window, staff card map | PASS. An off-centre card map in one full-page picture was a capture artefact; the viewport picture is centred |

## 4. AC cross-check (only what was exercised)

| AC | Result | Evidence / limit |
|---|---|---|
| AC-01 | NOT RUN | Font sizes not measured; nothing unreadable seen |
| AC-02 | NOT RUN (partial look) | Looks consistent; heights, hover and waiting states not measured |
| AC-03 | PASS | Four statuses with word, colour and icon; priority is a flag and word without a pill. EN checked on the resident list, not on staff pages |
| AC-04 | PASS | All links, language switch and panel "Sign out" visible for each role; current page bold on tint |
| AC-05 | PASS for states reached | Sign-in, register, check email, confirm, confirmed, forgot, sent, new password, saved, access request and done, portal sign-in with "session ended", 2FA setup, codes, code entry. Panel "no access" has no card. Expired-link state, "set-up needed": NOT RUN |
| AC-06 | PASS with Google on | Order as specified; keyboard order equals visual order; Diia message under its button. Google off and late Google button: NOT RUN (no switch used) |
| AC-07 | PASS for journeys walked | Same actions and addresses; guest returns to the object; only new text seen is "або поштою / or by email" |
| AC-NFR-03 | PASS on headers and pages walked | 320 and 360, no sideways scroll. Real 200% zoom and text spacing: NOT RUN |
| AC-NFR-04 | NOT RUN (one look) | Dark forced colours on resident sign-in: edges, current page and language visible (115b) |

## 5. Defects

### T-B-1 (minor) Signed-in resident header is taller on a phone
- Workflow: any resident page after sign-in, 360 px; AC-04 still met.
- Steps: sign in as a resident, open the map at 360 px in Ukrainian.
- Actual: name, "Мої звернення", "Обліковий запис" and the language switch take four lines, 201 px (English: three lines, 157 px). At 320x568 the map page heading is pushed below the fold (picture 79).
- Before: about 165 px (uk) and 113 px (en). Measured on a replica built from the `bc5cff7` header CSS, not on the old build.
- Expected: no noticeably less of the page in sight than before. The known phone remark covers only the portal administrator.
- Suggestion: tighten icon gap or link padding so the two links share one line in uk at 360 px, or take it together with the portal administrator remark.

### T-B-2 (minor) Closed list field cuts the district off at 320 px
- Steps: controller, 320 px, "Звернення" > "Фільтри" > choose a unit.
- Actual: "Сантехнічна служба, Західн..." (picture 120). East and West differ only in the cut part when the unit name is longer. Opening the list shows the full text.
- The old select was not compared side by side; treat as a remark for 10c.

## 6. SPEC-ISSUEs and usability remarks

- No SPEC-ISSUE.
- The orchestrator's journey list names a "session warning"; I found no such feature (no text for it in the locale file). Only "session ended" exists and was checked.
- Platform administrator on the staff portal: header 245 px at 360 px in Ukrainian (portal administrator 289 px, replica of the old header 253 px). Same family as the known portal-administrator remark; include that role in the later fix.
- Not caused by this slice as far as seen: a field keeps its red error after the value is corrected, until the next submit (report form, category dialog).

## 7. NOT RUN

- WebKit/Safari (select and date fields), real phone, password manager, screen reader, real browser zoom, text spacing: not available in this session or left to the accessibility pass.
- Google switched off; Google button arriving late.
- Expired or used link screen; "set-up needed" page; unrouted queue and transfer; editing services, routes and reasons; loading states observed deliberately.
- The control page's "end sessions" reported 0 ended, so session end was produced by clearing cookies.

## 8. State left in tester B's copy

Clock back to real time, complaint-service restarted, categories, settings and reasons reset. Left: complaints 100003-100005 and the test worker `tb-worker1@example.test`; `tb-new1@example.test` was deleted through the UI.
