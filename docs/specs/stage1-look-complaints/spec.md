# Specification: stage1-look-complaints (slice 10b-3)

**Tier:** Standard (`risk.md`). Oracle: `acceptance-criteria.md`.

**Sources,** in order of authority: `REQUIREMENTS.md` (HIS-04, HIS-06, HIS-07, LIF-09, PRV-01, PRV-02, PRV-04, PRV-06, PRV-07, NFR-01 to NFR-05), `reviews/reconcile.stage1-look-residents.md`, `reviews/ba-technical.stage1-look-residents.md`, `reviews/ba-business.stage1-look-residents.md`, `risk.md`, the specifications of `stage1-look-base`, `-map` and `-object`, their backlogs. Code compared with: `98693f0`.

## 1. Goal and user value

A resident who follows a complaint reads it today as one long column of facts, texts and photos with no clear parts: the result of the work and the button to reopen are easy to miss. After this slice every complaint page starts with what matters for its status, its parts are separate blocks, and "My complaints" and the account page have the same calm look as the map and the form.

## 2. Scope

**In:** "My complaints"; own, public and followed complaint pages in every status and state; reopening; earlier evidence; the account page; the "account deleted" page; the page that asks a guest to sign in; one colour fix in the form of a new complaint (C-13).

**Out:**

- **10c, 10d:** staff portal and admin panel, help pages. Residents have no help pages (D-8).
- The header, map, object window and form (done in 10b-1 and 10b-2), except C-13 and the link in the sent message (OI-1).
- The box that asks about account deletion: it looks and behaves as today. "Cancel" and Escape while the deletion is running is older behaviour, proposed for the backlog.
- Any new data, date, step, text, route, request, permission, contract, setting or dependency.
- From the proposal: the category as page heading, the headings "Що зроблено", "Що ви повідомили" and "Хід роботи", the step "Взято в роботу", two columns, the length of a video.

## 3. Decisions

Agreed by the human on 2026-12-29 (`reviews/reconcile.stage1-look-residents.md`).

| ID  | Decision                                                                                                                           | Here          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| D-1 | Phone header in two rows                                                                                                           | done in 10b-1 |
| D-2 | Phone: map above, panel below                                                                                                      | done in 10b-1 |
| D-3 | Three slices; 10b-3 is the complaint pages and the account                                                                         | section 2     |
| D-4 | Computer: the map moves to show a clicked object                                                                                   | done          |
| D-5 | Resolved: what was done, reopening, what was reported, dates. Rejected: the reason first. Otherwise: what was reported, then dates | 4.2           |
| D-6 | Only the dates known today (submitted, resolved, reopened); add no data                                                            | 4.3           |
| D-7 | Object window and form on a phone                                                                                                  | done in 10b-2 |
| D-8 | Account page in this slice, help pages in 10c and 10d                                                                              | 4.6           |

Defaults of the reconciliation that apply: no animation, no fixed bar; the form keeps everything it has today.

## 4. Layout and behaviour

Phone: narrower than 768 px. Computer: 768 px or wider. No role or permission changes.

### 4.1 Common values

| Property                                   | Value                                                                                                       |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Column of the complaint pages              | one column, window less 16 px at each side, content at most 640 px, centred (328 px at 360, 640 px at 1280) |
| Column of the account pages                | content at most 448 px, centred, as today                                                                   |
| Page heading                               | 24 px on a phone, 28 px on a computer (10a); block headings 20 px, headings of one earlier closing 18 px    |
| Block                                      | white, 1 px `--line` edge, radius `--radius-card`, 16 px inside                                             |
| Between blocks                             | 16 px                                                                                                       |
| "Докази виконання" of a resolved complaint | the same block with a 2 px `--resolved-ink` edge                                                            |
| List entry ("My complaints")               | 1 px `--line` edge, `--radius`, 12 px inside, 8 px between (the cards of 10b-2)                             |
| Buttons and lone links                     | at least 44 px high; on a phone the buttons of these pages are as wide as what holds them                   |

### 4.2 Order on a complaint page

Top to bottom, which is also the order in the code, for reading and for Tab. A part with nothing to show is absent: no empty block.

| #   | Part                                                                                                                    | Own page                            | Public page                            |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------- |
| 1   | Heading                                                                                                                 | "Звернення № N"                     | "Звернення"                            |
| 2   | Link "Мої звернення"                                                                                                    | always, when the complaint is shown | none, as today                         |
| 3   | Status                                                                                                                  | all                                 | all                                    |
| 4   | "Зараз неможливо показати файли."                                                                                       | when files cannot be read           | the same                               |
| 5   | Reason block: "Причина відхилення: …", "Коментар"                                                                       | rejected                            | page is not public                     |
| 6   | Facts: "Категорія", object (link), "Район", labels as today                                                             | all                                 | all                                    |
| 7   | "Докази виконання": comment, files, marks, note on hidden evidence                                                      | resolved                            | resolved; no comment                   |
| 8   | **Action place:** reopening (own), joining (public)                                                                     | 4.4                                 | 4.5                                    |
| 9   | "Опис" block: description, or the note that stands for it; marks; "not shown" notes; failed files; the resident's files | all                                 | all                                    |
| 10  | Dates                                                                                                                   | 4.3                                 | 4.3                                    |
| 11  | "Попередні докази виконання", as today                                                                                  | when there are earlier closings     | the same, without comments and reasons |
| 12  | Note on hidden evidence, when not in part 7                                                                             | not used                            | see below                              |

- The note "Частина доказів виконання не показується." or "Докази виконання не показуються." speaks of all closings together. On a resolved complaint it stands in part 7, also when that part then holds only the heading and the note; only when part 7 has a file to show **and** there are earlier closings does it stand after part 11. On a complaint that is not resolved it stands after part 11.
- The status of a reopened complaint is "Очікує" or "У роботі": it has no part 7, its old result is only in part 11, so it cannot be read as the present result.

**Followed rejected complaint of another resident:** heading "Звернення", status, reason block, "Категорія", dates, the warning "Якщо ви припините стежити, …", "Не стежити", and the error of a failed attempt. Nothing else (HIS-07).

### 4.3 Dates (D-6)

One block, one line per event, oldest first, with today's texts "Подано {дата}", "Вирішено {дата}", "Повторно відкрито {дата}". Two closings on the same day are told apart by the time, as today. The block has no heading. The facts (part 6) are a block too; "Попередні докази виконання" is none and keeps today's look. The object link in the facts stands on its own line, so it is at least 44 px high. The one line of dates under the status is gone from the complaint pages.

| View                 | Dates shown                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Own page             | submitted; every closing (earlier and present); every reopening                                                                                                           |
| Public page          | submitted; every closing that the public answer has (one whose evidence is all hidden is missing there). **No reopening date:** the answer has none, and no data is added |
| Followed             | "Подано" and "Відхилено {дата}", as today                                                                                                                                 |
| "My complaints" list | "Подано · Вирішено", one line, as today                                                                                                                                   |

There is no date of taking into work and, on the own page, none of rejection.

### 4.4 Reopening (LIF-09)

- The action place is **one and the same element** of the page for every status: same parent, same position, not wrapped differently by status. Reopening keeps its message and the focus when the status changes under it (`risk.md` G-1).
- Content as today: "Ви можете повторно відкрити звернення до …" with the button "Відкрити повторно"; the form; "Строк для повторного відкриття минув …"; "Ваше звернення відкрито повторно.". The action place is not a block of its own; the form keeps its own edge.
- The reason, the limit, the double-click guard, the messages of failure and the kept draft do not change.

### 4.5 Joining

Same place (part 8), so on a resolved page it follows "Докази виконання". Content as today: "У мене та сама проблема" or "Не стежити" with "Ви стежите за цим зверненням.", the link "Ваше звернення" for the author, "Увійдіть, щоб стежити за цим зверненням." for a guest on an active complaint, errors. The button keeps the focus after use. On a resolved complaint "Не стежити" disappears after use, and today the focus falls to the page: this slice moves it to the page heading.

### 4.6 "My complaints", account, account deleted

- **"My complaints":** column of 640 px; each complaint is a card; inside, today's order: number link (first link of the entry), category, object, status, dates, rejection reason, failed-files note. Order of complaints and "Показати ще" as today. Only the link opens the complaint.
- **Account:** one block with "Електронна пошта", "Стан адреси" and "Вийти"; 32 px below it, outside the block, "Видалити обліковий запис". A sign-out error stays at the top.
- **Account deleted:** one block with the text and the link "До карти міста". It is not the centred card of the pages before sign-in (10a spec 3.1); the header stays; the heading takes the focus as today.
- **Guest** on "My complaints" or an own page: heading "Мої звернення", "Увійдіть, щоб побачити свої звернення.", "Увійти". No block (10a AC-05: no card on a no-access page).

### 4.7 States

| State                 | What is shown                                                                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Loading               | today's "Завантажуємо…" or "Завантаження звернень…" under the heading                                                                   |
| Failed                | today's text and "Спробувати ще раз"; data already on screen stays, as today                                                            |
| Empty list            | "Ви ще не подавали звернень."                                                                                                           |
| Not found             | "Такого звернення немає або воно не є публічним."; a guest on a public address also gets "Якщо ви стежите за цим зверненням, увійдіть." |
| Files unavailable     | part 4                                                                                                                                  |
| Waiting / In progress | parts 3, 6, 8 (public), 9, 10, 11                                                                                                       |
| Resolved              | parts 3, 6, 7, 8, 9, 10, 11                                                                                                             |
| Rejected              | own: 3, 5, 6, 9, 10, 11; public: not found, or the followed view                                                                        |

## 5. Technical design

No service, contract, schema, configuration, permission or event change; no migration; going back is a revert. Queries, redirects and sign-in handling in `complaint-pages.tsx` and `account-pages.tsx` do not change.

| Part             | Files                                                                                                                                     | Change                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Complaint view   | `packages/ui/src/complaints/complaint-view.tsx` (residents only)                                                                          | new order, blocks, dates list (a new small part here), fixed action place     |
| Followed view    | `followed-view.tsx` (residents only)                                                                                                      | order, blocks                                                                 |
| Screens          | `apps/citizen-web/src/complaint-screens.tsx`, `account-screen.tsx`                                                                        | link under the heading, column width, `cards` on the own list, account blocks |
| Page frame       | `packages/ui/src/page.tsx`, `form.module.css`                                                                                             | optional column of 640 px; today's widths stay the default                    |
| Styles           | `complaints.module.css`                                                                                                                   | new classes only                                                              |
| Reopening        | `apps/citizen-web/src/reopening.tsx`, `reopen-form.tsx`                                                                                   | full-width buttons on a phone; no change of logic                             |
| Form link (C-13) | `form.module.css`, rule limited to the residents' windows: the form, and the guest's link in the tab "Мої звернення" of the object window | colour of links                                                               |

**Shared parts, which must look as before:**

- With the staff portal (complaint card, waiting list, moderation, evidence): `StatusBadge`, `Dates`, `Description`, `MediaGallery`, `EarlierEvidence`, `Details`, `Actions`, `.dialog`, tokens, and the classes `.block`, `.note`, `.round`, `.form`, `.gallery`, `.list`, `.link`. Do not change them; add new classes or variants whose default is today's look. "Докази виконання" and "Попередні докази виконання" keep their words.
- With the object window (10b-2): `OwnComplaints`, `Dates`, `.link`, `.cards`, `PagedList`. Unchanged.
- Names used by the journeys stay: lists "Докази виконання", the section of "Попередні докази виконання", the object link in `main` whose text is the object's name only, `[data-entry]` with one first link.

**New rules of width** use one `min-width: 768px` query on top of the phone style, so no width falls between two layouts (backlog m-5).

## 6. Non-functional requirements

`AC-NFR-01` contrast and forced colours, `-02` order and focus, `-03` sizes, `-04` change of size, `-05` weight (baseline: gzip size of built JavaScript plus CSS of each application at `98693f0`, taken before code changes). Real Safari, screen reader speech and a real phone stay with 9e-2.

## 7. How the product owner judges the look (not a criterion)

1. Before code: pictures from `98693f0`.
2. Early look: a resolved own page and the account page at 360 × 640 and 1280 × 800.
3. Final look: one local page, before and after side by side, at both sizes in Ukrainian: "My complaints" (full, empty); own page waiting, resolved, reopening form, reopened, rejected; public page resolved (guest) and waiting (other resident); followed; account; deletion question; account deleted. The resolved own page and the account also in English. A portal complaint card and moderation form, where no change is expected.
4. The human answers "yes" or "change this" for each.

## 8. Texts

**No new and no changed text** in `uk` or `en`. Existing texts in a new place:

| Key                  | uk                         | en (existing)          | New place                                                             |
| -------------------- | -------------------------- | ---------------------- | --------------------------------------------------------------------- |
| `report.description` | Опис                       | as in the form         | heading of the block "what was reported"                              |
| `complaint.evidence` | Докази виконання           | Evidence               | also over the note alone when all evidence is hidden                  |
| `reopening.on`       | Повторно відкрито {{date}} | as in earlier evidence | also a line of the dates block (own page)                             |
| `complaint.mine`     | Мої звернення              | My complaints          | the back link moves from the end of the own page to under the heading |

## 9. Accepted criteria and backlog

**Replaced criteria: none.** Complaints AC-70 to AC-73, moderation AC-47 to AC-53 and 10a AC-01 to AC-07 stay true: same texts, notes and actions, another order. The limits "these pages look as before" of look-base AC-07, look-map AC-08 and look-object AC-08 held for their own slices.

| Remark                                        | About                                                 | Here? Why                                                  |
| --------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| object B-u1                                   | after sending, no link to "My complaints"             | **yes** (OI-1, agreed): link in the sent message           |
| object B-u3                                   | "Увійти" in the browser's blue in the form            | **yes** (C-13): breaks the one look of 10a, one style rule |
| object m-6                                    | story `Reopening/FieldInLowWindow` passes on old code | **yes**, test plan                                         |
| object m-5                                    | no layout between 767 and 768 px                      | no for the old windows; new rules avoid it (section 5)     |
| object r-2, B-u2, B-2, m-1, m-2, m-4, r-1, D1 | form, map, search, checks                             | no: not these pages                                        |
| map A-4                                       | focus after "Show more"                               | done in 10b-2; kept on "My complaints"                     |
| map T-B-2                                     | 3 px sideways at 320 px with 200% text (map page)     | no: map page; these pages are held to AC-NFR-03            |
| map A-3, A-6, T-B-4, S-1                      | map                                                   | no: not these pages                                        |
| base CR-5                                     | terms in the facts are 15 px                          | stays: decided by the human                                |
| base T-B-1, N-2, N-3, N-4, CR-2, CR-3, CR-6   | header, focus frames, checks                          | done in 10b-1 and 10b-2                                    |
| base CR-4, T-B-2, T-B-3                       | portal and panel                                      | no: 10c, 10d                                               |

**Proposed for the backlog, not this slice:** "Скасувати" and Escape stay active while the account is being deleted; a person may think they cancelled (`risk.md` G-4).

## 10. Test-only items for the test plan (not criteria)

| What                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------- |
| A story whose page changes status during `reread`, for success, "changed" and "expired"; the message keeps the focus (`risk.md` G-1)     |
| Backlog m-6: make `Reopening/FieldInLowWindow` fail on the old code                                                                      |
| Stories for: all evidence hidden; some hidden with earlier closings; rejected with earlier closings; long e-mail; the sizes of AC-NFR-03 |
| Stories of all three applications in both languages; complaint and reopening journeys in Chromium and WebKit; portal pictures            |
| Public and followed pages render no field that they did not render before                                                                |

## Choices made in this spec

Not decided by the human word for word. Approving the criteria confirms them; change any that is wrong. Each recommendation is what the spec and criteria now say.

| #    | Choice                                                                                                                 | Recommendation and reason                                                           | Other way                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------- |
| C-1  | One column of at most 640 px on a computer                                                                             | Yes: the agreed order stays one line of reading                                     | two columns, as in the proposal  |
| C-2  | The block "what was reported" gets the heading "Опис"                                                                  | Yes: it separates it from the evidence, also for a screen reader; no new text       | no heading                       |
| C-3  | Dates: one line each, oldest first, without a heading, on complaint pages                                              | Yes: reads as a story; no new text. Some dates repeat those in the earlier evidence | newest first, as in the proposal |
| C-4  | Earlier evidence comes after the dates                                                                                 | Yes: it is history, and must not look like the present result                       | before the dates                 |
| C-5  | Joining takes the place of reopening: above "Опис", after the evidence if resolved                                     | Yes: it is the main action of a public page                                         | at the end                       |
| C-6  | Status and facts at the top, labels as today; a rejection reason between status and facts                              | Yes: the reason comes first, and the reader still knows which complaint it is       | facts in one line without labels |
| C-7  | "Мої звернення" moves under the heading of the own page                                                                | Yes: found without scrolling                                                        | keep at the end                  |
| C-8  | The evidence of a resolved complaint has a green edge                                                                  | Yes: the result is seen first; the heading says it without colour                   | same edge as the others          |
| C-9  | A card in "My complaints" opens only by its number                                                                     | Yes: as today and as in the object window                                           | the whole card is a link         |
| C-10 | On a phone the buttons of these pages are full width                                                                   | Yes: as "Надіслати" in the form                                                     | natural width                    |
| C-11 | "Видалити обліковий запис" stands apart, below the block                                                               | Yes: it is not pressed by mistake for "Вийти"                                       | keep both in one row             |
| C-12 | The deletion question is not restyled                                                                                  | Yes: it has the look of 10a, and the box is shared with staff                       | full-width buttons               |
| C-13 | The blue "Увійти" in the form of a new complaint, and the same link of a guest in the object window, are repaired here | Yes: one style rule                                                                 | leave in the backlog             |

## 11. Open items

None. Answered by the human on 2026-12-29:

- **OI-1:** yes. The message after sending has the link "Мої звернення" (existing text) above "Закрити". It closes the window by opening the page "Мої звернення"; nothing is asked, because the draft has been sent. Changed part: the sent message in `apps/citizen-web/src/report-dialog.tsx`.
- **OI-2:** no rename. The heading stays "Докази виконання".

## 12. As built

Accepted by the human on 2026-12-29. Results: `traceability.md`.

- **Parts:** `Block`, `LoneLink` and `Apart` in `packages/ui`. The place of the action is on the page for every status, so what stands in it survives a change of the status.
- **Not in the plan:** the waiting page (`complaint-pages.tsx`) has the narrow column too, so that the heading does not jump when the page has loaded. The cards of all lists of complaints have the white surface. "Відкрити повторно" keeps its own width on a computer.
- **Found at acceptance:** the number links on "Мої звернення" were 24 px high; they are 44 px on that page. In the object window they stay as accepted in 10b-2.
- **Frame of the focus:** the object link stands lower than planned, so that its frame does not cross its label.
- **Service stopped during reopening (human's decision, S-1):** when it is not known whether the request went through, the page says "Не вдалося підтвердити, що зміни збережено…". "Звернення не відкрито повторно…" appears when the request fails and the page can still be read. AC-02 is met by the second case; the first is older behaviour and stays.
- **Checks in every story** also cover blocks and cards in forced colours and a turned page without a window (`look-checks.ts`). A video player whose inner button has the focus is left to the browser.
- **Known:** the minor remarks in `reviews/backlog.stage1-look-complaints.md`.
