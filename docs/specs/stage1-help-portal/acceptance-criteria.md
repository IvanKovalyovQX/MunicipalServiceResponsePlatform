# Acceptance criteria: stage1-help-portal (slice 8c-1)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- A local or disposable environment with `db:seed`. Portal `http://localhost:5174`. One browser profile per person.
- EX executor, CT controller, PA portal admin (all of the seeded city "Test City"), PL platform admin, G a visitor who is not signed in. PL is created with `pnpm staff:create-admin`; the others request access and are approved.
- "A complaint" is any complaint that the person may see; submit one as a resident if there is none. EX sees one only in their own unit.
- The interface is `uk` unless a criterion says otherwise. Article titles and their order are the table in 4.1.
- AC-10 is a build check of the developer in a separate copy of the repository; testers do not perform it.

## Criteria

**AC-01** (P1) ← DOC-01, DOC-02, ROLE-01, D-03, D-09, D-10, D-13
- Given EX, CT, PA and PL, each signed in, in `uk` and then in `en`
- When each looks at the menu and chooses its last entry
- Then the last entry is "Довідка" / "Help", the page is `/help` with that heading, the search field, its hint and these article links by title, in this order and no others: EX `complaints-executor`, `staff-access`; CT `complaints-view`, `staff-access`; PA `complaints-portal-admin`, `staff-management`, `staff-access`; PL `complaints-view`, `staff-management`, `categories`, `departments`, `routes`, `settings`, `rejection-reasons`, `staff-access`, `platform-admin-setup`. The other menu entries are the same as before.

**AC-02** (P1) ← DOC-01, DOC-03, D-02, D-11, D-12, D-15, D-16
- Given PL on `/help` in `uk`
- When PL opens each of the nine articles, switches to `en` on `settings`, reloads, follows "All help articles", and on `departments` and `categories` follows the related articles
- Then each article has its own address `/help/{slug}`, exactly one `h1` with its title, and its whole text: subheadings, lists and tables as such, bold words bold; no `#`, `**` or `|` markup, `---` or `roles:` is visible; `platform-admin-setup` shows both commands with `<адреса>` and `<ім’я>` in `uk`, `<address>` and `<name>` in `en`, as written; `settings` in `en` is the same article in English and the reload stays on it; `departments` ends with "Related articles" (in `uk` "Пов’язані статті") linking `categories` and `routes`, `categories` linking `routes` and `staff-access`, `platform-admin-setup` linking `staff-access`; an article without related ones has no such heading.

**AC-03** (P2) ← DOC-02, D-03, D-12
- Given EX signed in, and G
- When EX opens `/help/settings`, `/help/complaints-view` and `/help/no-such-article`; G opens `/help`, `/help/complaints-executor?x=1` and `/help/settings`, each time then signing in as EX; and G opens `/sign-in?returnTo=https://evil.example/help` and `/sign-in?returnTo=/help/../2fa` and signs in as EX
- Then each of EX's three addresses shows "Статтю не знайдено", the text of 4.6 and the link "Усі статті довідки" to `/help`, with no title or text of another role's article; G is asked to sign in and afterwards lands on `/help`, on `/help/complaints-executor`, and on "not found" for `settings`; the last two sign-ins end on "My profile".

**AC-04** (P1) ← DOC-01, DOC-04, D-04, D-08
- Given G with an empty browser profile
- When G follows the help link on "Sign in"; on "Request access" types a name and an email, follows the help link, and later sends the request; in the new tab switches to `en` and follows "Sign in"; opens `/help/staff-access` directly, also while `identity-service` is stopped; and EX, signed in, opens the same address
- Then each link reads "Довідка: Як отримати доступ до порталу працівників (відкриється в новій вкладці)" and opens `/help/staff-access` in a new tab, the typed name and email staying in the first one; the page after sending has the same link; G reads the whole article without signing in, with no menu and no other article, in `uk` and `en`, and "Sign in" leads to the sign-in page; the article is shown with `identity-service` stopped too; EX sees it with the portal menu and no "Sign in" link. By automated tests: the article is also shown while the session is being checked, and stays, without the menu and with "Sign in", when the session of a signed-in person ends on it.

**AC-05** (P1) ← DOC-03, DOC-02, D-05
- Given EX on `/help` and PA on `/help`
- When EX types in turn `камер`, `  КАМЕР `, `ім'я` (with the ASCII apostrophe), `доступ`, `доступ камер`, and after switching to `en` types `camera`; and PA types `модерац`
- Then, while typing and without a button: `камер` and `КАМЕР` find only "Робота зі зверненнями"; `ім'я` only "Як отримати доступ до порталу працівників"; `доступ` finds both of EX's articles, "Як отримати доступ до порталу працівників" first because its title matches; `доступ камер` only "Робота зі зверненнями"; `camera` only "Working on complaints"; PA's `модерац` only "Керування зверненнями міста". Each time "Знайдено статей: N" / "Articles found: N" states the number shown, and a result opens its article.

**AC-06** (P2) ← DOC-03, DOC-02, D-03, D-05
- Given EX on `/help` in `uk`
- When EX types `модерац`, then `zzz`, then only three spaces, then `камер`, switches to `en`, opens another page and returns to "Help"
- Then `модерац` and `zzz` show only "Нічого не знайдено. Спробуйте коротшу частину слова, наприклад без закінчення." and no article, although articles of other roles contain `модерац`; three spaces show the two articles of EX without a number; after the switch `камер` stays in the field and the "nothing found" text is in English; after returning the field is empty. The address stays `/help` and no request leaves the browser because of typing.

**AC-07** (P2) ← DOC-04, ROLE-01, D-08
- Given EX, CT, PA and PL, with a complaint; PA with the rejection form of an `OPEN` complaint open and the comment "перевірка" typed; and PA with a staff dialog open on "Staff" and something typed or chosen in it
- When each opens the screens of the table in 4.5 that their role has, also an unknown complaint ID and "Complaints" while `complaint-service` is stopped, and follows each link; PA follows it with the form open, and then opens "Help" from the menu in the same tab, reads two articles and returns to the complaint; the same from "Staff" with its dialog, going back through links, the menu or the browser's Back
- Then every such screen shows one link "Довідка: {title} (відкриється в новій вкладці)" (`en`: "Help: {title} (opens in a new tab)") with the title of the article that the table names for this role, also in the empty, error and "not available" states; it opens that article in a new tab; PA's form and "перевірка" are unchanged in the first tab, and the form and the dialog are as left after the visit to "Help" in the same tab, without a question of the browser about leaving; "My profile", "Section not available" and the help pages have no such link. By automated tests: neither have the second-factor, recovery-code and password pages.

**AC-08** (P2) ← DOC-01, DOC-05, SLA-01, SLA-02, SLA-03, SLA-04, SLA-05, D-06
- Given EX, CT, PA and PL on the complaint article of their role (`complaints-executor`, `complaints-view`, `complaints-portal-admin`, `complaints-view`), in `uk` and `en`
- When each reads it, and PA compares the list section with "Complaints"
- Then each article has the section "Строк і пріоритет" / "Deadline and priority" with the words of 5.8; `complaints-portal-admin` also has "Список звернень" / "The list of complaints" with the words of 5.8, and the filters and buttons it names in bold exist on PA's "Complaints" page under those names in the same language ("Clear filters" appears once a filter is set; "Show more" needs more than 50 complaints and need not be seen).

**AC-09** (P2) ← DOC-05, D-06
- Given PL in `uk` and `en`, and a complaint submitted for a category and district whose route PL has removed
- When PL reads `departments` and `routes`, and CT, PL and EX open the complaint lists
- Then the articles contain the "New" texts of 5.7 and none of the "Old" ones: a later district gets its unit within 2 minutes, and unrouted complaints and those of units without executors are not described as seen by the portal administrator only; as the text says, CT and PL see the complaint under "Unrouted" and EX does not see it.

**AC-10** (P2) ← DOC-05, D-02, D-16
- Given a build check of this slice, recorded in the pipeline report, in a copy of the repository where `pnpm build` and `pnpm test:unit` have already passed
- When the sentence "Перевірка збірки 7391." is added to `docs/help/uk/complaints-executor.md` only, `pnpm build` runs again and its output is searched; then that sentence is replaced by `[посилання](https://example.invalid)` and `pnpm test:unit` runs again
- Then the new portal build contains "Перевірка збірки 7391"; the build output of `citizen-web` and of `admin-panel` contains neither it nor the sentence of `staff-access` that starts "Якщо кодів не залишилося"; the last test run is not answered from a cache, fails and names the file.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-03, D-14
- Given PL and G, the portal in `uk` and in `en`, a window 360 px wide, keyboard only
- When they go through the menu, `/help`, a search with and without results, all nine articles, the "not found" page, the public article and a help link on a working screen
- Then every interface text is in the chosen language, and those that this slice adds equal 4.6; no page scrolls sideways; a table or command wider than its place (in `settings` and `platform-admin-setup`) scrolls inside its own named area by keyboard; every link and field works by keyboard; after following a link in the same tab the focus is on the new heading; the number of results and "nothing found" are announced. By automated tests: the stories of the help pages have no axe A or AA violation, and every article in `uk` and `en` is parsed without an error.
