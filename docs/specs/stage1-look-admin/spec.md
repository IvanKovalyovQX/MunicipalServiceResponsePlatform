# Specification: stage1-look-admin (slice 10d-1)

New look of the admin panel, first part: tabs, cities, settings form, help pages, marks on "Routes", page widths and states.

Sources: `reviews/reconcile.stage1-look-admin.md`, `reviews/ba-business.stage1-look-admin.md`, `reviews/ba-technical.stage1-look-admin.md`, `REQUIREMENTS.md` ADM-01 to ADM-11, NFR-02, NFR-03, and the code.

## 1. Goal and user value

The platform administrator finds the admin panel unfinished (owner's remark HC-2): the five pages of a city are reached through a vertical list that pushes the content down, and cities, settings and help lie on the bare page. After this slice the administrator sees at once which city page is open, reads settings and help in clear blocks, and tells a missing route apart from the other marks. Nothing a person can do changes.

## 2. Scope

**In:**

- The five links of a city as a row of tabs.
- The list of cities in a block.
- The three groups of the settings form in blocks, with short number fields.
- Marks on "Routes" as badges, and the shape of the category blocks there.
- The help list and article in one reading column, in a block, as in the portal.
- Widths of the panel pages, and a check that loading, error, empty and refusal states are as before.

**Out:**

- Tables and phone cards of categories, departments and rejection reasons, and the "Enabled" badge on them: slice 10d-2, `stage1-look-admin-tables`.
- A side menu. The header stays as it is.
- Sign-in, code and set-up pages (done in 10a). Windows (dialogs).
- Any change of services, contracts, permissions, rules, addresses, texts or messages.
- Backlog items that change behaviour (search or folding on "Routes", a warning about unsaved settings, message texts).
- `packages/ui` `DataList`, appearance snapshots (9f).

## 3. Decisions

The "Human answer" column of the reconciliation is empty. D-01 to D-03 are its recommended answers, on which this specification is built. **confirmed by the human, 2026-12-30.**

| ID   | Decision                                                                                                                                            | From |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-01 | Slice 10d is cut in two: 10d-1 (this one) and 10d-2 (the three tables and phone cards)                                                              | A-1  |
| D-02 | The panel keeps today's header. There is no side menu, although the clickable proposal shows one and `stage1-look-base/spec.md` mentions it for 10d | A-2  |
| D-03 | In 10d-2 every action of a row stays in sight, although the proposal shows only "Редагувати". No effect on this slice                               | A-3  |

Agreed by both analyses, or the default of one of them that the other does not contradict:

| ID   | Decision                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------------- |
| D-04 | Page titles stay "Категорії: {місто}" and so on, not the city name alone                                            |
| D-05 | The tabs remain links with their own addresses, not a tab widget. On a phone they wrap onto more lines              |
| D-06 | "Routes" stay one block per category with its districts as rows, not a table                                        |
| D-07 | "Missing route" is red, the other marks are neutral; the word is always shown. ("Enabled" green belongs to 10d-2)   |
| D-08 | The order on a city page stays: title, help link, "All cities", tabs, message, content                              |
| D-09 | Building starts from a commit that contains the accepted slice 10c-2, which changes the same files of `packages/ui` |

## 4. Functional behaviour

No rule, state, transition, role or permission changes. Only the platform administrator sees these pages; everybody else sees "No access" as today. "Before this slice" means the commit from which the building starts (D-09).

A **computer** is a window 1024 px wide or wider, a **phone** is narrower.

### 4.1 Widths

| Page                                                   | Widest content     |
| ------------------------------------------------------ | ------------------ |
| Cities, the five city pages, unknown city, "No access" | 960 px (as before) |
| Help list and help article, found or not               | 672 px (new)       |
| Unknown address, session check, sign-in pages          | as before          |

### 4.2 Tabs

On "Categories", "Departments", "Routes", "Settings" and "Rejection reasons", under "All cities":

- The five links, in this order: "Категорії", "Служби", "Маршрути", "Налаштування", "Причини відхилення" (`en`: "Categories", "Departments", "Routes", "Settings", "Rejection reasons"), side by side.
- The tab of the present page is bold, has a 3 px line of the accent colour under it and `aria-current="page"`.
- They stay one navigation named by the city. Each is a link (no `tablist`), is at least 44 px high and reachable with Tab.
- On a computer they are in one line. Narrower, they wrap; all stay in sight; nothing scrolls sideways.
- "All cities" stays above them and is at least 44 px high, also on the unknown-city page.

### 4.3 Cities

The city names stand one under another in one block with a visible edge, separated by lines, each a link at least 44 px high. Order by name in the chosen language, as before. Loading, error and "no published cities" are shown without the block, as before.

### 4.4 Settings

- Each of the three groups ("Строки", "Звернення", "Фото й відео") stands in its own block, with its heading, note and fields.
- A number field is at most 192 px wide (12rem). Labels, hints and field errors use the width of the block.
- One "Зберегти" below the three blocks. The general error stays in sight at the top of the window while the form scrolls, and does not cover the focused field or button.
- The groups stay groups (`fieldset`), exactly three; a block adds no role and no name.

### 4.5 Routes

- Each category is one block with rounded corners as the other blocks of the product (14 px); its districts are rows separated by lines, as before.
- The marks become badges (pill with a decorative icon and the word):

| Mark                                            | Colour                                    | Icon   |
| ----------------------------------------------- | ----------------------------------------- | ------ |
| "Маршрут відсутній" / "Missing route"           | red (`--rejected-ink` on `--rejected-bg`) | cross  |
| "Вимкнена" / "Disabled" (category)              | neutral (`--ink-soft` on `--ground`)      | cross  |
| "Район приховано" / "Hidden district"           | neutral                                   | eye    |
| "Не головна служба" / "Not the main department" | neutral                                   | people |

The words are those of the existing texts; the table does not change them. Count, filter, order, "Change" and its accessible name stay.

### 4.6 Help

The list of articles stands in a block, as on the portal; the article text stands in a block. Search field, result count, "All help articles", related articles, the ten articles, their order and their text are as before.

### 4.7 States

Loading, failed reading with "Try again", empty city list, no categories, no districts, nothing missing, unknown city, "No access", unknown address and session check keep their content, messages and focus behaviour. Loading and unknown-address pages do not stand in a card (backlog `stage1-look-base` CR-4).

### 4.8 Texts

No new and no changed interface text, in `uk` or `en`. No help article changes: the sentences of `panel-first-steps` about "at the top" stay true (D-02). The texts pinned by `scripts/help.spec.mjs` and `packages/i18n/src/complaint-texts.spec.ts` are untouched.

## 5. Technical design

Presentation only. No module boundary, public contract, data ownership, configuration or migration changes.

| Module                                          | Change                                                                                                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/ui` `link-list.tsx`, `ui.module.css`  | An optional variant that shows the links as tabs. The default look (help list, related articles, cities) does not change. With a story                |
| `packages/ui` `badge.tsx`, `ui.module.css`      | A new neutral tone; the four existing tones do not change. With a story                                                                               |
| `apps/admin-panel` `city-page.tsx`              | `CityLinks` uses the tab variant; "All cities" as `LoneLink`                                                                                          |
| `panel-page.tsx`                                | Passes `reading` to `PageLayout` (not `wide` then)                                                                                                    |
| `help-pages.tsx`                                | `reading`; `framed` of `HelpSearch` and `ArticleView`                                                                                                 |
| `screens/cities-screen.tsx`                     | `Block` around the list                                                                                                                               |
| `screens/settings-form.tsx`, `panel.module.css` | `Block` around each `FieldGroup`; width of the fields. The form must not be rebuilt on a change of width                                              |
| `screens/routing-block.tsx`, `panel.module.css` | `Badge` instead of the own mark styles; own class for the block shape. `.card` is shared with categories, departments and reasons and must not change |

The role `article` and the `li` rows on "Routes" stay. The portal and the residents' site get no visible change. No new dependency, nothing loaded from another site. The existing `Tabs` of `packages/ui` (a tab widget) is not used.

Stories: the new looks are checked through the existing runner (`card`, `forced`, `focusAt`, `windows`, `axeAt` parameters), also at 320, 1023 and 1024 px. No existing expected result is loosened.

## 6. Non-functional requirements

| Area                   | Target                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| Accessibility (NFR-03) | WCAG 2.2 AA: no automated violation; text 4.5:1; focus frame and icons 3:1; keyboard only; forced colours |
| Widths (NFR-02)        | No sideways scroll from 360 px; also 320 px with larger text spacing and 200% zoom                        |
| Weight                 | Compressed JavaScript plus CSS of the panel grows by at most 10 kB against the commit before the slice    |

Security, performance of the server, reliability and observability: not touched.

## 7. Open items

None beyond the confirmation of D-01 to D-03 at the approval.

After the approval, outside the criteria: `SLICES.md` should show 10d as 10d-1 and 10d-2; `PROJECT-SPECIFICATION.md` 3.9 to 3.14 are refreshed after acceptance.

## 8. As built

- Built as specified. `packages/ui`: `LinkList` with `tabs`, `Badge` with the neutral tone. The tabs stay links.
- `story-kit.tsx`: `expectHelp` waits for the header of the whole panel.
