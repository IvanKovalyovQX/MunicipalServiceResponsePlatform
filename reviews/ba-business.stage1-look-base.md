# Business analysis: stage1-look-base (slice 10a)

Date: 2026-12-28. Lens: business and requirements. Documents, code and stories were read. Nothing was started and no test was run.

## 1. Inputs reviewed

- Task: SLICES.md rows 10a to 10d and last paragraph; `docs/specs/stage1-look-base/proposal.html` (source); owner's remark HC-2 in `reviews/human-check.stage1-human-check.md`.
- `docs/app-core/REQUIREMENTS.md` (all), `TESTING.md` section 5, `docs/PROJECT-SPECIFICATION.md` (sections 3.9, 9 and search hits), `docs/help/`.
- Code: `packages/ui/src` (styles, buttons, fields, header, page, statuses), `packages/map/src/colours.ts`, headers and sign-in screens of the three applications, texts in `packages/i18n`, the story runner, selectors of `tests/e2e`.

**Not inspected:** the proposal as displayed in a browser, English texts of the proposal (it has none), emails, the inside of the map, queue, moderation and admin screens beyond their styles and status marks.

## 2. What a user gets from 10a, and what must not change

**Gets:** one clear look in all three applications: larger headings, consistent buttons and fields, statuses told apart by colour, icon and word, a header with a mark, and finished sign-in pages. Because `packages/ui` is shared, every other page also gets the new colours, buttons and fields.

**Does not get:** new layouts. After 10a the map, complaint pages, staff lists and admin lists have new parts in the old arrangement. The owner should be told this before looking, or 10a will seem unfinished.

**Must not change**

| What                                                                                              | Evidence                                                                             |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Actions, rules, messages, routes, return after sign-in                                            | `sign-in-screen.tsx`, `sign-in-pages.tsx`, `pages.tsx`                               |
| Texts, except those agreed in Q-1 to Q-3                                                          | Stories and journeys find controls by their names                                    |
| Links in each header, by role; "Sign out" in the panel header and on the first page of the portal | `site-header.tsx`, `access.ts` (`menuFor`), `panel-page.tsx`, `home-screen.tsx`      |
| WCAG 2.2 AA, keyboard order, visible focus, announcements, focus on the page heading              | `alert.tsx`, `page.tsx`, NFR-03                                                      |
| Both languages and 360 px                                                                         | `packages/ui/.storybook/test-runner.ts` checks each story at 360 and 1280 px in both |

**Later steps**

| Step        | Belongs there                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 10b         | Floating search and panel, bottom sheet, object window, category cards, complaint page with "What was done" first, map colours |
| 10c         | Side menu, table with the complaint beside it, filter chips                                                                    |
| 10d         | Admin side menu, tabs, tables, "Enabled/Disabled" as badges                                                                    |
| No step yet | Help pages, account page. 10a gives them the new parts; if they need a layout of their own, name a step                        |

## 3. Requirement quality

| Requirement                                          | Assessment                                                                                                                                                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Improve UI/UX, terrible right now"                  | Untestable as written. Split in section 6 into measurable criteria and one approval by eye                                                                                                                       |
| "Best practices of progressive companies"            | Untestable. The agreed proposal is the reference                                                                                                                                                                 |
| 10a: colours, type, buttons, fields, statuses, icons | Clear; the proposal gives values                                                                                                                                                                                 |
| 10a: "page frame"                                    | Ambiguous: the proposal's staff and admin frame is a side menu, which SLICES.md puts in 10c. Read as: header and page width only                                                                                 |
| 10a: "sign-in pages"                                 | Ambiguous. Read as: every page used before being signed in (sign-in, registration, email confirmation, password recovery and setting, second factor, recovery codes, access request, "set up 2FA in the portal") |

## 4. Where the proposal invents or contradicts

REQUIREMENTS.md wins in every row.

| #    | Proposal                                                                                                                    | Product or requirement                                                                                   | Step                         |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------- |
| C-1  | At narrow widths the header menu disappears; the phone shows one user icon, no language switch and no "My complaints"       | NFR-01, NFR-02, HIS-06. All links and the switch are in the header today                                 | **10a**                      |
| C-2  | Staff and admin frames have no language switch and no "Sign out"; the staff menu lacks the first page and "Access requests" | NFR-01, STF-03; both exist                                                                               | **10a** keeps them; 10c, 10d |
| C-3  | Short names "Портал" and "Панель"                                                                                           | "Портал працівників", "Панель адміністратора"; the help uses the full names                              | **10a**, Q-3                 |
| C-4  | New sign-in texts: a subtitle, "або поштою", "Ще немає запису? Зареєструватися"                                             | Not in the product; the link is "Створити обліковий запис"                                               | **10a**, Q-2                 |
| C-5  | Google always shown; Diia as prominent as Google                                                                            | Google is shown only when enabled (`googleEnabled`); Diia only says "Coming soon" (AUTH-04)              | **10a**, Q-1                 |
| C-6  | No error, waiting or notice state; no "Rejected" status on any screen; no English                                           | These exist and must be designed (HIS-06, NFR-01)                                                        | **10a**                      |
| C-7  | Three tabs, "Звернення тут", "Мої", "Поруч"                                                                                 | CMP-01: two tabs, "Object history" and "My complaints"                                                   | 10b                          |
| C-8  | A side panel replaces the window; the first screen is already a district with buildings                                     | MAP-04, CMP-01: modal window. MAP-01: first the city with districts                                      | 10b                          |
| C-9  | A portal admin sees "Take"; "Overdue" filter; an overdue complaint without the mark stands second                           | Section 2: only an executor takes. PRT-01: filter by priority. SLA-02, SLA-03, PRT-02: marked and on top | 10c                          |
| C-10 | An icon for each category; length of a video                                                                                | Categories are free text made by the admin (ADM-06) and have no icon; no length is shown today           | 10b                          |

C-7 to C-10 do not affect 10a, but the owner agreed to a picture containing them. Agreement to the direction is not a change of these requirements.

**Contrast of the proposed colours** (calculated from the source with the WCAG formula):

- Text passes: the lowest pair is 5.16 (soft text on the tint); white on the main button 7.67; the four status pairs 6.36 to 7.03.
- Field border: 3.33 on white, but only **3.04** on the page background, against a limit of 3. No room for a lighter shade. Today it is 6.67 on white.
- Secondary button border: **1.76**; today it has the accent colour. WCAG does not demand a border when the text identifies the button, but the button becomes harder to notice.
- The tint that marks the current page or language differs from white by only 1.17, so it cannot be the only sign.

## 5. Task against specification and code

- **New:** neither REQUIREMENTS.md nor PROJECT-SPECIFICATION.md describes the look. No requirement has to change for 10a.
- **Exists already, to be extended:** shared colours, buttons, fields, header and `StatusBadge`. Today "Waiting" and "In progress" look identical; only "Resolved" and "Rejected" differ (`complaints.module.css`). Priority already has a flag and a word.
- **Not everything is shared:** the staff portal and admin panel have their own card and mark styles, `packages/map/src/colours.ts` repeats the old ink colour, and `map-screen.module.css` has a fixed background. Changing the shared colours alone leaves old shades behind.
- **Drift:** TESTING.md section 5 requires appearance snapshots of about 40 pages. I found none in the stories or tests. The code is behind the document. Recommendation: do not start them in 10a, because 10b to 10d change the pages again; decide after 10d.
- PROJECT-SPECIFICATION.md 3.9 describes the panel header correctly.

## 6. Proposed acceptance criteria

P1: must be met. P2: should be met.

| AC  | Criterion                                                                                                                                                                                                                                           | IDs                                        | Priority |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | -------- |
| 1   | Text has a contrast of at least 4.5:1; field borders, icons that carry meaning and the focus frame at least 3:1, on every background where they are used, also on hover. Inactive controls are exempt                                               | NFR-03                                     | P1       |
| 2   | In all three applications: page heading 28 px (24 px or more at 360 px), body text and text in fields at least 16 px, no text under 14 px                                                                                                           | NFR-03                                     | P2       |
| 3   | Main, secondary and dangerous buttons look the same in all three applications, are at least 44 px high, and show normal, hover, focus, waiting and unavailable states                                                                               | NFR-03                                     | P1       |
| 4   | Every field has a visible label, is at least 44 px high, and shows an error by text and border, not by colour alone. Hint and error are still read out with the field                                                                               | NFR-03                                     | P1       |
| 5   | "Waiting", "In progress", "Resolved" and "Rejected" each have their own colour and icon beside the word, and look the same for residents and staff. The icon is not read out. "Priority" keeps its flag and word and cannot be taken for "Rejected" | NFR-03, SLA-03, HIS-06                     | P1       |
| 6   | Each header shows the mark, the application name and the same links as before for every role, the language switch, and "Sign out" where it is now. The current page is marked by more than colour. At 360 px all of them can be seen and used       | NFR-01, NFR-02, ROLE-02                    | P1       |
| 7   | All pages used before sign-in (section 3) share one frame in the three applications. Every notice, error, hint and link of today is still there. Google appears only when enabled; Diia says "Coming soon"                                          | AUTH-01 to AUTH-04, STF-01, STF-04, STF-05 | P1       |
| 8   | On these pages the keyboard order follows the visible order, and focus and messages behave as before                                                                                                                                                | NFR-03                                     | P1       |
| 9   | Routes, actions and texts are unchanged except the agreed texts. Existing journeys and stories pass; an expectation changes only for an agreed text or order                                                                                        | NFR-01, AUTH-05                            | P1       |
| 10  | At 360 and 1280 px, in Ukrainian and English, no page scrolls sideways and no text or control is cut off or covered; at 200% zoom the pages before sign-in stay usable                                                                              | NFR-01, NFR-02, NFR-03                     | P1       |
| 11  | Pages of 10b to 10d and the help keep every control, and show no colours of the old look outside the map drawing                                                                                                                                    | NFR-02, NFR-03                             | P1       |
| 12  | Fonts and icons come from the application or the device, never from another site; a district map stays within the limit of NFR-05                                                                                                                   | NFR-05                                     | P2       |

**Judged only by the owner's eye:** whether it looks finished and trustworthy, whether colours and spacing are pleasant, whether the three applications look like one family. This is one recorded yes or no per page, not a criterion for testers.

## 7. Texts and help

- Only sign-in texts can change (Q-1, Q-2). Every new text comes in `uk` and `en` together.
- Help articles need no change if the names stay (Q-3). `staff-access` names "Забули пароль?" and "Подати запит на доступ"; `panel-first-steps` says the language buttons and "Help" are at the top of the page. Both stay true in 10a. The side menu of 10d will make the second one wrong (DOC-05).
- The articles contain no pictures.

## 8. How the owner sees and approves

1. **Early look:** when the residents' sign-in page and one page with all buttons, fields and statuses are ready, show pictures before the rest is built. A change of taste is cheap then.
2. **Final look:** one local page with before and after side by side, same page, data and width. Take the "before" pictures from commit `bc5cff7` before the code changes. Proposed set: three sign-in pages, registration, second factor, residents' map, one complaint, staff list, admin categories; at 1280 and 360 px in Ukrainian, sign-in pages also in English; one page with a field error.
3. Mark the pages of 10b to 10d "new parts, old layout".
4. The owner answers "yes" or "change this" for each page, then may click through the running product. Only the pages of 10a can block 10a; other remarks go to 10b, 10c or 10d.

## 9. Main risks

1. The owner expects the proposal and sees old layouts after 10a.
2. Following the proposal literally removes the menu and language switch on phones (C-1, C-2).
3. A shared change damages a page nobody looks at (AC-11).
4. Light borders fall below the limit on the page background (AC-1).
5. The proposal is later treated as approval of changed rules (C-7 to C-10).

## 10. Questions for the owner

**Q-1. What comes first on the residents' sign-in page?** Today: email and password, then Google and Diia. The proposal puts Google and Diia first, but Diia only answers "coming soon".
Recommended: Google first, then email and password, Diia last. Google is the shortest way in, and nobody should start with a button that does not work yet. Consequence: the keyboard order changes with it.

**Q-2. May the sign-in page get new words?** The proposal adds a subtitle, "або поштою" and "Ще немає запису? Зареєструватися".
Recommended: add only "або поштою" ("or by email"), shown when Google is available; keep the other texts. The divider needs a word; the rest says nothing new. Consequence: one new text in two languages.

**Q-3. Do the applications keep their full names, with the map pin as a temporary mark?** The proposal shortens two names to "Портал" and "Панель".
Recommended: yes, full names and the pin. The names tell people which application they are signing in to, and the help uses them. A city emblem or a real logo can replace the pin later.

Defaults that need no answer unless the owner objects: the meaning of "page frame" and "sign-in pages" in section 3, "Forgot your password?" stays after the password field, light look only.

## 11. Lower-priority notes

- HC-1 (unclear message when two recovery codes are pasted) is in the backlog and stays out of 10a, although its page gets the new look.
- In the proposal "Forgot your password?" stands between the two fields, which adds a stop for keyboard users.
- The sample category names of the proposal differ between its own screens; they are not a proposal to rename categories.

## 12. Verdict

**MINOR QUESTIONS.** No requirement blocks 10a. Q-1 to Q-3 have safe recommended answers and can be settled together with the approval of the criteria.
