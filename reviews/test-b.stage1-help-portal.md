# Tester B report: stage1-help-portal, round 1

Verdict: **ACCEPTED** (0 blockers, 0 majors, 0 defects in the slice)

## 1. Build and environment
HEAD 2998e18 plus the uncommitted slice; disposable copy (portal :8574, panel :8575, control page :8590); headless Chromium, one context per person; 2026-12-26. No test suites run, no product files changed. At the end: complaint-service restarted, catalog RESET.

## 2. Validation

| Workflow | Roles | Completed | Evidence |
|---|---|---|---|
| New and corrected texts against the real screens | EX, CT, PA, PL | Yes | Role articles and screens in uk and en (AC-08). PL set the deadline to 5 days: the new complaint No. 100004 is due 31 December, earlier ones stay at 9 January (14 days), as the article says. The list and the complaint show the deadline. PL removed the Road surfacing / West route: No. 100004 is under "Unrouted" for CT and PL, not in the EX list, and CT has no action buttons on it (AC-09). |
| Unfinished work through a visit to Help | PA, EX | Yes | PA rejection form (reason and comment), transfer (district East and comment), staff role dialog, access-request card (changed units) and its refusal dialog (reason text), EX return comment: all as left after Help through the menu; the help link opens a new tab and leaves the form as it was. No "leave page" prompt. |
| Help tab, then sign out or another role in the first tab | EX then PA | Yes | After sign-out the EX article tab moves to sign-in with returnTo kept, no article text left. After PA signs in in the first tab, the help tab stays on sign-in (also after reload); opening /help/complaints-executor as PA gives "not found". A public staff-access tab keeps the article, loses the menu and shows "Увійти" after sign-out. |
| Person with no access yet | guest | Yes | Sign-in and request-access help links open the public article in a new tab; typed email, name and unit kept; the "Запит отримано" page has the link too; the request then appeared for PA. |

## 3. Impact regression

| Affected workflow | Result |
|---|---|
| Sign-in and return address (toPortalPath changed) | OK: help addresses return, query dropped, foreign and traversal addresses go to "Мій профіль" |
| Menu and section access (route table moved to routes.tsx) | OK: EX, CT, PA, PL menus gain "Довідка" last; closed sections still show "Розділ недоступний" |
| Complaint list, card, take, return, transfer, rejection forms | OK: forms open and keep input; EX "Взяти в роботу" works |
| Access request: send and review | OK up to the decision (nothing approved or refused) |
| Screens with complaint-service stopped | OK: list, card, unrouted, moderation still carry the help link; the help tab opens while the service is down |

## 4. AC cross-check

| AC | Result | Evidence |
|---|---|---|
| AC-03 | PASS | EX: /help/settings, /help/complaints-view, /help/no-such-article (and /help/constructor) show "Статтю не знайдено", the 4.6 text and only the link "Усі статті довідки" to /help. Guest, signed out before each: /help, /help/complaints-executor?x=1, /help/settings ask to sign in and land on /help, /help/complaints-executor, "not found". returnTo=https://evil.example/help and /help/../2fa land on "Мій профіль". |
| AC-07 (UI part) | PASS | EX, CT, PA, PL: every screen of 4.5 that the role has (list, complaint, unknown ID, unrouted, moderation, requests, staff) has exactly one link with the title of the table's article, target=_blank, opening that article; also with complaint-service stopped. en name checked for PA: "Help: ... (opens in a new tab)". No link on "My profile", "Section not available", help pages. PA rejection form with "перевірка" and staff dialog as left (menu, and browser Back), no browser question. |
| AC-08 | PASS | Four role articles in uk and en: section text equals 5.8 and sits after "Find a complaint" / "The list" / the new list section. PA "Complaints" has Status, Priority, Category, District, Unit, Submitted from, Submitted to, Refresh, Clear filters (after a filter) and Filters (375 px) under the same names in both languages. |
| AC-09 | PASS | departments and routes in uk and en show the new sentences and not the old ones; CT and PL see the unrouted complaint, EX does not. |

## 5. Defects
None in the slice.

## 6. SPEC-ISSUEs and usability (not defects, all minor)
- U-1 (wording of 5.8, uk): the deadline section uses "строк виконання" and then "Термін видно у списку та у зверненні" for the same thing. The screens say "Термін до", the settings page "Строк виконання". A reader may think these are two different dates.
- U-2 (existing text, outside the diff: unroutedIntro in en-queue.ts / uk-queue.ts): the "Unrouted" screen tells CT and PL "Надішліть кожне в підрозділ", but they cannot send. The help link on that same screen leads to an article that says a portal administrator sends them on. Backlog candidate.
- U-3 (sign-in page behaviour, not changed by this slice as far as the diff shows): a tab left on sign-in does not notice a sign-in made in another tab, even after reload.

## 7. NOT RUN
- AC-07 "by automated tests" part (second-factor, recovery-code, password pages): proved elsewhere.
- Priority mark appearing within 15 minutes, and the list's order with priority items: the shortest deadline is 1 day.
- "Show more" (needs more than 50 complaints).
- A session ending by timeout on a help page: not waited for; sign-out was used instead.
- AC-01, 02, 04, 05, 06, NFR-01 as whole criteria (Tester A); AC-10 (build check).
