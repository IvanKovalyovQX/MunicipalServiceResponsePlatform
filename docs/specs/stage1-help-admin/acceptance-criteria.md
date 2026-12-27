# Acceptance criteria: stage1-help-admin (slice 8c-2)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-", "P-" and section numbers refer to `spec.md`, "8c-1" to the specification of `stage1-help-portal`; the texts and tables they name are part of the criterion.

## Test conditions

- A local or disposable environment with `db:seed`. Panel `http://localhost:5175`, portal `http://localhost:5174`. One browser profile per person.
- PL platform admin, PA portal admin of the seeded city "Test City", EX executor of it, G a visitor who is not signed in. PL is created with `pnpm staff:create-admin`; the others request access and are approved; all have two-step verification set up.
- The interface is `uk` unless a criterion says otherwise.
- AC-08 is a build check of the developer in a separate copy of the repository; testers do not perform it.

## Criteria

**AC-01** (P1) ← DOC-01, DOC-02, ROLE-01, D-09, D-10, D-13, P-1, P-4
- Given PL signed in to the panel, in `uk` and then in `en`
- When PL looks at the header on the cities list, on each of the five pages of "Test City" and on `/cities/00000000-0000-4000-8000-000000000000`, and chooses "Довідка" / "Help" on one of them
- Then each of these pages has the header link; it opens `/help` in the same tab, with that heading, the search field, its hint and exactly these article links by title, in this order: `complaints-view`, `staff-management`, `panel-first-steps`, `categories`, `departments`, `routes`, `settings`, `rejection-reasons`, `staff-access`, `platform-admin-setup`. The link is marked as current on `/help` and not on an article. PL's "Довідка" in the portal lists the same ten in the same order.

**AC-02** (P1) ← DOC-01, DOC-03, D-02, D-11, D-12, D-15, D-16
- Given PL on `/help` of the panel in `uk`
- When PL opens `categories`, `settings` and `platform-admin-setup`, switches to `en` on `settings`, reloads, follows "All help articles", opens `categories` and follows its related article `routes`; then opens `/help/complaints-executor` and `/help/no-such-article`
- Then each article has its address `/help/{slug}`, one `h1` with its title, its whole text with subheadings, lists, tables, commands and bold words, and no Markdown signs or front matter; the language switch and the reload keep the article; related links stay in the panel; the last two addresses show "Статтю не знайдено" / "Article not found" with the text of 8c-1 4.6 and a link to `/help`.

**AC-03** (P2) ← ROLE-01, ROLE-02, D-04, D-12, P-1, P-3, P-7
- Given G, and PA and EX
- When G opens `/help?x=1`, `/help/settings` and `/help/staff-access` in the panel, each time then signing in as PL; G opens `/sign-in?returnTo=/help/../2fa` and signs in as PL; PL signs out in another tab while an article is shown; PA and EX sign in to the panel and open `/help`, `/help/categories` and `/help/staff-access`
- Then G gets the sign-in page each time and after it `/help`, the `settings` article and the `staff-access` article; the fourth sign-in ends on the cities list; the tab with the article goes to the sign-in page; PA and EX see "Немає доступу" on all three, with no article text and no "Довідка" link; the sign-in and second-factor pages have no "Довідка" link either. By automated tests: nor has the "setup needed" page or "Page not found", and no article is shown while the session is being checked.

**AC-04** (P1) ← DOC-04, D-08, P-2, P-7
- Given PL on the five pages of "Test City", in `uk` and `en`, and on `settings` the field "Строк виконання, днів" changed from 14 to 15 and not saved
- When PL follows the help link on each page; then on `settings` chooses the header "Довідка" and returns with the browser's Back
- Then each page has one link "Довідка: {title} (відкриється в новій вкладці)" / "Help: {title} (opens in a new tab)" with the title of the article in 4.3, opening it in a new tab; after the settings link the first tab still has 15; the header link leaves without a question, and after Back the field shows 14. The cities list, the unknown city page and the help pages have no such link. By automated tests: each of the five pages has the link also while loading and on a load error; categories, departments, routes and rejection reasons also when their list is empty.

**AC-05** (P2) ← DOC-03, D-05
- Given PL on `/help` of the panel
- When PL types `набір тексту`, then `zzz`, then, after switching to `en` and clearing the field, `typing in a form`, then `panel`
- Then, while typing: `набір тексту` and `typing in a form` find only the first steps article; `zzz` shows the "nothing found" text of 8c-1 4.6 and no list; for `panel` the first result is "First steps in the admin panel"; a number of results is shown whenever there are results, and a result opens its article in the panel.

**AC-06** (P2) ← DOC-01, DOC-02, DOC-05, D-06, D-15, P-4
- Given PL in `uk` and `en`, and EX in the portal
- When PL reads `panel-first-steps` in the panel and in the portal, follows its steps in a new profile and compares the names in bold with the screens; EX opens `/help/panel-first-steps` in the portal
- Then the article has the words of 5.6 and ends with related articles `categories`, `departments`, `routes`, `settings`, `rejection-reasons`, `staff-access`; the named fields, buttons, links and pages exist under these names ("Two-step verification is needed" need not be produced; "Missing route" is seen after one route is removed); EX sees "Статтю не знайдено".

**AC-07** (P3) ← DOC-05, P-6, P-8
- Given G on `/help/staff-access` of the portal, in `uk` and `en`
- When G reads the part about the daily sign-in; and PL reads `complaints-view`, `staff-management` and `platform-admin-setup` in the panel in both languages
- Then the paragraph of 5.7 follows the one about the warning and the 12-hour limit, and the rest of the article is unchanged; the four places of 5.8 read as "New" in both languages.

**AC-08** (P2) ← DOC-05, D-02
- Given a build check, recorded in the pipeline report, in a copy of the repository where `pnpm build` has passed and a second run took the builds of `admin-panel` and `service-portal` from the cache
- When the sentence "Перевірка збірки 8204." is added to `docs/help/uk/panel-first-steps.md` only and `pnpm build` runs again
- Then neither build comes from the cache, the new output of `admin-panel` and of `service-portal` contains the sentence, and that of `citizen-web` contains neither it nor "Перші кроки в панелі адміністратора".

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, D-14
- Given PL, the panel in `uk` and in `en`, a window 360 px wide, keyboard only
- When PL goes through the header link, `/help`, a search with and without results, `panel-first-steps`, `settings`, `platform-admin-setup`, the "Article not found" page and the help link of a city page
- Then every interface text is in the chosen language; no page scrolls sideways; a wide table or command scrolls inside its own named area; every link and field works by keyboard; after a link in the same tab the focus is on the new heading; the number of results and "nothing found" are announced. By automated tests: the stories of the panel's help pages have no axe A or AA violation.
