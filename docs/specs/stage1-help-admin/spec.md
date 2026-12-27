# Specification: stage1-help-admin (slice 8c-2)

Stage 1: a platform admin reads and searches the help in the admin panel. Base: commit `8dd30b4`. Sources: `reviews/reconcile.stage1-help.md` (it wins over both analyses), `reviews/ba-business.stage1-help.md`, `reviews/ba-technical.stage1-help.md`, [the specification of 8c-1](../stage1-help-portal/spec.md) (accepted and built; "8c-1 4.4" means its section 4.4), `PROJECT-SPECIFICATION.md` 3.9 to 3.14, `REQUIREMENTS.md` and the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Statements about the code come from reading it; nothing was run.

**Status of the decisions.** Q-1 to Q-8 and D-1 to D-8 were agreed on 2026-12-26. P-1 to P-8 were approved as written on 2026-12-27.

## 1. Goal and user value

A platform admin finds in the admin panel, in Ukrainian or English, the instructions for the work there: they read and search them, reach the right one from each page of a city, and a new administrator learns the first steps.

## 2. Scope

**In scope:** DOC-01 to DOC-05 for `apps/admin-panel`: a "Help" link, the list, search and article pages, return after sign-in, one help link on each of the five city pages, a first steps article in `uk` and `en` (also shown in the portal), build inputs for the panel.

**Out of scope:** reading anything without sign-in in the panel; a menu in the panel; a warning about unsaved changes; the editor (DOC-06, stage 3); help for residents (`apps/citizen-web`). No service, database, API, event, permission, contract or dependency change.

With this slice DOC-01 and DOC-04 are complete.

## 3. Decisions

### 3.1. Agreed by the human

The IDs are those of 8c-1.

| ID | Source | Decision, as it applies here |
|---|---|---|
| D-01 | Q-1 | 8c-2 is the admin panel |
| D-02 | Q-2 | The articles are the files of `docs/help`, built into the applications. A correction needs a release |
| D-03 | Q-3 | A person gets the articles of their own role only. This is for clarity, not protection: anyone who loads the panel's files can read every article. Articles contain no secrets or personal data |
| D-04 | Q-4 | `staff-access` can be read without signing in, in the portal only |
| D-05 | Q-5 | Search as in 8c-1 4.4 |
| D-06 | Q-6 | A first steps article for the panel is written in this slice |
| D-07 | Q-7 | The stage 3 editor is DOC-06 (recorded in 8c-1) |
| D-08 | Q-8 | Links on categories, departments, routes, settings and rejection reasons; they open in a new tab |
| D-09 | D-1 | "Help" for every signed-in role in both applications; in the panel see P-1 |
| D-10 | D-2 | A fixed order: daily work first, access and setup last |
| D-11 | D-3 | Changing the language keeps the article |
| D-12 | D-4 | Address `/help/{slug}`, also after signing in; unknown or of another role shows "not found" with a link to Help |
| D-13 | D-5 | A platform admin sees the same articles in both applications |
| D-14 | D-6 | Tables and commands readable at 360 px; keyboard and screen reader |
| D-15 | D-7 | An article that names another one links to it |
| D-16 | D-8 | The own renderer of 8c-1, no new dependency |

### 3.2. Proposed and approved

| ID | Proposal | Status | Other choice |
|---|---|---|---|
| P-1 | The panel has no menu. A link "Help" stands in the header for a signed-in platform admin, on every page that has the signed-in header, and opens in the same tab. Nobody else gets it, also not on "No access" | Approved, 2026-12-27 | A menu; or no header link and only the page links |
| P-2 | No new warning about unsaved changes. The header link loses values typed into the settings form, as the city links and "All cities" do today. The link on the page opens a new tab and is the safe way; the first steps article says so (limit, 4.2) | Approved, 2026-12-27 | A warning on leaving the settings form (more work, one more criterion); or the header link opens a new tab |
| P-3 | Every help address of the panel needs sign-in, `staff-access` too. A signed-in person who is not a platform admin sees the present "No access" screen on each, without any article | Approved, 2026-12-27 | `staff-access` public in the panel too (changes Q-4) |
| P-4 | New article `panel-first-steps`, "Перші кроки в панелі адміністратора" / "First steps in the admin panel", roles `[PLATFORM_ADMIN]`, placed after `staff-management` and before `categories`, text of 5.6 | Approved, 2026-12-27 | First in the list; or near the end beside `platform-admin-setup` |
| P-5 | `categories` keeps its two sentences about signing in and choosing a city. They stay true, the overlap is short, and the article and its accepted behaviour (8c-1 AC-02) do not change | Approved, 2026-12-27 | Replace its second paragraph with a sentence that names the new article, and add it to `see` of `categories` |
| P-6 | One paragraph in `staff-access`: the panel has the same time limits but does not keep unsaved changes (5.7) | Approved, 2026-12-27 | Leave `staff-access` as it is |
| P-7 | Help links only on the five city pages (and their loading, empty and error states). None on: cities list, unknown city, sign-in, second factor, setup needed, "No access", "Page not found", help pages (4.3) | Approved, 2026-12-27 | A page link to the first steps on the cities list |
| P-8 | `complaints-view` and `staff-management` say where their pages are: "In the staff portal, open …", and `platform-admin-setup` says that two-step verification is set up in the portal (5.8). They now appear in the panel too, which has no such pages | Approved, 2026-12-27 | Leave them; readers of the panel look for pages that are not there |

## 4. Functional behavior

Articles, article pages, search, related articles and texts work as in 8c-1 4.3, 4.4 and 4.6. Only what differs or is new is written here.

### 4.1. Articles of a platform admin

In both applications, in this order (10, today 9): `complaints-view`, `staff-management`, **`panel-first-steps`**, `categories`, `departments`, `routes`, `settings`, `rejection-reasons`, `staff-access`, `platform-admin-setup`. Other roles do not get the new article; their lists do not change.

"Related articles" of `panel-first-steps`: `staff-management`, `categories`, `departments`, `routes`, `settings`, `rejection-reasons`, `staff-access`.

### 4.2. Header link, addresses and access

- **Header:** application name, "Help" (`/help`), language switch, "Sign out". The link is marked as the current page on `/help`. It is there on the cities list, the five city pages in every state, the unknown city page, and the help pages.
- "Page not found" (an unknown address) has no signed-in header today: no name of the person is known to it, it has no "Sign out", and it gets no "Help" link.

| Visitor | `/help` | `/help/{slug}` of the platform admin | `/help/{slug}` of another role, or unknown |
|---|---|---|---|
| Signed out | Sign-in, then the list | Sign-in, then the article | Sign-in, then "Article not found" |
| Platform admin | The list | The article | "Article not found" |
| Other staff | "No access" | "No access" | "No access" |

- "Unknown" means an address of the form `{slug}` below. After sign-in a malformed one opens the cities list; a longer path is "Page not found".
- After sign-in the panel returns to `/help` or `/help/{slug}` (`{slug}`: lower-case letters, digits, single hyphens). A query is dropped. The city addresses keep today's rules, and every other address still leads to the cities list.
- "No access" is today's screen: the text "Only a platform administrator can use the admin panel.", the link to the staff portal and "Sign out". This holds for `/help/staff-access` too; the staff can read that article in the portal.
- While the session is being checked, or when the check fails, a help address shows what every protected page of the panel shows. No article is shown.
- A session that ends on a help page leads to sign-in and back.
- **Limit (P-2).** Values typed into the settings form and not saved are lost, without a question, when the person leaves by the header link "Help" (or any other link of the page), reloads, or the session ends. Dialogs are modal, so the header cannot be used while one is open. The link "Help: {title}" opens a new tab and leaves the form as it is.
- Searching and scrolling send no requests. Opening a help page checks the session, which counts as activity. Limits and warnings do not change.

### 4.3. Help links

One link under the heading of a city page, before "All cities" where that link is shown: "Довідка: {{title}} (відкриється в новій вкладці)" / "Help: {{title}} (opens in a new tab)". It opens a new tab. It is there while the cities or the page data load, when they fail, after a save, and, except on `settings`, when the list of the page is empty.

| Page | Article |
|---|---|
| `/cities/{cityId}` | `categories` |
| `/cities/{cityId}/departments` | `departments` |
| `/cities/{cityId}/routes` | `routes` |
| `/cities/{cityId}/settings` | `settings` |
| `/cities/{cityId}/rejection-reasons` | `rejection-reasons` |

| Page without a page link | Header "Help" | Why |
|---|---|---|
| Cities list `/` | yes | Not one of the five pages of Q-8; one step from the list of articles |
| Unknown city | yes | The page about the section is not shown, only the way back |
| Help pages | yes | They are the help |
| Sign-in, second factor | no | Nobody is signed in, and help of the panel needs sign-in; access help is in the portal |
| Setup needed | no | The person has no session; the screen leads to the portal |
| No access | no | The person has no article here |
| Page not found | no | 4.2 |

### 4.4. Interface texts

No new key. All are in `packages/i18n` today: `help.*` (8c-1 4.6), the header link and the `h1` of `/help` are `help.title` ("Довідка" / "Help"). Tab title: "{title} – Панель адміністратора" / "{title} – Admin panel".

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `apps/admin-panel/src/routes.tsx` | Routes `/help`, `/help/:slug` |
| `apps/admin-panel/src/paths.ts` | `toPanelPath` also accepts `/help` and the article pattern of 8c-1 |
| `apps/admin-panel/src` (new help pages) | List and article behind `Protected`, using `HelpSearch`, `ArticleView`, `findArticle` of `@msrp/ui/help`; links through the router |
| `panel-page.tsx`, `city-page.tsx` and the five pages | Header link (`HeaderLinks` without a label, so no new text) and the page link. `NoAccessScreen` also receives `person`, so the presence of `person` alone must not show the header link |
| `packages/ui/src/help/articles.ts` | `panel-first-steps` in `HELP_ORDER` |
| `docs/help/{uk,en}` | 5.6, 5.7 |

No import between applications. `@msrp/ui` is already a dependency of the panel. The loader works in the build of the portal; the build of the panel with it was not tried.

### 5.2. Build inputs

In `turbo.json`, `admin-panel#build` and `admin-panel#test:unit` get the inputs `$TURBO_DEFAULT$` and `$TURBO_ROOT$/docs/help/**`, with the `dependsOn`, `outputs` and `env` of the general task.

### 5.3. Compatibility and data

No schema, migration, API, event, contract or variable. The panel's output gains all articles in both languages (by the figures of 8c-1 about 85 KB, 21 KB compressed, plus the new article). `citizen-web` gets none. `ARCHITECTURE.md` needs no change unless it names only the portal as carrying the articles.

### 5.4. Deliberate changes of existing tests

| Test | Change |
|---|---|
| `scripts/help.spec.mjs` | "only the staff portal carries the articles" now requires the panel to import `@msrp/ui/help` and still forbids it in `citizen-web`; the cache test adds the two tasks of 5.2; a check of the sentence of 5.7 |
| `packages/ui/src/help/articles.spec.ts` | The list of the platform admin (10) and the map of related articles |
| `packages/ui/src/help/help.stories.tsx` | `ListPlatformAdmin`; a story that shows `panel-first-steps` |
| `apps/service-portal/src/help-pages.stories.tsx` | `MenuPlatformAdmin` |
| `apps/admin-panel/src/settings.stories.tsx`, `reasons.stories.tsx` | The stories that list every link of `main` with `aria-current` get the help link first |
| `apps/admin-panel/src/session.spec.ts` | New return paths; every present refusal stays |

The locked criteria of 8c-1 are history and are **not edited**. Where they differ from the product after this slice: AC-01 (nine articles of the platform admin), AC-02 ("each of the nine articles"), AC-10 (no article in the output of `admin-panel`). The criteria here replace these points.

### 5.5. Documents

`SLICES.md` gets the status at acceptance; the product specification (3.9, 3.14) is updated by `ba-spec-update`. This slice is its own documentation (DOC-05): 5.6 to 5.8.

### 5.6. New article `panel-first-steps`

The files are exactly these. Labels in bold were compared with `packages/i18n`, and the behaviour with the screens and the session code.

`docs/help/uk/panel-first-steps.md`:

~~~markdown
---
slug: panel-first-steps
title: Перші кроки в панелі адміністратора
roles: [PLATFORM_ADMIN]
see: [staff-management, categories, departments, routes, settings, rejection-reasons, staff-access]
---

# Перші кроки в панелі адміністратора

Панель адміністратора — це окремий застосунок із власною адресою. Користуватися нею може лише адміністратор платформи. У панелі налаштовують опубліковані міста. Запитами на доступ і працівниками керують у порталі працівників.

## Перед входом

Потрібен обліковий запис адміністратора платформи з налаштованою двоетапною перевіркою. Налаштуйте її в порталі працівників: у панелі цього зробити не можна. Якщо перевірку ще не налаштовано, після пароля панель покаже **Потрібна двоетапна перевірка** з посиланням на портал.

## Увійдіть

1. Відкрийте панель і введіть **Електронна пошта** та **Пароль**, ті самі, що й у порталі працівників. Натисніть **Увійти**.
2. Введіть **Код із застосунку** та натисніть **Увійти**. Якщо телефону немає, натисніть **Використати код відновлення**.

Якщо ви забули пароль, натисніть **Забули пароль?**. Відкриється портал працівників, де можна створити новий.

## Оберіть місто

Після входу ви побачите **Міста**. Оберіть місто. Його сторінки пов’язані між собою:

- **Категорії**: про що можуть повідомляти мешканці;
- **Служби**: хто виконує роботу в місті;
- **Маршрути**: який підрозділ отримує звернення категорії в районі;
- **Налаштування**: строки, денний ліміт звернень і обмеження файлів;
- **Причини відхилення**: що можна обрати, коли звернення відхиляють.

Щоб повернутися до списку міст, натисніть **Усі міста**. На кожній із цих сторінок є посилання на її статтю довідки, яка відкривається в новій вкладці.

## Налаштуйте місто в такому порядку

Так нові звернення одразу потраплятимуть до підрозділів, у яких є виконавці.

1. У панелі перегляньте **Служби** й додайте ті, яких бракує. Кожна служба має підрозділ у кожному районі.
2. У порталі працівників відкрийте **Працівники** та натисніть **Змінити роль**, щоб призначити виконавцям підрозділи всіх служб, які отримують звернення, а не лише нових. Або попросіть про це адміністратора порталу міста.
3. У панелі перевірте **Категорії**: для кожної оберіть головну службу.
4. Відкрийте **Маршрути** та перевірте, чи немає позначки **Маршрут відсутній**.
5. Перевірте **Налаштування** та **Причини відхилення**.

## Мова та довідка

Мову змінюють кнопками вгорі сторінки. **Довідка** вгорі відкриває всі статті для вашої ролі.

## Зберігайте зміни та виходьте

Те, що ви вводите у формі, починає діяти лише після натискання **Зберегти**. Панель не зберігає того, що ви ввели, але не зберегли: воно зникає без запитання, коли ви залишаєте сторінку або коли завершується сеанс. Так буває і тоді, коли ви натискаєте **Довідка** вгорі сторінки. Щоб читати довідку під час заповнення форми, скористайтеся посиланням на статтю на цій сторінці.

Сеанс завершується після 30 хвилин без дій і завжди через 12 годин після входу. Набір тексту у формі не вважається дією. За п’ять хвилин до завершення з’явиться повідомлення.

Закінчивши роботу, натисніть **Вийти**, особливо на спільному комп’ютері.
~~~

`docs/help/en/panel-first-steps.md`:

~~~markdown
---
slug: panel-first-steps
title: First steps in the admin panel
roles: [PLATFORM_ADMIN]
see: [staff-management, categories, departments, routes, settings, rejection-reasons, staff-access]
---

# First steps in the admin panel

The admin panel is a separate application with its own address. Only a platform administrator can use it. In the panel you set up the published cities. Access requests and staff are managed in the staff portal.

## Before you sign in

You need the account of a platform administrator with two-step verification set up. Set it up in the staff portal: the panel cannot do that. If it is not set up yet, the panel shows **Two-step verification is needed** after your password, with a link to the portal.

## Sign in

1. Open the panel and enter your **Email** and **Password**, the same as in the staff portal. Choose **Sign in**.
2. Enter the **Code from the app** and choose **Sign in**. Without your phone, choose **Use a recovery code**.

If you forgot your password, choose **Forgot your password?**. It opens the staff portal, where you set a new one.

## Choose a city

After sign-in you see **Cities**. Choose a city. Its pages are linked to each other:

- **Categories**: what residents can report;
- **Departments**: who does the work in the city;
- **Routes**: which unit gets the complaints of a category in a district;
- **Settings**: deadlines, the daily limit of complaints and the limits of files;
- **Rejection reasons**: what can be chosen when a complaint is rejected.

To return to the list of cities, choose **All cities**. Each of these pages has a link to its help article, which opens in a new tab.

## Set up a city in this order

This way new complaints go straight to units that have executors.

1. In the panel, check **Departments** and add those that are missing. Each has a unit in every district.
2. In the staff portal, open **Staff** and choose **Change role** to give executors the units of every department that gets complaints, not only of new ones. Or ask the portal administrator of the city to do it.
3. In the panel, check **Categories**: choose the main department of each.
4. Open **Routes** and check that nothing is marked **Missing route**.
5. Check **Settings** and **Rejection reasons**.

## Language and help

Change the language with the buttons at the top of the page. **Help** at the top opens all help articles for your role.

## Save your work and sign out

What you type in a form takes effect only after you choose **Save**. The panel does not keep what you have typed but not saved: it is lost when you leave the page or when the session ends, without a question. This also happens when you choose **Help** at the top of the page. To read help while you fill in a form, use the link to the article on that page.

The session ends after 30 minutes without activity, and always 12 hours after you signed in. Typing in a form does not count as activity. Five minutes before the end, a message appears.

When you have finished, choose **Sign out**, above all on a shared computer.
~~~

### 5.7. Sentence in `staff-access` (P-6)

Checked: the panel signs in the same staff accounts through the same endpoints (`apps/admin-panel/src/api.ts`), so the 30-minute and 12-hour limits of `services/identity-service/src/domain/session-policy.ts` and the configured warning apply; the panel shows the warning with "Stay signed in" (`session-warning-dialog.tsx`). Unlike the portal it keeps no unfinished work, so the sentence "Unfinished work is kept while the tab stays open" must not be read as covering it. A sentence that says only "the same limits", as ba-technical proposed, would therefore mislead and is rejected in that form.

A new paragraph, directly after the one that ends with that sentence:

- `uk`: У панелі адміністратора обмеження часу такі самі, але введене та не збережене там пропадає, коли сеанс завершується.
- `en`: The admin panel has the same time limits, but what you have typed there and not saved is lost when the session ends.

### 5.8. The portal is named in three articles (P-8)

| File | Old | New |
|---|---|---|
| `en/complaints-view.md` | Open **Complaints**. At first | In the staff portal, open **Complaints**. At first |
| `uk/complaints-view.md` | Відкрийте **Звернення**. Спочатку | У порталі працівників відкрийте **Звернення**. Спочатку |
| `en/staff-management.md` | 1. Open **Access requests** and | 1. In the staff portal, open **Access requests** and |
| `uk/staff-management.md` | 1. Відкрийте **Запити на доступ** і | 1. У порталі працівників відкрийте **Запити на доступ** і |
| `en/staff-management.md` | Open **Staff** and find | In the staff portal, open **Staff** and find |
| `uk/staff-management.md` | Відкрийте **Працівники** та | У порталі працівників відкрийте **Працівники** та |
| `en/complaints-view.md` | You can see complaints and their history | In the staff portal you can see complaints and their history |
| `uk/complaints-view.md` | Ви бачите звернення та їхню історію | У порталі працівників ви бачите звернення та їхню історію |
| `en/platform-admin-setup.md` | at the first sign-in. | at the first sign-in to the staff portal. |
| `uk/platform-admin-setup.md` | під час першого входу. | під час першого входу в портал працівників. |

## 6. Non-functional requirements

| Area | Target |
|---|---|
| Accessibility (NFR-03) | No axe violation of WCAG 2.2 A or AA on the stories of the panel's help pages in `uk` and `en`; all actions by keyboard |
| Small screens (NFR-02) | At 360 px no help page and no page with the new links scrolls sideways |
| Languages (NFR-01) | Interface texts only from `packages/i18n`; the new article in both languages |
| Freshness (DOC-05) | A changed article is in the next build of the panel also when a cache exists |

## 7. Open items

None.

To know at the gate: D-09 says "Help" is in the menu of every signed-in role in both applications. The panel has no menu, and roles other than the platform admin cannot use it, so P-1 and P-3 give them no "Help" there.

## 8. As built

Accepted by the human on 2026-12-27 after one code review round and one acceptance round (two testers and the accessibility pass). The locked criteria were not edited.

- **Changed after the acceptance testing,** at the request of the human, in 5.6 and 5.8 (backlog B-01, B-03, B-04): "in the panel" in place of "here"; step 2 names "Staff" and "Change role"; `staff-management` is a related article of `panel-first-steps`; `complaints-view` names the portal in its first line. So the product has **seven** related articles where AC-06 lists six, and **five** places of 5.8 where AC-07 says four. The testers saw the earlier texts; the new ones are covered by the automated tests.
- Every story of the panel's pages ends with a check of its help links, so a new page state without the link fails.
- The count of article files in `markdown.spec.ts` changed too (22 to 24); 5.4 had not listed it.
- The main script of the panel is 191 KB compressed with the articles.
- Accepted with no open remarks: `reviews/backlog.stage1-help-admin.md`.
- Tests per criterion: `traceability.md`.
