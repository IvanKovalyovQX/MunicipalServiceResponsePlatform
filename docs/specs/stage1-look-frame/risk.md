# Risk triage: stage1-look-frame (10c-1)

Scope: side menu from 1024 px, "Menu" button below it for all roles, "My profile", help pages; other portal pages only stand in the new frame. Decisions P-1 and P-2 (`reviews/reconcile.stage1-look-portal.md`). "BA AC" means the draft criteria in `reviews/ba-business.stage1-look-portal.md`, section 7; the spec and the criteria of this slice were not read.

**Tier: standard.** No rule of sign-in, permission, data or contract changes, so not critical. Not fast: the frame reaches every signed-in page, shared styles and shared checks change.

## 1. Risk labels

| Label        | Evidence                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ui`         | New navigation on every signed-in page (`portal-page.tsx`), new phone menu, wider page; P-2 replaces "none is hidden in a menu" of `stage1-look-base` AC-04 for the portal                       |
| `auth` (low) | Links by role are drawn again from `access.ts` `menuFor`; session warning (`session-warning.tsx`) must stay above the new menu. `canOpen`, `Protected` and server checks are not meant to change |
| `pii` (low)  | Own name, role and city stand on every signed-in page (BA AC-01, AC-03); today only on "My profile". `PortalPage` receives only `role` now                                                       |

Not applicable: `money`, `data-integrity`, `external-input` (no new input), `perf` (no new query or list), `public-contract` (addresses and API unchanged).

## 2. Specialist passes

| Pass          | Required? | Triggered by                                                                     | Focus                                                                                                                             |
| ------------- | --------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| security      | no        | `auth` and `pii` are display only: same links, own data, no rule changed         | Testers check links and "not available" by role, and no name after sign-out                                                       |
| performance   | no        | No `perf` trigger; bundle limit (BA AC-10) is a build measurement                | -                                                                                                                                 |
| accessibility | **yes**   | `ui`: new navigation, disclosure button, focus moves, column that stays in sight | Keyboard and screen reader on both menus, warning over an open menu, low windows, 200% zoom, 320 px, text spacing, forced colours |

If the diff changes `access.ts`, `Protected`, `session*.ts` or `work.tsx`, the security answer must be reconsidered.

If the diff changes the shared parts (`AppHeader`, `HeaderLinks`, `PageLayout`, `ui.module.css`, `form.module.css`, `tokens.css`), residents' site and admin panel are affected: run the whole story suite and compare their headers with `9b57cd7`.

## 3. NFR criteria needed

1. **Menu in small windows and across the limit.** At 1280 x 480 (side) and 360 x 400 (phone), with a 100-character name and seven links, every link, the name and the language switch are reachable with a wholly visible focus frame, and the content scrolls to its end. Turning 1280 -> 1023 -> 1024 -> 360 keeps typed text, a chosen evidence file and the focus (never on `body`), with exactly one menu and one language switch in the accessibility tree.
2. **Layering and focus.** With the phone menu open and the session warning on top: the warning has the focus; one Escape acts on the warning only; afterwards the focus is on a visible element. Links of a closed menu cannot be focused. After a page is chosen its heading has the focus; after closing without a page change "Menu" has it.
3. **The shared look checks see the new frame.** The narrow-window and Tab checks of `look-checks.ts` cover the menu (side and open phone menu, also at 1023 and 1024 px). No check is loosened and no story opts out; each extended check is shown failing on a seeded fault; all stories of the three applications pass.

## 4. Gaps the criteria must cover

| #   | Gap                                                                                                                                                                                                                                                                                                                                                                          | Evidence                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| G-1 | The Tab walk accepts a next stop only below or beside the last one: menu to the top of the content reads as "jumps back". `squeezed` looks only at `header *, main, main *`, so a menu outside them is not checked. Its scroll detection looks only in `main` and dialogs, so a self-scrolling side menu is judged wrongly. `cardProblems` expects the header above the card | `packages/ui/.storybook/look-checks.ts`              |
| G-2 | Stories play at 1280 x 720 by default and are checked at 360 and 1280 only. The phone menu is not exercised unless a story sets `windowSize`, and nothing looks at 1023/1024. The "wider than its place" list (`dialog, main, article, fieldset`) has no `nav`                                                                                                               | `packages/ui/.storybook/test-runner.ts`              |
| G-3 | The present-page link is not always "stay as it is" (BA AC-03): "Complaints" on a filtered list drops the filters (link to `/complaints`). Say which is wanted; today's behaviour is the filters dropped                                                                                                                                                                     | `portal-page.tsx` `NavLink`                          |
| G-4 | BA AC-09 asks to go to "Help" through the menu with a staff window open. The window is modal and covers the menu; the way out is the browser's Back. Word the criterion that way                                                                                                                                                                                             | `dialog.tsx` `showModal`; story `DialogSurvivesHelp` |
| G-5 | A signed-in person on an unknown address has no menu (`NotFoundPage` passes no role), and so does the session check. BA AC-01 says "any signed-in page", AC-05 speaks of nobody signed in. State both cases                                                                                                                                                                  | `staff-pages.tsx`                                    |
| G-6 | Typed text outside `work.tsx` (a chosen file field, a message about the last action) is lost if the frame rebuilds the content when the menu opens or the width crosses 1024 px. Menu links must be router links: a full load loses every draft                                                                                                                              | `work.tsx`, `complaint-card.tsx`                     |
| G-7 | An open menu after browser Back, after a language change, or after sign-out or another person signing in from a second tab is not stated. It must be closed on a new page and never show the previous person's name or links                                                                                                                                                 | `session.ts` `BroadcastChannel`                      |
| G-8 | `useHeadingFocus` gives up its focus move when any `dialog[open]` exists. A phone menu built on a dialog that is still open at that moment would leave the focus nowhere                                                                                                                                                                                                     | `packages/ui/src/page.tsx`                           |
| G-9 | New names in the menu can trip the "text of the other language" check; extend its list of typed data by exact names only                                                                                                                                                                                                                                                     | `test-runner.ts` `TYPED_DATA`                        |

The project has no CI (removed by the human in `eed91ae`): story and journey runs need local evidence.

## 5. Exploratory charters

1. Explore the phone menu with a portal administrator, keyboard and a screen reader on a real phone and a 360 px window, pressing Escape, Back, rotate and the language switch while it is open, to discover a focus lost to the page body, a menu that stays open over another page, or a wrong "opened/closed" announcement.
2. Explore unfinished work with a typed rejection comment, a half-filled closing with a chosen photo, and an open access review, moving through the menu, "Help", window resizing across 1024 px and Back, to discover text or files silently lost.
3. Explore the session warning (idle and final) with the phone menu open, the side menu in a low window, and a second tab that signs out or signs in as another role, to discover a covered or unreachable warning, or a name and links of the previous person.
4. Explore the side menu with a 100-character name, the longest city, a browser default font of 24 px, 125% and 200% zoom and a long complaint with a map and video, to discover unreachable entries, content covered by the column, or scrolling trapped in the wrong area (also in Safari).
5. Explore residents' site and admin panel headers and pages at 360 and 1280 px against `9b57cd7`, to discover side effects of shared styles that no story covers.
