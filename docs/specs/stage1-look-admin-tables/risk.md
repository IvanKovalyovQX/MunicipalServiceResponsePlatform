# Risk triage: stage1-look-admin-tables (10d-2)

Scope: admin panel, categories, departments and rejection reasons as tables from 1024 px (`DataList` of `packages/ui`) and cards below, with "Enabled" / "Disabled" badges. Look only. Sources: `reviews/reconcile.stage1-look-admin.md`, both BA reports, the criteria and risk of 10d-1, `apps/admin-panel/src`, `packages/ui`. Read only, nothing run. The spec of this slice was not read.

**Tier: standard.** No rule of sign-in, permission, data, API or event changes, so not critical. Not fast: a shared part that the service portal also uses, three pages whose row buttons delete, disable and enable, and focus rules that differ per page.

## 1. Risk labels

| Label                  | Evidence                                                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`                   | Three lists change from cards to tables and cards; new badges; new column headers                                                                                                                                     |
| `data-integrity` (low) | "Enable" is sent without a window (`categories.tsx`, `reasons.tsx`). Focus restored to the wrong row or action after a width change would let Enter act on another entry. No request or write rule is meant to change |

Not applicable: `auth`, `pii`, `money`, `external-input`, `perf` (same requests, lists of tens of rows), `public-contract` (addresses and API unchanged).

## 2. Specialist passes

No specialist or tester agent is run, by decision of the human (2026-12-30), so the orchestrator starts none.

| Pass          | Required?                  | Triggered by                                     | Focus, held instead by                                                               |
| ------------- | -------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| security      | no                         | No trigger                                       | -                                                                                    |
| performance   | no                         | No trigger; bundle growth is a build measurement | -                                                                                    |
| accessibility | no (trigger present: `ui`) | Table semantics, row buttons, focus, badges      | axe and look checks in Storybook, Chromium; screen reader stays unproven (section 6) |

If the diff changes a page's `run`, `enable`, `open` or query code, `api.ts`, `session.ts` or a service, it is no longer "look only": triage again.

## 3. Main risks and the check that can hold each

| #    | Risk                                                                                                                                                                                                                                                                                                                                     | Evidence                                                      | Check that can hold it                                                                                                                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-1  | **Focus lost after a window closes at another width.** The pressed button is removed with its table or card, so "Cancel" and Escape leave the focus on the page body. None of the three pages handles this (`departments.tsx` acts only after a result, `reasons.tsx` only on a result or read error, `categories.tsx` only on a result) | `data-list.tsx`, `dialog.tsx`                                 | **No present check can.** `across` only moves the focus and resizes. It needs a new runner step: open the window from a row, resize, cancel, look at the focus; for each of the three pages, both directions. Shown failing without the fix |
| R-2  | **Focus lost or moved by a resize with no window.** `DataList` returns it only to an `a`; panel rows have buttons. A pending "Enable" is such a button                                                                                                                                                                                   | `data-list.tsx` `querySelector('a')`                          | Storybook `across`: the second action of the second entry, and a pending "Enable", 1280 to 1023 to 1024. Same entry, same action                                                                                                            |
| R-3  | **A shared change reaches the portal.** `onOpen` and `order` are required, every entry has a pointer cursor and hover, columns 1 and 2 are fixed at 12.5rem and 10.5rem (for a number and a status)                                                                                                                                      | `data-list.tsx`, `data-list.module.css`                       | Additions only, defaults unchanged; the whole story suite, so that `UI/Data list` and the portal's `presses` stories pass unedited                                                                                                          |
| R-4  | **Checks switch off silently.** If panel rows drop `data-entry` to lose the hover, the covered-button, forced-colour row line and entry count checks skip them                                                                                                                                                                           | `look-checks.ts`, `list-checks.ts`                            | Keep `data-entry`; make the pointer and hover depend on something else. Story: a panel row has no pointer cursor, the `[data-entry]` count equals the number of entries                                                                     |
| R-5  | **Old assertions become always true.** `queryByRole('article')` is null on any table                                                                                                                                                                                                                                                     | `departments.stories.tsx` 166, 326; `reasons.stories.tsx` 687 | Rewrite to count entries; each shown failing once. The other `article` lookups are adapted with the same expected facts                                                                                                                     |
| R-6  | **Letters broken instead of overflow.** `.place` has `overflow-wrap: anywhere`, which buttons inherit. In a narrow column "Редагувати" splits in two and every width check still passes. Page is at most 960 px (locked 10d-1 AC-07), five columns for categories, three buttons on a disabled one                                       | `data-list.module.css`, `category-card.tsx`                   | Story at 1024 and 1280 px in `uk`: each row button text is one line; 80 and 200 characters without spaces in `windows`                                                                                                                      |
| R-7  | **A fact or action disappears** between card and table: examples, main department, "(disabled)" in a department's categories, "No categories", "Delete" only on a disabled category, `pending`, `fullName`                                                                                                                               | the three `*-card.tsx`                                        | One story per page asserting every fact and button name **in the table and again at 360 px**. A play runs at one size, so the phone needs its own story                                                                                     |
| R-8  | **The cards on a phone lose their headings or get two edges.** The present cards are `article` with `h2` and their own border; `DataList` draws a border around each entry                                                                                                                                                               | `panel.module.css` `.card`                                    | Phone story: one `h2` per entry; look check for the edge; human looks                                                                                                                                                                       |
| R-9  | **Column headers are new text.** A new group under `admin` fails the categories text test                                                                                                                                                                                                                                                | `complaint-texts.spec.ts`                                     | Vitest: headers in `uk` and `en` in a top-level group, approved table in the spec                                                                                                                                                           |
| R-10 | **Typed text or a window rebuilt at 1024 px** if a window is placed inside the list                                                                                                                                                                                                                                                      | windows are siblings of the list today                        | Storybook `turns` with `window: true` on a half-filled category form and name form                                                                                                                                                          |
| R-11 | **Empty, loading and failed states** show an empty table with headers, or an old table beside a message                                                                                                                                                                                                                                  | `departments.tsx` comment B-02                                | Existing `None`, `Failed`, `DeletedAndNotRead` stories, asserting no table and no list                                                                                                                                                      |

No unit test can hold focus or layout here: these are browser facts. Unit tests cover only the texts (R-9) and a pure rule if one is extracted.

## 4. What the criteria must contain

1. Per page, the columns and what stands in each, at 1024 px and above; the same facts in cards at 1023 and below; never both.
2. Every row action in sight with its full name ("Edit: Road surfacing"); names are plain text; a press on a row does nothing and the row does not look pressable.
3. Order, messages, confirmations, refusals, requests, "Add" above the list, notes of reasons, title, tabs: as before.
4. Focus, stated for each case: width change with focus on a row button; window closed (Cancel, Escape, saved) after a width change, one or two crossings: same action of the same entry, else the heading; action whose button goes: heading; pending "Enable" across 1024 px, sent once.
5. Typed values, errors and an open window survive 1280 to 360 to 1280.
6. Badges: "Enabled" green with a tick, "Disabled" neutral with a cross, always the word, icon silent.
7. Loading, error, empty, unknown city: no table and no headers without entries.
8. New header texts and each table's accessible name in `uk` and `en`; no other text changes.
9. The page stays at most 960 px wide, as the other city pages; no sideways scroll or scrolling table.
10. Portal lists unchanged. 10d-1 AC-07 "look as before" for these three pages is superseded by this slice, said explicitly.
11. "Not run": journeys, WebKit, tester and specialist agents.

## 5. NFR criteria needed

1. **Widths.** At 320, 360, 768, 1023, 1024 and 1280 px, 640 px (200% zoom of 1280), larger text spacing and forced colours dark and light, `uk` and `en`, names of 80 and examples of 200 characters without spaces: no sideways scroll, nothing cut off or covered, targets at least 44 px, row button texts not broken inside a word.
2. **Keyboard and reader.** From 1024 px a real table with column headers and the name as row header; below, a list with one heading per entry; Tab in the order seen with a whole focus frame; no axe WCAG 2.2 AA violation in either form, windows included.
3. **Checks and weight.** The whole story suite passes in Chromium; each new or rewritten check is shown failing on a seeded fault; none loosened; the panel's compressed code and styles grow by at most 10 kB, no new dependency.

## 6. Unproven after the checks: for the human to try

- **The category journey** (`tests/e2e/src/admin-categories.spec.ts`) counts `article` elements and will fail as written. It is not run. Update it without proof, or record it in the backlog as known broken. Try by hand: add, edit, disable, enable and delete a category in the running panel.
- **Safari and iPad:** table roles, list role, focus after a window, wrapping in fixed columns.
- **Real screen reader:** whether row and column are read with a button, and whether losing the card headings on a computer matters.
- **A real phone or tablet:** turning it across 1024 px with a window open and the keyboard up.
- **Real server:** focus and messages with slow or lost answers (stories use a fake API).
- **Whether it looks right** and matches the approved picture, especially 1024 px with many categories.

## 7. Exploratory charters

1. Explore the three pages on a computer with a keyboard, resizing the window while a window is open or "Enable" runs, to discover focus on nothing or on another row.
2. Explore categories with a disabled one, a long department name and many entries at 1024 and 1280 px, to discover buttons that are hard to match to their row or an easy wrong press on "Delete".
3. Explore the lists in Safari with VoiceOver, to discover a table or list not announced as one and states read without their entry.
4. Explore two admin windows with slow and lost connections (disable the last reason, delete a used department), to discover a message out of sight or a stale row.
5. Explore the service portal lists after the change, to discover a lost press on a row, hover or column width.
