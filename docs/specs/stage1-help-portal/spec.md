# Specification: stage1-help-portal (slice 8c-1)

Stage 1: staff read and search the help for their role in the staff portal. Base: commit `2998e18`. Sources: `reviews/reconcile.stage1-help.md` (it wins over both analyses), `reviews/ba-business.stage1-help.md`, `reviews/ba-technical.stage1-help.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `app.md`, the articles and the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Statements about the code come from reading it; nothing was run.

`CS` is `services/complaint-service/src`, `CAT` is `services/catalog-service`.

**Status of the decisions.** The human answered Q-1 to Q-8 and accepted D-1 to D-8 on 2026-12-26 (Gate 1).

## 1. Goal and user value

Executors, controllers, portal admins and platform admins find in the staff portal, in Ukrainian or English, the instructions for their own work: they read them, search them and reach the right one from the screen they are working on. A person who cannot sign in can read how to get access.

## 2. Scope

**In scope:** DOC-01 to DOC-05 for `apps/service-portal`: a "Help" section, articles by role, two languages, search, one public article, links from working screens; correction of known mistakes and the missing texts about priority and the list; `docs/help` as a declared build input; `ARCHITECTURE.md`. Loader, renderer, search, list and article view go to `packages/ui`, so that 8c-2 can reuse them.

**Out of scope:** the Help section and links of `apps/admin-panel` and its first-steps article (8c-2, `stage1-help-admin`); the editor, table `help_article` and `/admin/help-articles` (stage 3, DOC-06); help for residents (`apps/citizen-web`); links to a section inside an article; keeping the search text in the address; recognition of word endings. No service, database, API, event, permission or contract change. No new dependency.

DOC-01 and DOC-04 are complete only after 8c-2.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 | Two slices: 8c-1 staff portal, then 8c-2 admin panel |
| D-02 | Q-2 | The articles are the files of `docs/help`, built into the applications. A correction needs a release |
| D-03 | Q-3 | A person gets the articles of their own role only. This is for clarity, not protection: the server does not refuse the others, and anyone who loads the portal's files can read every article. **Articles must never contain secrets or personal data** |
| D-04 | Q-4 | `staff-access`, and only this article, can be read without signing in, in the portal |
| D-05 | Q-5 | Search covers title and text of one's own articles in the interface language; part of a word is enough; the "nothing found" message advises a shorter part of the word |
| D-06 | Q-6 | The known mistakes are corrected; priority and deadline, and the list and filters for portal admins, are added (8c-1); first steps in the panel belong to 8c-2 |
| D-07 | Q-7 | The stage 3 editor has a requirement (DOC-06, already in `REQUIREMENTS.md`) and is listed in `SLICES.md` |
| D-08 | Q-8 | Links on: complaint list, one complaint, "Unrouted", "Moderation", "Access requests", "Staff" (and the five city pages of the panel, 8c-2). They open in a new tab |
| D-09 | D-1 | "Help" is the last menu entry for every signed-in role |
| D-10 | D-2 | A fixed order: daily work first, access and setup last |
| D-11 | D-3 | Changing the language keeps the article |
| D-12 | D-4 | Each article has the address `/help/{slug}`, which also works after signing in. An unknown one, or one of another role, shows "not found" with a link to Help |
| D-13 | D-5 | A platform admin sees the same articles in both applications |
| D-14 | D-6 | Tables and commands are readable at 360 px; everything works by keyboard and screen reader |
| D-15 | D-7 | An article that names another one links to it |
| D-16 | D-8 | A small own renderer, no new dependency; a check refuses syntax that it does not know |

## 4. Functional behavior

### 4.1. Articles by role, in their order

`EX` executor, `CT` controller, `PA` portal admin, `PL` platform admin. The list shows the role's rows top to bottom.

| # | `slug` | Title `uk` | Title `en` | Roles |
|---|---|---|---|---|
| 1 | `complaints-executor` | Робота зі зверненнями | Working on complaints | EX |
| 2 | `complaints-view` | Перегляд звернень | Viewing complaints | CT, PL |
| 3 | `complaints-portal-admin` | Керування зверненнями міста | Managing complaints of your city | PA |
| 4 | `staff-management` | Схвалення запитів і керування працівниками | Approving requests and managing staff | PA, PL |
| 5 | `categories` | Керування категоріями звернень | Managing the categories of complaints | PL |
| 6 | `departments` | Керування службами міста | Managing the departments of a city | PL |
| 7 | `routes` | Керування маршрутами звернень | Managing where complaints go | PL |
| 8 | `settings` | Налаштування міста | Settings of a city | PL |
| 9 | `rejection-reasons` | Причини відхилення звернень | Rejection reasons | PL |
| 10 | `staff-access` | Як отримати доступ до порталу працівників | Getting access to the staff portal | EX, CT, PA, PL |
| 11 | `platform-admin-setup` | Створення першого адміністратора платформи та відновлення доступу | Creating the first platform administrator and restoring access | PL |

So: EX 2 articles, CT 2, PA 3, PL 9. The roles come from the front matter of the articles; the order is a list in `packages/ui`. A check fails when an article is missing from that list.

### 4.2. Addresses and access

| Visitor | `/help` | `/help/{slug}` of own role | `/help/{slug}` of another role, or unknown | `/help/staff-access` |
|---|---|---|---|---|
| Signed out | Sign-in, then the list | Sign-in, then the article | Sign-in, then "not found" | The article, no sign-in |
| Signed in | The list of the role | The article | "Article not found" | The article, with the menu |

- After sign-in the portal returns to `/help` or to `/help/{slug}`, where `{slug}` is lower-case letters, digits and single hyphens. A query is dropped. Every other address keeps today's rules (`toPortalPath`); foreign addresses are still refused.
- The public article needs no answer of the server to be shown: it is also shown while the session is being checked and when that check fails. It has the portal header without a menu, with the language switch, and the link "Увійти" / "Sign in" to `/sign-in`. When the person turns out to be signed in, the header gets the menu, the "Sign in" link goes away and the session warning works as on other pages.
- A session that ends on a protected help page leads to sign-in, as on every page, and back.
- "Not found" is one text for "does not exist" and "not your role". It never shows the title or text of the other article.
- Searching and scrolling send no requests. Opening a help page checks the session as every page does, which counts as activity. No change to limits or warnings.
- When the session of a signed-in person ends on `/help/staff-access`, the article stays, the menu goes and "Sign in" returns.
- Moving inside Help, and from Help to other pages, goes through the router: unfinished work that the portal keeps in memory (request drafts, an open form or dialog) survives, and the browser does not ask about leaving.

### 4.3. Pages

| Page | Content | States |
|---|---|---|
| `/help` | `h1` "Довідка" / "Help"; search field with its hint; the articles of the role as links, by title | All articles; results with their number; nothing found |
| `/help/{slug}` | Link "All help articles"; the title as the only `h1`; the article; "Related articles" when it has any | Article; not found (title, text, link "All help articles") |

The articles are part of the application, so these pages have no loading or server-error state of their own.

- The title of the browser tab is "{title} – {portal name}", as on other pages. After moving to another page the focus goes to its heading (existing behaviour).
- The `# ` heading that repeats the title is not shown a second time. `##` and `###` become `h2` and `h3`.
- Shown as such: paragraphs, bulleted and numbered lists (one level), tables with a header row, bold, code blocks (`<address>` and `<name>`, in `uk` `<адреса>` and `<ім’я>`, appear as written). No Markdown signs or front matter are visible.
- A table or code block wider than the screen scrolls inside its own area, which is reachable by keyboard and has a name (4.6); the page does not scroll sideways.
- The language switch shows the same page in the other language. On `/help` the typed search text stays and is applied to the other language. For a signed-in person the choice is saved to the account, as today.
- "Related articles" lists the targets of the front matter field `see` (5.3), in the order of 4.1:

| Article | Names | `see` |
|---|---|---|
| `categories` | the Routes page; two-step verification in the portal | `routes`, `staff-access` |
| `departments` | the Categories and Routes pages | `categories`, `routes` |
| `platform-admin-setup` | requesting access in the portal | `staff-access` |

The other articles name no other article. `see` must be the same in both languages, and every target must be readable by every role of the source article.

### 4.4. Search

- The field filters while the person types; there is no button. It searches only the articles of the person's role, in the current interface language: title and visible text, without Markdown signs and front matter.
- The query is split at white space. An article is found when it contains **every** part, anywhere, also inside a word. Capital letters do not matter. The apostrophes `’`, `'`, `ʼ`, `‘` and `′` are the same character. Composed and decomposed letters are the same (NFC).
- Order: first the articles whose title alone contains every part, then the others; inside each group the order of 4.1. A result is the article title as a link.
- Empty or only white space: the whole list, no number.
- With a query, the number of results is shown and announced to screen readers; with none, the "nothing found" text is shown and announced, and no list.
- The text is not kept in the address or stored; after leaving the page the field is empty. It is not sent to any server.

### 4.5. Links from working screens

One link under the heading of the screen, "Довідка: {{title}}" (4.6), with the title of the target article. It opens in a new tab and says so; the page it is on stays as it is, with everything typed. It is there in every state of the screen that the person may open (loading, empty, error, complaint not available).

| Screen | EX | CT | PA | PL |
|---|---|---|---|---|
| `/complaints` | `complaints-executor` | `complaints-view` | `complaints-portal-admin` | `complaints-view` |
| `/complaints/{id}` | `complaints-executor` | `complaints-view` | `complaints-portal-admin` | `complaints-view` |
| `/complaints/unrouted` | no access | `complaints-view` | `complaints-portal-admin` | `complaints-view` |
| `/moderation` | no access | no access | `complaints-portal-admin` | no access |
| `/requests`, `/staff` | no access | no access | `staff-management` | `staff-management` |
| `/sign-in`, `/request-access` (also after sending) | `staff-access`, for every visitor | | | |

No link on "My profile", "Section not available", the second-factor, recovery-code and password pages, and the help pages. When a session ended, the new tab asks to sign in and then opens the article (4.2); `staff-access` opens at once.

### 4.6. Interface texts

In `packages/i18n`, both languages together. Article titles come from the articles, not from here.

| Use | `uk` | `en` |
|---|---|---|
| Menu entry and `h1` of `/help` | Довідка | Help |
| Search field label | Пошук у довідці | Search the help |
| Search hint | Шукаємо в назвах і тексті статей для вашої ролі. Достатньо частини слова. | Searches the titles and text of the articles for your role. Part of a word is enough. |
| Name of the list | Статті довідки | Help articles |
| Number of results | Знайдено статей: {{number}} | Articles found: {{number}} |
| Nothing found | Нічого не знайдено. Спробуйте коротшу частину слова, наприклад без закінчення. | Nothing found. Try a shorter part of a word, for example without its ending. |
| Back link | Усі статті довідки | All help articles |
| Heading of `see` | Пов’язані статті | Related articles |
| Not found: `h1` | Статтю не знайдено | Article not found |
| Not found: text | Такої статті немає або вона не для вашої ролі. | This article does not exist or is not for your role. |
| Link on a working screen | Довідка: {{title}} (відкриється в новій вкладці) | Help: {{title}} (opens in a new tab) |
| Name of a scrolling table | Таблиця: {{heading}} | Table: {{heading}} |
| Name of a scrolling code block | Команда: {{heading}} | Command: {{heading}} |
| Reused: `auth.signIn` | Увійти | Sign in |

`{{heading}}` is the nearest heading above the table or block, or the article title.

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `packages/ui/src/help/` (new), entry `@msrp/ui/help` | Loader of `docs/help`, front matter, parser of the used Markdown subset, search (pure functions), article list and article view with stories. Props take the role and the language; no router, no requests, no import of an application (links are passed in) |
| `packages/ui/package.json` | Export `./help`. It is **not** re-exported from `.` and not put into `packages/i18n`: `citizen-web` loads both |
| `apps/service-portal` | The route table moves from `main.tsx` to `routes.tsx`, as in the admin panel, so that stories can use it. Routes `/help`, `/help/:slug`; `access.ts` (`/help` in `PORTAL_PATHS`, open to every role, last; `toPortalPath` pattern of 4.2; which article a screen opens for a role, 4.5); header title; `PortalPage` gets the article of the screen; sign-in and access request screens |
| `packages/i18n` | Texts of 4.6 |

Dependency direction stays: application → `packages/ui` → `docs/help` (at build time only). Elements are built by React; `dangerouslySetInnerHTML` is not used.

### 5.2. Build order and loading (first step)

Loading `docs/help` from a workspace package through Vite was not tried by the analysts. **Step 1 of the build:** prove that the loader (`import.meta.glob` of `docs/help/{uk,en}/*.md` as raw text, eager) works in `vite dev`, in `pnpm build` of the portal, in Vitest of `packages/ui` and in the Storybook build, and that `typecheck` passes.

**Fallback,** if one of them fails: a script writes a generated module in `packages/ui/src/help` from `docs/help`; the module is committed, and `pnpm test:unit` fails when it differs from the files. `docs/help` stays the only source; the articles are not moved. Behaviour and criteria are the same with both.

Then: parser and search with their tests, components with stories, portal pages, links, texts of the articles.

### 5.3. Article format

Front matter: `slug`, `title`, `roles`, and optionally `see: [slug, …]` (new). The parser accepts only the elements of 4.3. Anything else (links, images, inline code, italics, quotes, HTML outside code blocks, nested lists, deeper headings, horizontal rules) is an error that names the file and the line; a unit test runs the parser over all files, so it cannot reach a release. A pipe or `<` inside a code block is text.

### 5.4. Caches and build inputs

Turbo does not see `docs/help` today. In `turbo.json`, give these tasks the inputs `$TURBO_DEFAULT$` and `$TURBO_ROOT$/docs/help/**`, keeping their present `dependsOn`, `outputs` and `env`: `service-portal#build`, `service-portal#test:unit`, `@msrp/ui#test:unit`, and any other task found to read the articles. `test:storybook` does not run through Turbo; `scripts/*.spec.mjs` runs with `node --test`, without a cache. 8c-2 adds the panel.

### 5.5. Compatibility, data, operations

No schema, migration, API, event, contract, environment variable or service configuration. No new dependency. About 85 KB of text (about 21 KB compressed) is added to the portal; the output of `citizen-web` and `admin-panel` gets no article. `platform-admin-setup`, with two server commands and no secret, is readable in the portal's files by anyone (D-03).

### 5.6. Deliberate changes of existing tests

`access.spec.ts` (menus, return paths; every present refusal stays) and `home.stories.tsx` (menu links) change. Stories that read the links of a page with a help link change only where the new link appears. The Storybook language check is not weakened: code blocks are rendered as `<code>`, which it already skips. `scripts/help.spec.mjs` keeps every present check and gains the new and corrected texts of 5.7 and 5.8, and equal `see` in both languages.

### 5.7. Corrections of articles

Checked against the code:

- Lists of staff are limited by city, and by unit only for executors (`CS/infrastructure/postgres-staff-reads.ts`, `conditionsOf`). So controllers of the city and platform admins also see unrouted complaints and those of units without executors. Executors never see unrouted ones, and of these roles only the portal admin acts on them (`apps/service-portal/src/access.ts`, product specification 3.7).
- The catalog reads cities and districts every 60 s (`CAT/src/settings.ts`) and reflects a new district within 2 minutes (product specification 3.3).

| File | Old | New |
|---|---|---|
| `en/departments.md` | A district that is added later gets a unit within about a minute. | A district that is added later gets a unit within 2 minutes. |
| `uk/departments.md` | Район, який додадуть пізніше, отримає підрозділ приблизно за хвилину. | Район, який додадуть пізніше, отримає підрозділ протягом 2 хвилин. |
| `en/departments.md` | Only a portal administrator sees them. | The portal administrator and the controllers of the city, and platform administrators, see them. |
| `uk/departments.md` | Їх бачить лише адміністратор порталу. | Їх бачать адміністратор порталу та контролери цього міста, а також адміністратори платформи. |
| `en/routes.md` | new complaints of this category in this district go to **Unrouted**, where only a portal administrator sees them; | new complaints of this category in this district go to **Unrouted**. Executors do not see them there. A portal administrator sends them on; controllers of the city and platform administrators can only view them; |
| `uk/routes.md` | нові звернення цієї категорії в цьому районі потрапляють до **Нерозподілених**, де їх бачить лише адміністратор порталу; | нові звернення цієї категорії в цьому районі потрапляють до **Нерозподілених**. Виконавці їх там не бачать. Далі їх надсилає адміністратор порталу, а контролери міста й адміністратори платформи можуть лише переглядати; |

### 5.8. New texts of articles

Facts checked: the deadline is counted from submission with the city's setting, in hours (`CS/domain/submit.ts`, `settings.ts`); only waiting and in-progress complaints past it get the mark, within 15 minutes (`CS/domain/complaint.ts` `isOverdue`, `transitions.ts` `markOverdue`, SLA-02); reopening starts a new deadline and removes the mark (case `reopen`); a transfer keeps both (product specification 3.7). Lists: filters, 50 per page and order (specification 3.7, `filters.ts`, `filter-panel.tsx`); a portal admin has no "Only mine" and no city filter.

**The same section** goes into `complaints-executor` (after "Find a complaint"), `complaints-view` (after "The list") and `complaints-portal-admin` (after the new list section), with exactly these words.

`en`, heading `## Deadline and priority`:

> Every complaint has a resolution deadline. It is counted from submission in days of 24 hours. Each city sets the number of days. The list and the complaint show the deadline.
>
> A complaint that is waiting or in progress when its deadline passes becomes a priority within 15 minutes. It is marked **Priority** and stands before the others in the list.
>
> A transfer changes neither the deadline nor the priority. Reopening starts a new deadline and removes the priority. A new number of days applies only to complaints submitted or reopened after it was saved.

`uk`, heading `## Строк і пріоритет`:

> Кожне звернення має строк виконання. Він рахується від подання в добах по 24 години. Кількість днів задає кожне місто. Термін видно у списку та у зверненні.
>
> Звернення, яке очікує або в роботі, коли строк минув, упродовж 15 хвилин стає пріоритетним. Воно має позначку **Пріоритет** і стоїть у списку перед іншими.
>
> Передача не змінює ні строку, ні пріоритету. Повторне відкриття починає строк заново та знімає пріоритет. Нова кількість днів діє лише для звернень, поданих або повторно відкритих після її збереження.

**New section of `complaints-portal-admin`,** after the introduction.

`en`, heading `## The list of complaints`:

> Open **Complaints**. At first it shows the complaints of your city that are waiting or in progress. Priority ones come first, then the oldest.
>
> - Filter by **Status**, **Priority**, **Category**, **District**, **Unit** and the dates **Submitted from** and **Submitted to**. To see resolved or rejected complaints, change **Status**. On a phone the filters are behind the **Filters** button. **Clear filters** removes them.
> - The filters stay in the address of the page, so you can save it as a bookmark.
> - The list shows 50 complaints at first. Choose **Show more** for the next ones.
> - The list is updated when you come back to the window or choose **Refresh**. Otherwise it does not change while you look at it.

`uk`, heading `## Список звернень`:

> Відкрийте **Звернення**. Спочатку там звернення вашого міста, які очікують або в роботі. Першими йдуть пріоритетні, потім найдавніші.
>
> - Фільтруйте за полями **Стан**, **Пріоритет**, **Категорія**, **Район**, **Підрозділ** і датами **Подано з** та **Подано по**. Щоб побачити вирішені чи відхилені звернення, змініть **Стан**. На телефоні фільтри відкриваються кнопкою **Фільтри**. Кнопка **Скинути фільтри** прибирає їх.
> - Фільтри зберігаються в адресі сторінки, тому її можна додати в закладки.
> - Спочатку список показує 50 звернень. Щоб побачити наступні, натисніть **Показати ще**.
> - Список оновлюється, коли ви повертаєтеся до вікна або натискаєте **Оновити**. Поки ви його переглядаєте, він не змінюється.

### 5.9. Documents

`ARCHITECTURE.md`: mark `help_article` (data model, now "step 8") and the help articles that `catalog-service` owns as stage 3, with the editor (DOC-06); say that until then the articles are the files of `docs/help`, built into the applications. `SLICES.md` and `REQUIREMENTS.md` already record the split and DOC-06. The product specification is updated after acceptance (`ba-spec-update`). This slice adds no help article about Help itself.

## 6. Non-functional requirements

| Area | Target |
|---|---|
| Accessibility (NFR-03) | No axe violation of WCAG 2.2 A or AA on the stories of the help pages in `uk` and `en`; all actions by keyboard; result number and "nothing found" announced |
| Small screens (NFR-02) | At 360 px no help page scrolls sideways, including every article in both languages |
| Languages (NFR-01) | Interface texts only from `packages/i18n`, `uk` and `en`; every article in both |
| Safety of content | No HTML from an article reaches the page as markup; no secret or personal data in an article |
| Freshness (DOC-05) | A changed article is in the next build and test run also when a cache exists |

## 7. Open items

None.

## 8. As built

Accepted by the human on 2026-12-27 after two code review rounds and one acceptance round (two testers and the accessibility pass). No criterion was changed.

- The articles are part of the build of the staff portal: a changed text reaches people with the next release. Syntax outside the subset of the parser fails the unit tests and names the file and the line.
- The route table of the portal moved from `main.tsx` to `routes.tsx`, so that stories can render the real routes.
- Found in the review: no test noticed a missing paragraph, list or bold word of an article. The stories now compare the whole text.
- The page "Unrouted" tells controllers and platform admins to send complaints to a unit, which only the portal admin can do. The text is older than this slice; the article behind the new link is right (backlog B-08).
- Accepted with nine open remarks: `reviews/backlog.stage1-help-portal.md`.
- Tests per criterion: `traceability.md`.
