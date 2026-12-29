# Spec: stage1-look-frame (slice 10c-1)

Staff portal: side menu, menu on a phone, "My profile", help pages. Comparison base: commit `9b57cd7`.

## 1. Goal and user value

Staff (executor, controller, portal administrator, platform administrator) get more room for their work and quick movement between sections. On a computer the sections stand in a column at the side. On a phone the tall header (245 px for an administrator, backlog T-B-3) becomes a short one with a button "Меню". "My profile" and the help pages get their new layout. Nothing a person can do changes.

**Sources,** in order of authority: `REQUIREMENTS.md` (NFR-01, NFR-02, NFR-03, NFR-05, ROLE-01, ROLE-02, ROLE-03, STF-04, DOC-01 to DOC-05), `reviews/reconcile.stage1-look-portal.md`, `reviews/ba-business.stage1-look-portal.md`, `reviews/ba-technical.stage1-look-portal.md`, `risk.md`, `../stage1-look-base/proposal.html` (values only; where it differs from this spec, this spec wins). Oracle: `acceptance-criteria.md`.

## 2. Scope

**In**

- The new frame on every portal page of a signed-in person, except an unknown address (4.1).
- Layout of: "My profile", help list and search, help article, "article not found", the public article for a signed-in person, "section not available".
- Session check, loading and the session warning together with the new frame.
- A shared part in `packages/ui` with its story, and the changes of the shared look checks.

**Out**

- The inside of the lists, the complaint, moderation, access requests and staff (10c-2 to 10c-5). They only stand in the new frame, and work and fit there.
- The admin panel and the residents' site: identical to `9b57cd7`. The panel's use of the shared part is a question for 10d.
- Pages before sign-in: they keep their header and layout.
- Skip link, print styles, a list of sections inside a long article, the sideways scroll of short help tables (help backlog B-04), any API, contract, permission or data change.

## 3. Decisions

| ID   | Decision                                                                                                                                                                                                                                    | Who                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| D-01 | Five slices; this is the first: frame, profile, help (P-1)                                                                                                                                                                                  | human                  |
| D-02 | On a phone a "Menu" button for all roles (P-2). For the signed-in pages of the portal only, it replaces "the header shows ... the links" and "none is hidden in a menu" of the locked AC-04 of `stage1-look-base`. That file is not changed | human                  |
| D-03 | The side menu starts at 1024 px                                                                                                                                                                                                             | default, not objected  |
| D-04 | The person's name, role and city stand in the menu                                                                                                                                                                                          | default, not objected  |
| D-05 | "My profile", "Access requests" and the language switch stay reachable; the full application name stays                                                                                                                                     | default, not objected  |
| D-06 | "Sign out" stays on "My profile", which still opens first after sign-in                                                                                                                                                                     | default, not objected  |
| D-07 | Labels are the existing texts. A new text comes in `uk` and `en` together                                                                                                                                                                   | default, not objected  |
| D-08 | A menu link does what the header link does today, also when that drops the filters of a list. Choosing the present address just closes the menu                                                                                             | coordinator (risk G-3) |
| D-09 | A staff window is modal and covers the menu, as today                                                                                                                                                                                       | coordinator (G-4)      |
| D-10 | An unknown address stays as today, without a menu, for everybody. No role links during the session check                                                                                                                                    | coordinator (G-5)      |
| D-11 | The content is not rebuilt when the menu opens or the width crosses 1024 px; menu links are router links                                                                                                                                    | coordinator (G-6)      |
| D-12 | After Back the menu is closed; a language change keeps it open with the focus on the language button; sign-out or another person in a second tab behaves as today, with a closed menu                                                       | coordinator (G-7)      |
| D-13 | The phone menu is not a dialog: it opens in the page flow under the header and is not modal                                                                                                                                                 | coordinator (G-8)      |

Taken from the direction of the approved proposal: each link of the menu has a small picture. For the menu this replaces DEF-2 of `stage1-look-base/spec.md` ("portal links have no icons"); no locked criterion says it.

## 4. Functional behaviour

### 4.1 Who has the menu

| Page and person                                                                                                           | Frame                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Signed in, any section, complaint, help page, "section not available"                                                     | Menu                                                                                                |
| Signed in, `/help/staff-access`                                                                                           | Menu, session warning as today                                                                      |
| Nobody signed in: sign-in, request access, code, set-up, recovery codes, forgotten and new password, `/help/staff-access` | Today's header: name and language. No menu, no button, no person                                    |
| Session being checked, or the check failed                                                                                | Today's header, the loading message or the error with "Try again". No role links. Not a card        |
| Unknown address, signed in or not                                                                                         | As today: header without menu, "Сторінку не знайдено". **No request is made to learn who is there** |

What the code does today: `NotFoundPage` passes no role and never asks `/me`, so it does not know who is there.

### 4.2 Contents and links

Order in the frame: pin mark with the full name (link to "My profile"), language switch, button "Меню" (phone only), links, person.

| Role                   | Links, in this order                                                       |
| ---------------------- | -------------------------------------------------------------------------- |
| Executor               | My profile, Complaints, Help                                               |
| Controller             | My profile, Complaints, Unrouted, Help                                     |
| Portal administrator   | My profile, Complaints, Unrouted, Moderation, Access requests, Staff, Help |
| Platform administrator | My profile, Complaints, Unrouted, Access requests, Staff, Help             |

Person: name; role (the existing role text); city name in the chosen language (none for a platform administrator). No units. No new label.

Current page: the link whose address is the address of the page has `aria-current="page"`, a background and bold text. A page below a section (a complaint, a help article) marks no link, as today. "Section not available" marks none.

Pictures are decoration (hidden from a screen reader): person, list, flag, eye, incoming request, group of people, question mark; three lines on the button. Own drawings.

### 4.3 Computer (1024 px and wider)

- The frame is a column at the left, 248 px wide, as high as the window, with a visible right edge: name, language switch, links one under another, the person at the lower end above a dividing line. No button. Nothing is above the content.
- The column stays in sight while the page scrolls. In a window lower than its content the column scrolls by itself, with the focus frame wholly visible.
- The page stands to the right of the column, from the left, 28 px from it, with today's maximum widths.

### 4.4 Phone (narrower than 1024 px)

- Header: row 1 the mark and name; row 2 the language switch at the left and "Меню" at the right. They share a row where they fit. At 360 px at most two rows and 115 px; at 320 px three rows and 170 px are allowed. Controls are at least 44 px high. The header scrolls away with the page, as today.
- "Меню" has that visible name in both states ("Menu" in English) and says opened or closed to a screen reader (`aria-expanded`). It has a visible edge.
- Pressing it shows links and person in the page flow under the header. The content moves down; nothing is covered, the page is not locked and scrolls to its end. It is not a dialog. **The focus stays on the button**; the next Tab goes to the first link.
- Order of Tab equals the order seen: name, language (two buttons), "Меню", links, then the page.

| Event, menu open                                     | Result                                                                     | Focus                                                                                    |
| ---------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| "Меню" pressed                                       | closes                                                                     | stays on "Меню"                                                                          |
| Escape with the focus anywhere in the header or menu | closes                                                                     | "Меню"                                                                                   |
| Escape with the focus in the page                    | menu unchanged                                                             | unchanged                                                                                |
| Link to another page                                 | page opens, menu closed, page starts at its top                            | the new heading                                                                          |
| Link whose address is the present one                | page stays, menu closed                                                    | "Меню"                                                                                   |
| Link to the same page without its filters (D-08)     | filters dropped as today, menu closed                                      | "Меню"                                                                                   |
| Name link                                            | as a link of the menu; on "My profile" the menu closes and the focus stays | heading, or the name                                                                     |
| Browser Back or Forward                              | menu closed                                                                | today's rule: the heading of another page; otherwise "Меню" if the focus was in the menu |
| Language changed                                     | stays open, texts change                                                   | the pressed language button                                                              |
| Session warning appears                              | warning lies over everything                                               | the warning; one Escape acts on it only; then back where it was, menu still open         |
| Session ends, or sign-out in another tab             | sign-in page, no menu, no name                                             | today's                                                                                  |
| Another person signs in in another tab               | today's reload of the person; no earlier name or link stays; menu closed   | today's                                                                                  |

Clicking or moving the focus outside does not close the menu.

### 4.5 Turning the width across 1024 px

- Widening: the column is shown, one set of links and one language switch. If the focus was on "Меню", it goes to the first link.
- Narrowing: the menu is closed. If the focus was on a link of the menu, it goes to "Меню".
- Anything else keeps the focus. The focus is never left on the page body. Typed text, a chosen file, a message about the last action, an open window and a playing video stay.

### 4.6 Typed text that is not saved

Opening, closing and Escape do not touch the page. Leaving through a menu link keeps what is kept today (actions and decisions on complaints, access decisions, a staff window) and loses what is lost today (for example the help search word, the filters in an address). The browser asks nothing inside the portal. Out of a modal window the ways are its own buttons, Escape, and the browser's Back; the menu cannot be used while it is open (D-09).

### 4.7 Page layouts

| Page                                                                         | Layout                                                                                                                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| My profile                                                                   | Heading; the facts (name, role, city, units) in one block with a visible edge; "Sign out" under it, with today's waiting and error states. Unit inactive: said in words  |
| Help list and search                                                         | One column at most 672 px: search field with hint, number found or "nothing found", the articles in one block with an edge, each line at least 44 px                     |
| Help article                                                                 | One column at most 672 px: "All help articles", the article in one block with an edge, related articles under it. Wide tables and commands scroll inside their own frame |
| Article not found                                                            | Same column, today's message and link                                                                                                                                    |
| Public article, signed in                                                    | As a help article                                                                                                                                                        |
| Section not available                                                        | Heading and today's text, default page width                                                                                                                             |
| Guest's public article, unknown address without menu, loading, session error | As at `9b57cd7`                                                                                                                                                          |

The article view and the search are shared with the panel; their own look does not change. Block and width are added by the portal.

## 5. Technical design

Module boundaries stay: a presentational part in `packages/ui`, roles and routes in the portal. No new dependency, API, contract, permission or data.

**Shared part** (new, with a story; usable by 10d, which is not built here): a frame that takes the application name, the language switch, the links, an optional block about the person, the label of the navigation and the text of the button. It knows no roles. One DOM tree for both widths: a `header` (banner) holding name, language, button and a panel with `nav` (named "Розділи порталу" / "Portal sections") and the person; then `main`. Only CSS and one width listener (focus and closing, 4.5) differ between the widths. The closed panel is not rendered visibly, so it cannot take the focus. `AppHeader`, `HeaderLinks`, `PageLayout` and shared style rules get variants only; their defaults do not change.

**Portal** (`apps/service-portal/src`)

- `portal-page.tsx`: takes the person (`StaffMe`) instead of the role; uses the frame when there is one, today's `AppHeader` otherwise. The same `main` element stays when the person appears, so the focus on the heading is not lost. Callers change accordingly.
- Menu state is per page and closes on every change of location (path or query).
- `useHeadingFocus` is not changed.
- `NotFoundPage`, `session.ts`, `Protected`, `access.ts`, `canOpen` and `work.tsx` are not changed; if they must be, the security pass of `risk.md` is reconsidered.
- `help-pages.tsx`, `home-screen.tsx`: layout of 4.7.
- `packages/ui/src/icon.tsx`: the new drawings.
- `packages/i18n`: one new key, "Меню" / "Menu".
- The person's name, role and city now stand on every signed-in page. They are the person's own data, already in `/me`; nothing is logged or sent.

**Shared checks** (`packages/ui/.storybook`), extended, never loosened, no story opts out; each extension is shown failing on a seeded fault and the result recorded in the pipeline report:

| Check                             | Change                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tab walk ("the focus jumps back") | Allow one step from the last stop in `header` to the first in `main`, only when the header lies wholly to the left of `main`. A header above the content (residents, panel, phone) keeps today's rule unchanged                                                                                        |
| Tab walk, scrolling places        | Look in `header` and its parts too, so a self-scrolling column is judged by its own scroll                                                                                                                                                                                                             |
| Narrow window (`squeezed`)        | Already looks at `header *`; include `header` itself. The menu stays inside `header`                                                                                                                                                                                                                   |
| Runner: "wider than its place"    | Add `nav`                                                                                                                                                                                                                                                                                              |
| Runner, new                       | After every change of size a story with the open menu opens it again, and fails if it cannot (R1); the centre of every visible control of the menu is hit by the control itself (R4); the focus across 1024 px (R6); a real Escape on the warning over an open menu (R7). Numbers as in `test-plan.md` |
| Stories                           | Side menu at 1280 and 1024; phone menu closed and open at 1023 and 360; low windows 1280 x 480 and 360 x 400; turns across 1024                                                                                                                                                                        |
| `TYPED_DATA`                      | Only exact new names of test data                                                                                                                                                                                                                                                                      |
| `cardProblems`                    | Unchanged; portal loading and unknown-address stories ask `card: false` (base backlog CR-4)                                                                                                                                                                                                            |

**Stories and journeys that change for D-02 and the pictures only:** `header.stories.tsx` (links with a decorative picture; current mark unchanged; phone cases), any story or journey that follows a menu link in a narrow window (presses "Меню" first). Stories pass the person instead of the role. A query that also finds the name, role or city of the menu is narrowed to `main`. No expected result is changed.

**Help articles.** Checked in `docs/help/uk` and `en`: the portal articles name sections ("Open **Staff**") but never where the menu is, so none becomes untrue. `panel-first-steps` (uk, en) speaks of buttons and "Help" at the top of the page: about the panel, still true. No article changes.

**Migration and compatibility:** none; one release of the portal. The project has no CI (commit `eed91ae`): evidence comes from local runs.

## 6. Non-functional requirements

| Area                   | Target                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Accessibility (NFR-03) | Contrast 4.5:1 for text, 3:1 for edges, meaningful pictures and the focus frame; keyboard and screen reader as AC-NFR-01         |
| Widths (NFR-02)        | 320 to 1280 px, 200% zoom, larger text spacing, low windows, without sideways scroll                                             |
| Weight (NFR-05)        | Compressed JavaScript plus CSS of the portal at most 10 kB above `9b57cd7`; no new runtime dependency; nothing from another site |
| Security (ROLE-02)     | Links per role from `menuFor`; server checks unchanged                                                                           |
| Printing               | No requirement; no print rules exist today and none are added                                                                    |

## 7. Open items

None.

Judged by the human, not by testers: whether it looks good (before and after page).

## 8. As built

Accepted by the human on 2026-12-29. Results: `traceability.md`.

- **Parts:** `SideFrame` in `packages/ui`; six pictures and the three lines in `icon.tsx`; `ArticleView` and `HelpSearch` have an optional `framed`, which only the portal sets.
- **Edges:** the frame itself has the strong edge (`--field`, 3:1). White blocks keep the pale decorative one (`--line`), as in the residents' application (decision of the human, 2026-12-29).
- **Found at code review:** Safari gives no focus to what the mouse presses, so Escape did not close the menu. The frame now gives the focus to a pressed link or button.
- **Focus across 1024 px:** the browser takes the focus from a hidden element before the width change is heard, so the frame remembers its last focused element.
- **Shared checks, beyond the plan:** `mouse-check.ts` presses the menu with a real mouse. `squeezed` in `look-checks.ts` skips the content of text for screen readers only, and of a frame that scrolls sideways and is reached by the keyboard (AC-07). The normal story command runs Chromium only; the frame stories were run in WebKit by hand.
- **Known:** the minor remarks in `reviews/backlog.stage1-look-frame.md`.
