# Specification: stage1-look-admin-tables (slice 10d-2)

New look of the admin panel, second part: categories, departments and rejection reasons as tables on a computer and cards on a phone, with "Enabled" and "Disabled" badges. Comparison base: commit `77833be` ("Before this slice").

Sources: `reviews/reconcile.stage1-look-admin.md`, `reviews/ba-business.stage1-look-admin.md`, `reviews/ba-technical.stage1-look-admin.md` (their parts about 10d-2), `../stage1-look-admin/spec.md` (slice 10d-1), `../stage1-look-lists/spec.md` (`DataList`), `REQUIREMENTS.md` ADM-06, ADM-07, ADM-08, NFR-02, NFR-03, NFR-05, and the code.

## 1. Goal and user value

The platform administrator has to compare categories, departments and rejection reasons by reading down long stacks of cards. After this slice each of the three is a table with column headers on a computer, and enabled and disabled entries differ at a glance. On a phone they stay cards. Nothing a person can do changes.

## 2. Scope

**In:**

- "Категорії", "Служби" and "Причини відхилення" of a city: a table from 1024 px, cards below.
- "Увімкнена" / "Вимкнена" as badges on categories and rejection reasons.
- What the focus and an open window do when the width passes 1024 px.
- The optional behaviour that the shared table-or-cards part of `packages/ui` needs for rows with buttons.

**Out:**

- "Routes" (done in 10d-1, stays one block per category), tabs, cities, settings, help pages, header, windows (dialogs), sign-in pages.
- A side menu. A menu of row actions. Sorting, search, filters, a page of one category, department or reason.
- Any change of behaviour, existing texts, addresses, requests, permissions, services or contracts.
- Backlog items that change behaviour (`backlog.stage1-admin-categories`, `-departments`, `-reasons`).
- The complaint lists of the staff portal: no visible or behavioural change.

## 3. Decisions

| ID   | Decision                                                                                                           | From              |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| D-01 | Slice 10d is cut in two; this is 10d-2: the three tables and phone cards                                           | human, A-1        |
| D-02 | The panel keeps today's header. There is no side menu                                                              | human, A-2        |
| D-03 | Every action of a row stays in sight, although the proposal shows only "Редагувати"                                | human, A-3        |
| D-04 | Only unit, contract, API and Storybook tests in Chromium are run. No browser journeys, WebKit or black-box testers | human, 2026-12-30 |

Agreed by both analyses, or the default of one of them that the other does not contradict:

| ID   | Decision                                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- |
| D-05 | Real tables from 1024 px, cards below, as in the staff portal                                                                      |
| D-06 | Names are plain text. Only buttons act; pressing anywhere else on a row or card does nothing, and it does not look pressable       |
| D-07 | "Enabled" is green with a tick, "Disabled" neutral with a cross; the word is always shown. Red stays for "Missing route"           |
| D-08 | Page titles and the order on a page stay: title, help link, "All cities", tabs, message, notes (reasons), "Add" button, list       |
| D-09 | What is typed stays when the width changes, and the focus goes to the same action of the same entry, otherwise to the page heading |

Defaults of this specification, confirmed with the approval:

| ID   | Default                                                                                                                                                           |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-10 | The tables need column headers, which the panel has no texts for. New words as in 4.2 (Q-1). No other new or changed text; no line about the order above the list |
| D-11 | The three pages keep their width of at most 960 px (the staff lists use 1200 px)                                                                                  |
| D-12 | Departments have no state, so they get no badge. A disabled category in a department's list keeps the words "{назва} (вимкнена)"                                  |

## 4. Functional behaviour

No rule, state, transition, role or permission changes. Only the platform administrator sees these pages; everybody else sees "No access" as today. A **computer** is a window 1024 px wide or wider, a **phone** is narrower.

### 4.1 What every entry shows

Entries stand in the same order as before, the same on both widths. No fact or action is dropped.

| Page              | Facts                                                   | Buttons, in this order                                                             |
| ----------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Categories        | Name; examples; main department; state                  | Enabled: "Редагувати", "Вимкнути". Disabled: "Редагувати", "Увімкнути", "Видалити" |
| Departments       | Name; every category that uses it, or "Немає категорій" | "Редагувати", "Видалити"                                                           |
| Rejection reasons | Name; state                                             | Enabled: "Редагувати", "Вимкнути". Disabled: "Редагувати", "Увімкнути"             |

The name a screen reader hears for a button stays "{дія}: {назва}". A button being enabled shows that it is busy and ignores a second press, as before.

### 4.2 Table (computer)

Column headers, left to right. The first column names the row. `*` marks a new text (D-10); the other headers use existing texts.

| Page              | Columns (`uk`)                                   | Columns (`en`)                                         | Table name (existing text)             |
| ----------------- | ------------------------------------------------ | ------------------------------------------------------ | -------------------------------------- |
| Categories        | Категорія*, Приклади, Головна служба, Стан, Дії* | Category*, Examples, Main department, Status, Actions* | Категорії / Categories                 |
| Departments       | Служба*, Категорії, Дії*                         | Department*, Categories, Actions*                      | Служби / Departments                   |
| Rejection reasons | Причина*, Стан, Дії*                             | Reason*, Status, Actions*                              | Причини відхилення / Rejection reasons |

- Text breaks inside its cell; buttons may wrap onto more lines in their cell; the page never scrolls sideways.
- Rows are not links and have no hover look or pointer cursor.

### 4.3 Cards (phone)

One card per entry, with the facts and buttons of today in today's order: the name as a heading, the labelled facts, the buttons. The only visible change is that the value of "Стан" is the badge. The cards form one list with the table's name. No column headers.

### 4.4 Badges

| Word                | Colour                      | Icon  |
| ------------------- | --------------------------- | ----- |
| Увімкнена / Enabled | green (the "resolved" tone) | tick  |
| Вимкнена / Disabled | neutral (as on "Routes")    | cross |

The icon is silent for a screen reader.

### 4.5 States

- Loading, failed reading with "Спробувати ще раз", unknown city, cities loading or failed, "No access": as before, with no table, column headers or cards.
- No entries: the existing empty message and the "Add" button (and on reasons the two notes); no table, column headers or cards.
- Success and failure messages, their place and when they go: as before.

### 4.6 Width changes and focus

Only the table or only the cards are in the page at one time. Changing the width sends no request and loses no message, open window, typed text or refusal shown in a window.

| Where the focus is when the width passes 1024 px            | Where it is afterwards            |
| ----------------------------------------------------------- | --------------------------------- |
| A button of a row or card                                   | The same button of the same entry |
| "Add", a tab, another control outside the list, the heading | Unchanged                         |
| In an open window                                           | Unchanged; typed text stays       |

After a window that was opened from a row closes, and after an "Enable" ends, the focus goes where it would go without a width change; where that is a button of the entry, it is that button in the new shape; if the button or entry is gone, the page heading. It is never left on nothing (the page body).

Without a width change today's rules stay as they are on each page, including: departments always go to the heading after a finished action; categories and reasons only when the used button is gone.

## 5. Technical design

Presentation only. No module boundary, public contract, data ownership, service, configuration or migration changes.

| Module                                                                | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui` `DataList` and its CSS                                  | Additions with unchanged defaults: the order line and `onOpen` optional (without `onOpen` no press, pointer or hover); column widths settable (today columns 1 and 2 are fixed for a complaint number and a status); focus across the width change restored to the control that had it, not only to a link. With a story of rows that have buttons. The existing stories of the part and of the portal lists keep their expected results                       |
| `apps/admin-panel` `categories.tsx`, `departments.tsx`, `reasons.tsx` | Use the part. Return the focus after a window when the opening button was replaced (the browser cannot). Keep each page's own focus rule; do not unify them. Windows stay outside the part, so they are not rebuilt                                                                                                                                                                                                                                            |
| `screens/category-card.tsx`, `department-card.tsx`, `reason-card.tsx` | Give cells and card content from the same facts and buttons. `Badge` for the state (the tones `resolved` and `neutral` exist)                                                                                                                                                                                                                                                                                                                                  |
| `panel.module.css`                                                    | No card inside a card on a phone. `.card` and `.cards` may still serve other pages                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/i18n`                                                       | The four column headers in `uk` and `en`, in a new group of their own: `complaint-texts.spec.ts` wants every text under `admin` and its groups in the approved tables of older specifications                                                                                                                                                                                                                                                                  |
| Stories                                                               | Lookups by the role `article` at computer width become rows; expected facts stay. Checks that nothing is listed (`departments.stories.tsx`, `reasons.stories.tsx`) must look for rows and tables too, or they pass without checking. `reasons.stories.tsx` is over 700 lines: split when touched. Checks at 360, 1023, 1024 and 1280 px, forced colours and Tab walk are requested in the stories themselves, and each must really play at the width it claims |
| `tests/e2e/src/admin-categories.spec.ts`                              | Counts `article`; adapt to rows. Not run (D-04)                                                                                                                                                                                                                                                                                                                                                                                                                |

No new dependency, nothing loaded from another site. No help article mentions cards or tables of these pages, so none changes.

## 6. Non-functional requirements

| Area                   | Target                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Accessibility (NFR-03) | WCAG 2.2 AA: no automated violation; text 4.5:1; focus frame, icons and button edges 3:1; keyboard only; forced colours |
| Widths (NFR-02)        | No sideways scroll from 360 to 1920 px; also 320 px with larger text spacing, and 200% zoom                             |
| Weight (NFR-05)        | Compressed JavaScript plus CSS of the panel at most 10 kB above `77833be`                                               |

Security, server performance, reliability and observability: not touched.

**Judged by the human, not by checks:** whether the tables look good and are dense enough (three buttons at 1024 px); what a real screen reader says.

## 7. Open items

| ID  | Question                                                                                                                                                                      | Recommended answer                                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Q-1 | The tables need headers, but the slice changes no texts. Are four new words allowed: "Категорія", "Служба", "Причина", "Дії" ("Category", "Department", "Reason", "Actions")? | Yes. A column without a header is unclear to everybody, above all with a screen reader. The criteria are written this way |

After the approval, outside the criteria: `PROJECT-SPECIFICATION.md` 3.9 to 3.14 are refreshed after acceptance.

## 8. As built

- Built as specified. The three cards became one part, `screens/entry-list.tsx`, which gives a table and cards from the same facts and buttons; `category-card.tsx`, `department-card.tsx` and `reason-card.tsx` are gone.
- `use-focus-back.ts` gives the focus back after a window when its button was replaced or is gone; each page's own focus rule runs after it and wins.
- `DataList`: `order`, `onOpen` and `widths` are optional; the focus returns to the same link or button. The portal lists pass what they passed before.
- A department that is not known is left out of a card, as before, and is an empty cell in the table.
- Without a width change one thing is better than before: if the entry of an open window is gone, cancelling leaves the focus on the heading and not on nothing.
- The runner has three new checks: a list without entries, a real mouse over entries (`still`), windows and answers across widths (`rounds`).
- The journey `admin-categories.spec.ts` is adapted and was not run.
