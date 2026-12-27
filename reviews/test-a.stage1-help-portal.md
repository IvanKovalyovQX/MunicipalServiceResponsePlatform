# Acceptance test A: stage1-help-portal, round 1

Status: COMPLETE. Verdict: **ACCEPTED** (0 blockers, 0 majors, 2 minor remarks).

## 1. Build and environment
- Disposable copy: staff portal http://localhost:8374, control page http://localhost:8390. No version or commit is shown.
- Headless browser, one context per person. Roles: PL, PA, CT, EX (seeded accounts) and G (context without cookies).
- Parts marked "By automated tests" were skipped.

## 2. Results

| AC | Result | Evidence (observed) |
|---|---|---|
| AC-01 (P1) | PASS | EX, CT, PA and PL, in `uk` and `en`: the last menu entry is "Довідка" / "Help" and opens `/help` with that `h1`, the search field, its hint and the article links by title. Sets and order: EX 2, CT 2, PA 3, PL 9, exactly as listed. The other menu entries match the arrangement. |
| AC-02 (P1) | PASS | PL opened all nine articles in `uk` and `en`. Each has its own `/help/{slug}` address, one `h1`, subheadings, lists, tables and bold as elements, and none of `#`, `**`, a pipe, `---` or `roles:`. Both commands show the placeholders as written in each language. `settings` switched to `en` in place and stayed after reload; "All help articles" led to `/help`. Related articles: `departments` to `categories` and `routes`, `categories` to `routes` and `staff-access`, `platform-admin-setup` to `staff-access`; the other six have no such heading; the links followed opened the right article. Limit: completeness of the text was judged from the rendered pages and `uk`/`en` parity of element counts; it was not compared with the source files (black-box rule). |
| AC-04 (P1) | PASS | Sign-in, request-access and the "request received" page have the link with the stated text, opening `/help/staff-access` in a new tab; typed name and email stayed in the first tab. G read the article in `uk` and `en` with no menu and no other article; "Sign in" led to `/sign-in`. With `identity-service` stopped the article was still shown (and 5 s later); the service was started again. EX sees it with the portal menu and no "Sign in" link. |
| AC-05 (P1) | PASS | Typed by keyboard. `камер` and `  КАМЕР `: only "Робота зі зверненнями"; `ім'я`: only the access article; `доступ`: both, access article first; `доступ камер`: only "Робота зі зверненнями"; `camera` (`en`): only "Working on complaints"; PA `модерац`: only "Керування зверненнями міста". The stated number matched each time, the first result opened its article, and typing sent 0 requests. |
| AC-06 (P2) | PASS | EX: `модерац` and `zzz` show only the "nothing found" text; three spaces show both articles without a number; `камер` stayed after switching to `en`, with the English "nothing found" text; after Complaints and back to Help the field was empty. The address stayed `/help`; 0 requests caused by typing. |
| AC-NFR-01 (P2) | PASS | 360 px, `uk` and `en`, keyboard. Page width 360/360 on `/help`, search with and without results, all nine articles, not-found, public article and the Complaints and Staff screens. Every scrolling area in `settings` and `platform-admin-setup` (two each) is reached by Tab, has a visible focus outline, a name "Таблиця: / Table:" or "Команда: / Command:" plus the heading, and scrolls to its end with the arrow keys. Menu, article links, back links, language switch, search field and working-screen help links work by keyboard. Focus lands on the new `h1` after following article, related, back and "Sign in" links. Result number and "nothing found" are inside a status region (accessibility tree). Interface texts seen are in the chosen language and equal spec 4.6. Screenshots: `reviews/acceptance-state/stage1-help-portal/`. |

## 3. Defects
No blockers or majors. Minor remarks from the two free checks and the narrow-window pass (none fails a criterion):

| ID | Linked | Remark | Severity |
|---|---|---|---|
| R1 | AC-NFR-01 | At 360 px, short two-column tables (for example "Ваша роль / Що ви бачите" in `complaints-view`) are 544 px wide in a 326 px area, like the large tables, so they need sideways scrolling inside their area. Expected: a small table fits the screen. Actual: part of the second column is off screen until scrolled. | minor |
| R2 | free check 2 | An employee without a phone can get there: "Sign in" has the help link, and `staff-access` has the section "Якщо ви втратили телефон". The link is named after getting access, not after sign-in trouble, and at 360 x 640 the section starts about 1890 px down a 2534 px page (about three screens), with no contents list. | minor |

## Free check 1: finding things without the articles' wording (EX, `uk`)
- Found: `відхилити`, `закрити звернення`, `передати` and `фото` lead to the complaints article; `пароль` and `сеанс` to the access article; `телефон` to both.
- `забув пароль` finds nothing, because the article says "забули пароль". This follows the specified matching (D-05, no word endings), and the message advises a shorter part; `пароль` alone works. Not a defect.

## 4. SPEC-ISSUEs
None.

## 5. NOT RUN
None of the assigned AC-IDs. AC-03 and AC-07 to AC-10 were not assigned.

## Data left in the copy
One pending access request for `new-a@example.test` (Controller, Test City). `identity-service` is running again. Account languages were set back to `uk`.
