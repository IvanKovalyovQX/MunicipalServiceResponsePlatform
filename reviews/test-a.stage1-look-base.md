# Acceptance test A (black box): stage1-look-base, round 1

**Verdict: REJECTED.** Blockers: 0. Majors: 1 (D1, AC-NFR-04). Minors: 0.

## 1. Environment

- Tester A disposable copy: residents `http://localhost:8373`, staff portal `:8374`, admin panel `:8375`, mail `:8326`, control `:8390`. The applications are served by a development server, not a production build. No version or commit is shown in the UI.
- Chromium, headless. 360 and 1280 px; 320 px (text spacing) and 640 px (equivalent of 200% on 1280). `uk` and `en`.
- Roles: guest, residents (r1 uk, r2 en, r3), executor, controller, portal administrator, platform administrator (portal and panel), signed-in person without panel access, one staff account created through "request access".
- Evidence pictures: `reviews/acceptance-state/stage1-look-base/a/` (file names below are relative to it).

## 2. Results

| AC | Priority | Result | Evidence |
| --- | --- | --- | --- |
| AC-03 | P1 | PASS | Waiting `#7a4a00` on `#fdf0d5` with a clock, In progress `#1c4b9c` on `#e4edfc` with a tool, Resolved `#1b6238` on `#e0f3e6` with a tick, Rejected `#9b2c1c` on `#fbe7e3` with a cross; word always present; pill 14 px bold, 16 px icon, `aria-hidden`. Same on resident list and card and staff list and card, uk and en. Priority is red text with a flag, no pill, no background (staff; made by moving the clock past the deadline). `res-mycomplaints-r1-360.png`, `portal-list-priority-360-uk.png`, `-en.png`. See S1. |
| AC-04 | P1 | PASS | Header contents per role match the role: resident anonymous (Sign in) and signed in (My complaints, Account); executor (profile, Complaints, Help); controller (+ Unrouted); portal administrator (7 links); platform administrator (6, no Moderation); panel before sign-in (name, language), administrator (Help, language, Sign out), without access (language, Sign out). Map-pin mark and full name everywhere, on the map too. No menu, nothing covered or cut at 360 and 1280. Current page and chosen language: bold and tint. Icons only on the mark and residents' links. Sign out on account page and My profile. `hdr-*.png`, `res-map-r1-360.png`. |
| AC-07 | P1 | PASS | Done on screen: map, search, object window, guest "Submit" then sign-in returning to the same object and report view, report with validation and photo (complaint 100009), resident list, card, reopen, account, delete-account dialog (cancelled), sign out; staff take, return, transfer dialog, reject with confirm, close with photo and confirm, moderation decision, access approval, two-step reset; panel category form and errors, disable and enable, settings save; help and public help article. No computed colour of the old palette on 23 signed-in pages (map drawing excluded); the only new text seen is "або поштою / or by email". Limit: no run of `bc5cff7` to compare addresses and texts with, and edit actions on departments, routes and reasons and "follow" were not exercised. |
| AC-NFR-02 | P1 | PASS (keyboard, names, focus); screen reader speech NOT RUN (human) | Tab order follows the screen on the headers and on sign-in, register, forgot password, check email, access request, two-step set-up, recovery codes, code, set-up needed; every stop had a solid outline, none cut or covered (360 and 1280). In-app navigation puts focus on the `h1`. Header and card icons `aria-hidden`; hint and error are in the field's description; status is read as its word. |
| AC-NFR-03 | P1 | PASS | 204 checks (anonymous and signed-in pages of all three apps, uk and en, 360, 640, 1280) and `/requests`: no sideways scroll, nothing outside the window, clipped or covered. Headers and pre-sign-in pages at 320 px with the text spacing values: nothing cut (the two "covered" hits on access request were the header scrolled out of view after submit). Header links opened their pages by keyboard. `spacing320-*.png`. Real browser zoom was not used; 640 px stands for it. |
| AC-01 | P2 | PASS | `h1` 24 px at 360 and 28 px at 1280 on normal and card pages; map panel `h1` 22 px; fields and body 16 px; hints and notes 15 px; status words 14 px; nothing under 14 px; set-up key 16 px, recovery codes 18 px. |
| AC-02 | P2 | PASS in Chromium; Safari's engine NOT RUN | Buttons and fields 44 px (textarea taller), radius 10 px, same styles in the three apps. Main white on `rgb(11,92,102)`, hover `rgb(8,68,76)`; secondary dark on white with `rgb(111,131,138)` border, hover tint; dangerous white on `rgb(155,44,28)`, hover `rgb(124,35,22)`; focus 3 px frame at 2 px. Waiting: opacity 0.6, progress cursor, focus stays, one request after repeated presses. Unavailable: 0.6, not-allowed, focus stays, no hover change, reason on page. Field error: red 1 px border plus 1 px inset shadow (2 px) and bold red message. File picker is a secondary button with the frame around it. |
| AC-05 | P2 | PASS for the states reached | One card, 440 px at 1280 (32 px inner) and 328 px at 360 (20 px inner), radius 14 px; stand-alone links 44 px or more; loading, unknown-address, no-access and public help pages have no card (loading states of card pages themselves stay in the card). States reached: residents sign-in (field errors, unconfirmed with resend link, Google failed, too many attempts, Diia), register (empty, errors, server error, waiting), check email (with and without address, sent again, error), confirm (form, wrong password, done, no link), forgot (form, error, sent), new password (form, error, done, no link, used link), portal sign-in (errors, refused, expired, step expired), access request (loading, load error, form, errors, units unavailable with button unavailable, done), two-step set-up (loading, form, copied, wrong code), recovery codes (form, checkbox error, copied), code (app, recovery, wrong), panel sign-in (errors, expired), set-up needed. Not reached: see section 5. |
| AC-06 | P2 | PASS | Google on: exact order of the criterion in uk and en. Google off (response rewritten): no button, no divider, email first. Diia message directly under its button. Providers response held back while typing: text and focus stayed after the button appeared. `res-signin-*.png`, `res-diia-360-uk.png`. |
| AC-NFR-04 | P2 | **FAIL** | Emulated forced colours, dark and light: buttons, fields, badges and card have edges; current page and language are bold; list arrow visible; focus frame whole; QR code stays black on white. The chosen tab is not told apart: D1. `fcv-*.png`, `tabs-object-light-3x.png`. |
| AC-NFR-05 | P2 | PASS (origin part); size and dependencies not this tester's | Recorded requests: documents, scripts and fetches from the application's own port; fetch and image from `localhost:9000` (file storage of the stack). No font, icon, style or script from another site. Development server, not a built bundle. |
| AC-NFR-01 | P1 | not assigned | Automated. |

## 3. Defects

### D1 (major), AC-NFR-04: in forced colours every tab has the same underline

Steps:
1. Turn on forced colours (light or dark).
2. Residents' site: open a building's object window, for example West District, `вулиця Центральна, 6`.
3. Look at the tabs "Історія об'єкта" and "Мої звернення".

Expected: the chosen tab differs from the others; tabs keep their underline as the mark of the choice.

Actual: both tabs show an identical solid 3 px underline (the unchosen tab's transparent border is painted). The only difference left is font weight 700 against 600, which is hard to see. In normal colours only the chosen tab is underlined. Computed: chosen `w=700`, unchosen `w=600`, both `border-bottom 3px solid` in the same system colour. Pictures: `tabs-object-light-3x.png`, `tabs-object-dark.png`, `tabs-object-none.png`.

Note for the decision: the two weights do differ, so a literal reading of "differ" could pass it. I fail it because a person sees two underlined tabs and cannot reasonably tell which is chosen.

## 4. SPEC-ISSUEs and observations

- **S1, AC-03.** The criterion has a resident and an executor looking at complaints with "Priority" among them. The resident's list and card show no Priority mark at all, the staff pages do. I read this as existing behaviour (the look slice does not change what residents see), but the criterion's wording allows the other reading.
- **S2, AC-NFR-04.** "A tabbed admin page": I found no tab control on the admin panel or portal pages I opened. The city sections in the panel are a vertical list of links, chosen one bold (700 against 400), with no underline in either colour mode. The tab control I could test is in the residents' object window (D1). Please say which page the criterion means.
- Known and not reported as defects: the portal administrator's header takes several lines on a phone; later-slice pages keep the old arrangement.

## 5. NOT RUN

- AC-02: Safari's engine (WebKit is not available to this browser tool).
- AC-05 states: portal "codes lost" notice, residents' "sign in again to delete" notice (needs a Google account), "Google address not confirmed" as a separate text (I could only raise the general Google failure), "units not available" for a city with no units as opposed to a load error.
- AC-07: comparison with the old build; department, route and reason edits; follow.
- AC-NFR-02: screen reader speech (human check).
- AC-NFR-03: real browser zoom (640 px viewport used instead).
- AC-NFR-04: a real Windows contrast theme (emulation only). Full-page screenshots drop the emulation in this tool, so only the `fcv-*`, `fc-*-signin*`, `tabs-object-*` pictures are valid; ignore `fc-*`/`fc2-*`/`fc3-*` of tall pages.
- AC-NFR-05: size growth and new dependencies (proven elsewhere).

## 6. Data left in the disposable copy

Complaints 100003 to 100009 and changes to 100002; accounts `ta-new1`, `ta-new3`, `ta-staff1` (two-step set-up reset and redone once). Sessions of some staff were ended. The clock is back to real time; categories and settings are as before.

---

# Round 2: recheck of D1 only

**D1: fixed. AC-NFR-04: PASS** (for the recheck scope; the other parts of the criterion were passed in round 1 and were not repeated). Blockers: 0. Majors: 0. This replaces the round 1 verdict: **ACCEPTED**.

## Environment

Residents `http://localhost:8373`, repaired copy, browser cache cleared and disabled. Signed-in resident r1. Object window of `вулиця Центральна, 6` (West District). Chromium, forced colours emulated, visible-window pictures only.

## Checks

Matrix: forced colours dark and light, `uk` and `en`, 360 and 1280 px (8 combinations), plus the 4 combinations without forced colours.

| Check | Result | Observed |
| --- | --- | --- |
| Forced colours: only the chosen tab has a visible line | PASS (8/8) | The chosen tab has a thick 3 px line. The unchosen tab's 3 px border is painted in the background colour (black in dark, white in light) and cannot be seen. |
| Line moves to the other tab when it is chosen | PASS (8/8) | By click and by ArrowRight. |
| Keyboard focus on a tab shows a whole frame | PASS (8/8) | Reached with Tab, moved with ArrowRight; 3 px solid frame, all four sides visible on both tabs, nothing cut. |
| Without forced colours, tabs as before | PASS (4/4) | Line under the chosen tab only (`rgb(11,92,102)`, unchosen transparent); both tabs on one line at 1280 px (same top, 295 px), and also at 360 px. |

A thin 1 px rule runs under the whole tab row in all modes. It is the row's baseline, not a mark on a tab, and does not hide which tab is chosen.

## Pictures (in `reviews/acceptance-state/stage1-look-base/a/`)

- Contact sheets of the tab area: `r2-sheet-fc-dark.png`, `r2-sheet-fc-light.png`, `r2-sheet-normal.png`.
- Visible window, one per state: `r2-{fc-dark,fc-light,normal}-{uk,en}-{360,1280}-{tab1,tab2}.png`, and `-focus1.png`, `-focus2.png` for the forced-colour modes.

## Not run

Real Windows contrast theme (emulation only). S2 (which "tabbed admin page" the criterion means) is still open for the human; it does not change this verdict.
