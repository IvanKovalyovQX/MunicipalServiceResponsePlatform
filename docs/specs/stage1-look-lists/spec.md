# Spec: stage1-look-lists (slice 10c-2)

Staff portal: "Звернення", "Нерозподілені", the "Модерація" waiting list and the filters. Comparison base: commit `05320a5`.

## 1. Goal and user value

Executors, controllers, portal administrators and platform administrators can compare complaints at a glance: on a computer the lists are tables with column headers. Filters no longer push the list down, and a late complaint says by how many days it is late. On a phone the lists stay cards.

**Sources,** in order of authority: `REQUIREMENTS.md` (PRT-01, PRT-02, SLA-01 to SLA-05, PRV-04, LIF-10, NFR-01, NFR-02, NFR-03, NFR-05), `reviews/reconcile.stage1-look-portal.md`, `reviews/ba-business.stage1-look-portal.md`, `reviews/ba-technical.stage1-look-portal.md`, `../stage1-look-base/proposal.html` (look only; where it differs from this spec, this spec wins). Oracle: `acceptance-criteria.md`.

## 2. Scope

**In**

- The three lists and their filters, on every width.
- The words "Overdue by N days" in "Complaints" and "Unrouted".
- A shared part in `packages/ui` for the table and the cards, with its story.
- The help articles about these lists, in `uk` and `en`.

**Out**

- The complaint page and its actions (10c-3): it looks and reads as at `05320a5`. The decision form, access requests and staff (10c-4). The complaint beside the list (10c-5).
- New filters, statuses, an "Overdue" filter, several statuses at once, chips, sorting by a column, search.
- Any API, contract, permission or data change. The admin panel and the residents' site.

## 3. Decisions

| ID   | Decision                                                                                                                                                                                                                                                                                                                                  | Who     |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D-01 | Five slices; this is the second: lists and filters (P-1)                                                                                                                                                                                                                                                                                  | human   |
| D-02 | Filters keep today's fields. The most used stay in sight, the rest stand behind "Фільтри" also on a computer (P-3)                                                                                                                                                                                                                        | human   |
| D-03 | "Прострочено на N днів" stands beside the deadline of waiting and in-progress complaints. Text only, no service change (P-3)                                                                                                                                                                                                              | human   |
| D-04 | The table is used from 1024 px, where the side menu starts. Narrower: cards, with every filter behind the button. So at 768 to 1023 px the filters, open today, are behind the button: at 768 px the table would be narrow and hard to read                                                                                               | default |
| D-05 | The three list pages are at most 1200 px wide (today 960 px). Other pages keep their width                                                                                                                                                                                                                                                | default |
| D-06 | In sight on a computer: "Стан", "Пріоритет", "Категорія"; "Місто" for a platform administrator (others need it first); "Лише мої" for an executor. Behind the button: "Район", "Підрозділ", "Подано з", "Подано по". Confirmed by the human, 2026-12-30                                                                                   | default |
| D-07 | The button shows the number of set filters it hides: "Фільтри (2)". The panel is closed each time a list opens, also with a link that sets hidden filters. It opens by itself only when the two dates are the wrong way round                                                                                                             | default |
| D-08 | A day is 24 hours counted from the deadline, as the deadline itself is counted (SLA-01). Not calendar days. Under 24 hours: "Прострочено менше ніж на день"                                                                                                                                                                               | default |
| D-09 | Lateness is computed at the time the list was last read, by the clock of the person's computer. It does not change while the list is looked at                                                                                                                                                                                            | default |
| D-10 | "Пріоритет" and the lateness words are shown independently. The words can stand alone for up to 15 minutes, until the job of SLA-02 sets the priority                                                                                                                                                                                     | default |
| D-11 | Pressing anywhere on a row or card opens the complaint, as the number link does. The link stays the only thing the keyboard and a screen reader meet. New tab and similar work on the link only: a press on the row with Cmd, Ctrl or Shift does nothing. Marking text by dragging opens nothing; a double click opens at its first press | default |
| D-12 | A line above each list says its order. Columns cannot be sorted. The header row does not stick while scrolling, so it never covers the focus                                                                                                                                                                                              | default |
| D-13 | Every fact of today stays; several share a cell. The waiting list gets no district, unit, priority or deadline: it has none today, so it also has no lateness words                                                                                                                                                                       | default |
| D-14 | The table of "Нерозподілені" is named "Нерозподілені" (today its list is named "Звернення")                                                                                                                                                                                                                                               | default |

## 4. Functional behaviour

Roles, permissions, filter rules, order (priority, then oldest; waiting list: oldest submission), page size, addresses, return from a complaint with the filters, "Refresh", re-reading on return to the window, "Show more", and all messages (loading, empty, nothing found, wrong filters in the address, error with "Try again", failed refresh, failed "Show more", names unavailable) stay as at `05320a5`. A list with a message and no entries has no table and no column headers.

### 4.1 Table (1024 px and wider)

Column headers, the same on all three lists:

| Header (`uk` / `en`)                    | "Complaints" and "Unrouted"                                        | Waiting list                   |
| --------------------------------------- | ------------------------------------------------------------------ | ------------------------------ |
| Звернення / Complaint                   | Number link; "Ваше" or "Взяв колега"                               | Number link                    |
| Стан / Status                           | Status; "Відкрито повторно"; "Пріоритет" with its icon             | Status; files still processing |
| Категорія та місце / Category and place | Category; object; district; unit where it is shown today           | Category; object               |
| Дати / Dates                            | Submitted; resolved date if closed; deadline; lateness words (4.4) | Submitted; how long it waits   |

The quoted words above stand for today's texts, which do not change. Unit is shown, as today, in "Complaints" to everybody except an executor with one unit, and never in "Unrouted". Long words break inside their cell; the table never scrolls sideways.

Order line, on every width: "Спочатку пріоритетні, потім найдавніші" / "Priority first, then the oldest"; waiting list: "Спочатку найдавніші" / "Oldest first". It is shown only with entries.

### 4.2 Cards (narrower than 1024 px)

As the entries of today, with the lateness words under the deadline. No column headers.

### 4.3 Filters

Fields, values, the address, "Clear filters" and the rule that a platform administrator chooses a city first are unchanged. The order of the fields is today's: city, status, priority, category, district, unit, from, to, "Only mine". The button "Фільтри" stands before them on both widths.

| Width    | In sight with the panel closed                                              | Behind "Фільтри"                             |
| -------- | --------------------------------------------------------------------------- | -------------------------------------------- |
| Computer | City (PL), status, priority, category (all where offered); "Only mine" (EX) | District, unit (not on "Unrouted"), from, to |
| Phone    | Nothing                                                                     | All fields the person is offered, as today   |

- The button says opened or closed to a screen reader. Pressing it keeps the focus on it, also with a mouse in Safari.
- Its number counts the set filters behind it at the present width: computer 0 to 4, phone all set ones. The status "waiting and in progress" is the default and does not count; each date counts as one. With none set the button says only "Фільтри". The number comes from the address, so it is right after a link or a reload.
- "Clear filters" stays outside the panel and shows whenever a filter is set.
- The message that a filter list could not be loaded, with its "Try again", is in sight also with the panel closed. The note "Choose a city to use these filters." is in sight on a computer and behind the button on a phone.
- Wrong date order: the panel opens, the message stands at the field as today. The person can close it again; the status line still says why nothing is shown.
- The panel keeps its state while filters change. After coming back from a complaint it is closed.

### 4.4 Lateness

Shown when all are true: the status is `OPEN` or `IN_PROGRESS`, and the time of the last read is the deadline (`dueAt`) or later, as in the domain rule of overdue. Never for `CLOSED` or `REJECTED`, in the waiting list, or on the complaint page.

N = the number of full periods of 24 hours between the deadline and the last read.

| Time past the deadline | `uk`                          | `en`                       |
| ---------------------- | ----------------------------- | -------------------------- |
| 0 to under 24 h        | Прострочено менше ніж на день | Overdue by less than a day |
| 24 h to under 48 h     | Прострочено на 1 день         | Overdue by 1 day           |
| N = 2, 3, 4, 22        | Прострочено на 2 дні          | Overdue by 2 days          |
| N = 5 to 20, 25, 111   | Прострочено на 5 днів         | Overdue by 5 days          |
| N = 21, 101            | Прострочено на 21 день        | Overdue by 21 days         |

- The table shows the form for each N; the number in the text is always N.
- Being elapsed time, N does not depend on a time zone or on daylight saving. The deadline beside it stays in the city's time zone.
- "The last read" is the last successful read of the list, including "Show more", "Refresh" and the read on return. A failed refresh keeps the earlier time.
- The words stand under the deadline, in bold and in the danger colour. They carry the meaning without the colour.
- A transfer does not move the deadline; reopening starts a new one, so the words disappear.

### 4.5 Width changes and focus

- Only the table or only the cards are in the page at one time, also for a screen reader. Loaded pages, filters, typed dates and messages stay when the width crosses 1024 px.
- Focus on a complaint's link goes to the link of the same complaint. Focus on a filter or on the button stays. If narrowing would hide the focused filter, the panel opens and the focus stays. The panel otherwise keeps its opened or closed state. The focus is never left on the page body.

## 5. Technical design

No new module, dependency, API, contract, permission or data.

- **`packages/ui`:** a presentational table-or-cards part (column headers, entries, accessible name; one render per width), with a story. It knows no roles and no complaints. A list-page width variant of the page; the defaults of existing variants do not change.
- **Portal:** `complaint-list.tsx` and `moderation/waiting-list.tsx` use the part. `filter-panel.tsx` splits which fields close per width; the fields are not rebuilt when the width changes. `filters.ts` rules do not change (a count of set hidden filters may be added).
- **`facts.tsx`:** `StateLine` is shared with the complaint page. The lists may take its pieces apart into cells or pass it the read time; without that the output is exactly today's, so the complaint page and its spoken refresh stay as at `05320a5`. The lateness rule is a pure function with unit tests.
- **`packages/i18n`:** new keys for three column headers (the first uses the existing "Звернення"), two order lines, the button with a number and the lateness words. Plural forms use the i18next suffixes; the key test wants the same keys in `uk` and `en`, so both carry `_one`, `_few`, `_many`, `_other`.
- **Help (DOC-02, DOC-03):** `complaints-executor`, `complaints-view`, `complaints-portal-admin` (`uk`, `en`): which filters are in sight, the number on the button, the lateness words. The sentences that say filters are behind the button only on a phone are corrected.
- **Stories and journeys:** they change only where a list role becomes a table role, a hidden filter needs the button, or a new text is expected. The list stories also get a fixed clock (the deadline of the story complaint passes on 2027-01-03), and the stories whose panel now opens by itself or whose date field is hidden first are adapted. No expected result of behaviour changes. The list stories are also run in WebKit by hand (Safari treats tables and focus differently).
- **Shared checks:** they do not know a table yet. The forced-colours check of card edges, for one, looks only at cards. They are extended to see rows and cards of these lists; each extension is shown failing on a seeded fault.
- **Known backlog:** `reviews/backlog.stage1-look-frame.md` is not included; none of its items is needed here. A check named there that would hide a fault of these lists is fixed and reported.
- **Compatibility:** one release of the portal. No CI: all evidence comes from local runs.

### 5.1 Help text of the list for a portal administrator

It replaces the text of the same section in `../stage1-help-portal/spec.md`, whose sentence about the filters is no longer enough. The section about deadlines there stays as it is. A test compares the articles with this text.

English, heading `## The list of complaints`:

> Open **Complaints**. At first it shows the complaints of your city that are waiting or in progress. Priority ones come first, then the oldest.
>
> - Filter by **Status**, **Priority**, **Category**, **District**, **Unit** and the dates **Submitted from** and **Submitted to**. To see resolved or rejected complaints, change **Status**. On a computer **Status**, **Priority** and **Category** are in sight; the **Filters** button opens the rest. On a phone all of them are behind it. A number on the button, for example **Filters (2)**, says how many of the chosen filters are hidden now. **Clear filters** removes them.
> - In the **Complaints** and **Unrouted** lists the words beside a deadline that has passed say how late the complaint is: **Overdue by 2 days**. Full days of 24 hours are counted at the moment the list was read, so the number changes after **Refresh**. During the first 24 hours it says **Overdue by less than a day**.
> - The filters stay in the address of the page, so you can save it as a bookmark.
> - The list shows 50 complaints at first. Choose **Show more** for the next ones.
> - The list is updated when you come back to the window or choose **Refresh**. Otherwise it does not change while you look at it.

Ukrainian, heading `## Список звернень`:

> Відкрийте **Звернення**. Спочатку там звернення вашого міста, які очікують або в роботі. Першими йдуть пріоритетні, потім найдавніші.
>
> - Фільтруйте за полями **Стан**, **Пріоритет**, **Категорія**, **Район**, **Підрозділ** і датами **Подано з** та **Подано по**. Щоб побачити вирішені чи відхилені звернення, змініть **Стан**. На комп’ютері одразу видно **Стан**, **Пріоритет** і **Категорія**; решту відкриває кнопка **Фільтри**. На телефоні за нею всі фільтри. Число на кнопці, наприклад **Фільтри (2)**, показує, скільки вибраних фільтрів зараз приховано. Кнопка **Скинути фільтри** прибирає їх.
> - У списках **Звернення** та **Нерозподілені** біля терміну, який минув, написано, на скільки запізнюється звернення: **Прострочено на 2 дні**. Рахуються повні доби по 24 години на момент, коли список прочитано, тому число змінюється після **Оновити**. У перші 24 години там **Прострочено менше ніж на день**.
> - Фільтри зберігаються в адресі сторінки, тому її можна додати в закладки.
> - Спочатку список показує 50 звернень. Щоб побачити наступні, натисніть **Показати ще**.
> - Список оновлюється, коли ви повертаєтеся до вікна або натискаєте **Оновити**. Поки ви його переглядаєте, він не змінюється.

## 6. Non-functional requirements

| Area                   | Target                                                                                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility (NFR-03) | Contrast 4.5:1 for text, 3:1 for edges of buttons and fields, icons and the focus frame (cards and the lines between rows keep the pale decorative edge, decision of the human in 10c-1); keyboard and screen reader as AC-NFR-01 |
| Widths (NFR-02)        | 320 to 1920 px, 200% zoom, larger text spacing, low windows, without sideways scroll                                                                                                                                              |
| Weight (NFR-05)        | Compressed JavaScript plus CSS of the portal at most 10 kB above `05320a5`; no new dependency                                                                                                                                     |
| Checks                 | The existing shared look checks run on the new layout; none is loosened and no story opts out                                                                                                                                     |

## 7. Open items

None. Q-1 (which filters stay in sight): the human confirmed D-06 on 2026-12-30.

Judged by the human, not by testers: whether it looks good and whether the table is dense enough.

## 8. As built

Accepted by the human on 2026-12-30. Results: `traceability.md`.

- **Parts:** `DataList` and `useWide` in `packages/ui`; the page width `broad` (75rem); `lateness.ts` in the portal; the text group `list` in `packages/i18n`.
- **Waiting list (4.1):** no "resolved date". The table named one by mistake: the service gives none for this list. Corrected with the agreement of the human, 2026-12-30.
- **Found at acceptance:** Safari takes the list role away from a list without markers, so the phone list names its role (`role="list"`). About twelve other lists of the three applications have the same behaviour and wait in the backlog.
- **First column:** 12.5rem, because every real number has six digits and would take two lines.
- **Help tests:** `scripts/help.spec.mjs` and `articles.spec.ts` take the approved words of the list section from 5.1 of this file.
- **Known:** "Пріоритет" comes up to 15 minutes after the deadline; at 1024 px the "Стан" field cuts its default value.
