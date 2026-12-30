# Risk triage: stage1-look-admin (10d-1)

Scope: admin panel, new look, first part: the five city links as tabs, the list of cities, the settings form, the help pages, badges on Routes, page widths and states. The header stays, no side menu. Tables of categories, departments and rejection reasons are 10d-2; sign-in is out. Sources: `reviews/reconcile.stage1-look-admin.md` (its "Human answer" column is empty; the cut and the header are taken from the task), both BA reports, `REQUIREMENTS.md`, `apps/admin-panel/src`. Read only, nothing run. The spec and the criteria of this slice were not read.

**Tier: standard.** No rule of sign-in, permission, data or contract changes, so not critical. Not fast: the frame of five pages, shared parts of `packages/ui` and a form that saves settings.

## 1. Risk labels

| Label                  | Evidence                                                                                                                                                                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`                   | New navigation on five pages (`city-page.tsx` `CityLinks`), new look of settings, cities, help and route marks, other page widths (`panel-page.tsx`)                                                                                                 |
| `data-integrity` (low) | `SettingsForm` holds what was typed and the values it saw (`seen`). Built again during a layout change, it would lose the typing and compare a save with newer values than the admin saw (`screens/settings-form.tsx`, `settings.tsx` `key={ended}`) |

Not applicable: `auth` (`Protected`, `paths.ts` and the services are not meant to change), `pii`, `money`, `external-input` (no new input), `perf` (same requests), `public-contract` (addresses and API unchanged).

## 2. Specialist passes

| Pass          | Required? | Triggered by                                                                  | Focus                                                                                                                                        |
| ------------- | --------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | no        | No trigger                                                                    | Testers check that "No access", unknown address and pages before sign-in are unchanged                                                       |
| performance   | no        | No trigger; bundle growth is a build measurement                              | -                                                                                                                                            |
| accessibility | **yes**   | `ui`: links drawn as tabs, badges with colour, sticky error inside new blocks | Present page without colour and in forced colours, names and `aria-current`, keyboard and focus after a tab, 320 px, 200% zoom, text spacing |

If the diff changes `settings.tsx`, `settings-form.ts`, `session.ts`, `routes.tsx`, `api.ts` or a service, reconsider the security answer and the `data-integrity` label.

## 3. NFR criteria needed

1. **Tabs are still links.** On each of the five city pages: a `nav` named by the city, five real links with their own addresses in today's order (no `tablist`), exactly one with `aria-current="page"`, told apart without colour and in forced colours. Keyboard order stays help article, "All cities", five links. After a tab is followed the focus is on the new page's heading; Back and "open in new tab" work.
2. **Widths.** At 320, 360, 768, 1023, 1024 and 1280 px, at 200% zoom of 1280 px, with larger text spacing and in forced colours, `uk` and `en`, with the longest city, category and unit names: no sideways scroll, nothing cut off or covered, every tab in sight (wrapping), targets at least 44 px. The five city pages, also while loading and on error, have one width each at a given window size, so the tabs do not move from page to page.
3. **The settings form keeps its behaviour in the new blocks.** Typed values and their errors survive a width change across 1023/1024 px and a language change, and a later save is still compared with the values first shown. At 360 x 640 the general error stays in sight and covers no focused field or "Save"; after "saved" and after "changed meanwhile" the heading has the focus and the message is in the window.

## 4. Gaps the criteria must cover

Each needs a criterion or a recorded "not in this slice".

| #    | Gap                                                                                                                                                                                                                                                                                                                      | Evidence                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| G-1  | **Unsaved settings.** A tab, "All cities" or header "Help" drops them without a question; tabs on a phone stand in rows just above the first field. A warning is behaviour: record "not in this slice". Pressing the present tab keeps the typed values                                                                  | help `panel-first-steps` line 51; `city-page.tsx` |
| G-2  | **Which city.** The tabs do not show the city; only the title does. Keep "page: city" in the heading and browser title; a tab leads to the same city; going between two cities (Back) carries no typed value, message, filter or window over                                                                             | `pages.tsx` `key={cityId}`; reconcile             |
| G-3  | **Conflicting saves.** The refusal ("changed meanwhile", route `changed` and `gone`) still shows the stored values, stands in sight below the tabs and is read out; "Save" sends once while pending                                                                                                                      | `settings.tsx` `finish`; `routing.tsx` `save`     |
| G-4  | **Sticky error.** It works only while the alert is a direct child of the form (`.longForm > form > [role='alert']`) and no ancestor clips. A block around the form or a new wrapper stops it silently. Three groups stay three `fieldset`; a block adds no `group` role, and a `legend` must not sit across a drawn edge | `panel.module.css`; `settings.stories.tsx`        |
| G-5  | **Forced colours trap.** Transparent borders become visible there (the `Badge` uses this). Tabs that hide the inactive underline by transparency would all look current                                                                                                                                                  | `ui.module.css` `.badge`                          |
| G-6  | **Marks.** "Missing route" keeps the word and differs from "Hidden district", "Not the main department" and "Disabled" also without colour (border or icon); the icons add no text or name; long marks wrap at 360 px; "Change" keeps its full name "Change: category, district"                                         | `routing-block.tsx`                               |
| G-7  | **All states** have the new look or stay as they are, on purpose: cities (loading, error, empty), city list failed (no tabs), unknown city, settings loading, read failed with "Try again" (focus), saving, odd stored values, wrong values; Routes filter and "no missing"; help not found                              | `city-page.tsx`; `pages.tsx`                      |
| G-8  | **What must not change**: header, sign-in card, "No access", unknown address, session warning; categories, departments and reasons keep their cards under the new tabs (say at which width until 10d-2)                                                                                                                  | `panel-page.tsx` `wide`, `card`                   |
| G-9  | **Shared parts.** `LinkList`, `Badge` and `PageLayout` defaults also serve help, the portal and the residents' site: additions only, and then run the whole story suite. No CI, so local evidence                                                                                                                        | `packages/ui`                                     |
| G-10 | **Checks must be asked for.** The city pages request no forced colours or extra widths today. The width check does not look inside new `div` or `section` blocks. New checks must be shown failing on a seeded fault; none weakened                                                                                      | `.storybook/test-runner.ts`                       |

Building starts from a commit of 10c-2: its uncommitted files include `page.tsx`, `form.module.css`, `index.ts` and the look checks.

## 5. Exploratory charters

1. Explore the settings form on a phone and a computer with half-typed and wrong values, taps near the tabs, a language change, turning the device and the session warning, to discover typing lost or a form silently refilled.
2. Explore two windows with the same settings and the same route, saved one after the other, also with a slow or lost connection, to discover an overwrite without a message, a message out of sight or a double send.
3. Explore tabs across two cities with long names, Back, Forward, reload, middle click and a slow city list, to discover work done in the wrong city, a wrong current tab, tabs that jump as pages load, or focus on the page body.
4. Explore the five pages with a keyboard and a screen reader, in Safari too, in forced colours and at 200% zoom, to discover an unclear current page, marks read without their row, or an error covering the focused field.
5. Explore Routes with many categories and districts, all marks at once, and the help articles with wide tables, to discover a missing route that is easy to overlook or text hard to read in the new column.
