# Specification: stage3-new-city-counts (slice 12b-2e)

Stage 3, "The opening dialog counts missing executors, missing routes and disabled categories" (ADM-01, ADM-06). Base: `main` at `df2c3ea`. Sources: `reviews/reconcile.stage3-new-city-counts.md` (decisions D-1 to D-7, which win over both analyses), `reviews/ba-business.stage3-new-city-counts.md`, `reviews/ba-technical.stage3-new-city-counts.md`, the [12b-2c](../stage3-new-city-staff/spec.md) specification, `REQUIREMENTS.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: standard.

`AP` is `apps/admin-panel/src`. The **opening dialog** is the confirmation of the first opening of a city (`awaitsOpening` with a map). Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin who is about to open a new city sees in the confirmation how many routes are missing, how many units that would get complaints have no executor and how many categories are disabled, or that no category is enabled. The admin can fix it first or open the city knowingly.

## 2. Scope

**In scope:** the three numbers and the "no category" line in the opening dialog, their checking and failure states, the note on the "Routes" page, texts, help `new-city` and `routes`, one sentence in ADM-01 and one paragraph in `ARCHITECTURE.md`.

**Out of scope:** refusing or delaying the opening; a second check on confirming; refreshing while the dialog is open; a "Try again" button; names of units, categories or districts; links; a missing portal admin (backlog); "Enable" of a disabled city; numbers anywhere else; recording the numbers. No change of any service, route, permission, OpenAPI file, event, migration, setting or dependency.

## 3. Decisions

"go with your recommendations for 12b-2e", 2027-01-01.

| ID | Decision | Here |
|---|---|---|
| D-01 | (D-1) The numbers inform and never refuse the opening | 4.4 |
| D-02 | (D-2) Missing routes by the rule of the "Routes" page; units without an executor, N of M, where M are the active units that routes of enabled categories in shown districts lead to, each once, and N those with no person of role `EXECUTOR` and status `ACTIVE`, also before the first sign-in; disabled categories, N of M. Numbers only, 0 is shown too | 4.1 |
| D-03 | (D-3) The dialog opens at once with "Checking…", "Open city" always works, a failed number reads "could not be checked", never 0 | 4.3, 4.4 |
| D-04 | (D-4) With no category enabled, one line instead of the numbers: residents cannot send complaints | 4.2 |
| D-05 | (D-5) Counted in the panel from `GET /admin/cities/{id}/routing-rules` and `GET /staff/accounts`. Only unit IDs are kept, nothing after the dialog closes. No server, permission or OpenAPI change | 4.3, 5 |
| D-06 | (D-6) The note on "Routes" and its help say that this page does not show it; help `new-city` and `routes`; one sentence in ADM-01 | 4.6, 4.7, 8 |
| D-07 | (D-7) Out: names, links, a missing portal admin, "Enable" of a disabled city, a second check on confirming | 2 |

**Replaced:** D-06 of `stage3-new-city-staff` and the part of its AC-10 that says the opening dialog shows `openText` with no counts and asks for nothing new from any service. The locked file of that slice is not touched. The story `Open` of `AP/new-city.stories.tsx` changes with this specification as the reason: its assertion that nothing is read is replaced by one that the two reads of 4.3 are made, not just removed.

## 4. Functional behavior

### 4.1. The counting rule

From the routing answer (every category of the city with `enabled` and, for every district, `district.active` and `unit` or none) and the staff accounts:

| Number | Rule |
|---|---|
| Missing routes | `countMissing` of `AP/route-state.ts`, unchanged: pairs of an enabled category and a shown district with no unit or an inactive one |
| M, units that get complaints | The different `unit.id` over the routes of enabled categories in shown districts whose unit is active |
| N, of them without an executor | Those of the M that no account with role `EXECUTOR` and status `ACTIVE` holds in `units[].id` |
| Disabled categories | Categories with `enabled` false, of all categories in the answer |

- A unit used by several routes counts once. A person with several units covers each of them. Two executors of one unit change nothing.
- Not executors: a blocked person; a controller, portal admin or platform admin; an access request that waits for a decision. Two-step verification, and whether the person has ever signed in, are not looked at.
- Only IDs are compared. The `state` and `name` of a held unit are ignored (`UNCHECKED` counts as held).
- Not in M: the unit of a disabled category only, of a hidden district only, an inactive unit (its route is a missing route), a unit with no route.
- **Zero cases:** all three lines are always shown, also "0 of 0" and "0 of 5". With every route of the enabled categories missing, or with no shown district, M and N are 0.
- **Partial cases:** for example 2 missing routes, 1 of 3 units and 1 of 5 categories are shown together; no number hides another and no line is added that calls the city ready or not ready.

### 4.2. No category enabled

When the routing answer has no category with `enabled` true (also no category at all), the one line `noCategory` stands instead of the three lines. This depends on the routing answer only: the staff accounts are not waited for, and their failure changes nothing.

### 4.3. Reading

- The two reads start when the opening dialog opens: every opening, also the next one of the same city, reads both again. No earlier number and no answer cached by another page is shown meanwhile.
- The staff list is read to its last page (`nextCursor` null), for all cities; unit IDs are unique, so no city filter is needed.
- **No automatic repeat** of a failed request. (The panel's default of two repeats would leave the dialog at "Checking…" for about 18 seconds.)
- **Limit:** 10 seconds from the opening of the dialog for both reads with all pages. What has not answered by then is aborted and counts as failed; what has answered is used. A later answer changes nothing.
- Closing the dialog, by cancel, Escape or a confirmed opening, aborts the reads. Nothing is shown or announced after it.
- Of each staff answer only the unit IDs of active executors are kept. No name, email or account is held in state or in the query cache, and nothing of either reading stays after the dialog closes. So these two reads do not go through the panel's query cache.

### 4.4. States of the dialog

The title, `openText` (unchanged, word for word) and the buttons are as now. Between `openText` and the buttons stand the heading `ready.heading` and one of:

| State | When | Lines |
|---|---|---|
| Checking | Until the result is known | `ready.checking` |
| Numbers | Both reads succeeded, a category is enabled | missing routes, units, categories |
| No category | Routing succeeded, none enabled (4.2) | `ready.noCategory` |
| Units unknown | Routing succeeded, a category is enabled, any page of the staff list failed or was late | missing routes, `ready.unitsUnknown`, categories |
| All unknown | Routing failed or was late | `ready.unknown` |

- The result is shown once, when it is complete: no line appears before the others. A failed routing read gives "All unknown" at once, without waiting for the staff list.
- A failed or incomplete reading is never shown as a number: a staff list of which only the first pages arrived gives "Units unknown".
- **A city that the catalog does not know yet** (404, or 503 for about a minute after the first map), and any other failure of the routing read (502, network, time limit): "All unknown". A session that has ended follows the usual way to sign in.
- **"Open city" works in every state**, sends the same request as now and gives the same messages. A refused confirmation leaves the lines as they are; nothing is read again. The dialog has no new button and refuses nothing.
- **No "Try again".** Closing and opening the dialog already reads both again, so a button would add a state, a text and a focus rule for nothing. The help says so.
- The numbers are those of the moment of reading. A later change by anybody is neither noticed nor checked on confirming.
- "Enable" of a disabled city has no dialog, as now, and reads nothing.

### 4.5. Focus and screen reader

- On opening, the focus is where it is now (the title of the dialog).
- The lines stand in a polite live region (`role="status"`) that is in the dialog from the start with `ready.checking` in it. When the result replaces it, the region is announced once as a whole.
- The arrival of the result moves no focus, also when the focus is on "Cancel" or "Open city".
- No state is told by colour alone; each is a sentence.
- While checking, the region already has the height of three lines, so that the buttons do not move under a finger when the numbers arrive. Longer texts on a narrow screen may still move them.

### 4.6. Texts

Both languages together, in `packages/i18n`. "Missing routes: {{number}}" is the present `admin.routes.missingCount`, used in both places.

| Use (key) | `uk` | `en` |
|---|---|---|
| `admin.newCity.ready.heading` | Готовність міста | Readiness of the city |
| `admin.newCity.ready.checking` | Перевіряємо готовність міста… | Checking what is ready… |
| `admin.newCity.ready.units` | Підрозділи без виконавців: {{number}} з {{total}} | Units without executors: {{number}} of {{total}} |
| `admin.newCity.ready.categories` | Вимкнені категорії: {{number}} з {{total}} | Disabled categories: {{number}} of {{total}} |
| `admin.newCity.ready.noCategory` | Жодна категорія не ввімкнена: мешканці не зможуть надсилати звернення. | No category is enabled: residents cannot send complaints. |
| `admin.newCity.ready.unitsUnknown` | Підрозділи без виконавців: не вдалося перевірити | Units without executors: could not be checked |
| `admin.newCity.ready.unknown` | Не вдалося перевірити маршрути, виконавців і категорії. Місто все одно можна відкрити. | Routes, executors and categories could not be checked. The city can be opened all the same. |
| `admin.routes.executors` (replaces) | Ця сторінка не показує, чи є в підрозділі виконавці. Перевірте це в порталі працівників. | This page does not show whether a unit has executors. Check this in the staff portal. |

`openText`, `opened` and all other texts stay. Text checks that compare with earlier approved texts apply this table on top (the row "Note on executors" of `stage1-admin-routes` 4.4 is replaced); no other expectation is removed.

### 4.7. Help (DOC-05)

Both languages. Help checks that compare these articles with earlier approved texts apply these changes on top; no other expectation is removed. No `see` changes. Names in bold are interface texts.

**`new-city`.** The section "Open the city" / "Відкрийте місто" (approved in `stage3-new-city-staff` 4.11) is replaced:

en, "## Open the city": "Check the city first: it can be opened also with a missing route, without an enabled category or with a unit without executors. On **Cities** choose **Open** beside the city. Under **Readiness of the city** the dialog shows what it found when it opened: **Missing routes**, as on the **Routes** page; **Units without executors**, among the units that routes of enabled categories in shown districts lead to; and **Disabled categories**. If no category is enabled, the dialog says this instead of the numbers. An executor counts while their access is not blocked, also before their first sign-in. A request that waits for a decision does not count. The numbers do not prevent the opening. If something could not be checked, close the dialog and open it again in a minute, or open the city all the same. Then confirm. Residents see the city at once and can send complaints within about a minute."

uk, "## Відкрийте місто": "Спочатку перевірте місто: його можна відкрити і з відсутнім маршрутом, і без жодної ввімкненої категорії, і з підрозділом без виконавців. На сторінці **Міста** натисніть **Відкрити** біля міста. Під заголовком **Готовність міста** вікно показує те, що було на момент його відкриття: **Відсутні маршрути**, як на сторінці **Маршрути**; **Підрозділи без виконавців** серед тих, куди ведуть маршрути увімкнених категорій у показаних районах; та **Вимкнені категорії**. Якщо жодна категорія не ввімкнена, вікно повідомляє про це замість чисел. Виконавець враховується, доки його доступ не заблоковано, також до першого входу. Запит, що чекає на рішення, не враховується. Числа не заважають відкрити місто. Якщо щось не вдалося перевірити, закрийте вікно та відкрийте його ще раз за хвилину або відкрийте місто все одно. Потім підтвердьте. Мешканці одразу побачать місто, а приблизно за хвилину зможуть надсилати звернення."

**`routes`.** In "Change a route" / "Змініть маршрут", in the paragraph that begins with the bold sentence, one sentence is replaced. The bold sentence and the rest stay.

| | Old | New |
|---|---|---|
| en | The panel does not know this: look it up in the staff portal. | This page does not show it: look it up in the staff portal. |
| uk | Панель цього не знає: подивіться в порталі працівників. | Ця сторінка цього не показує: подивіться в порталі працівників. |

## 5. Technical design

No module boundary, public contract or data ownership changes, so no ADR. Rejected in D-05: a new or filtered identity read, and counting in `catalog-service` or `geo-service` (new internal routes and tokens).

| Where | Change |
|---|---|
| `AP/api.ts` | `listStaffAccounts(signal)`: all pages of `GET /staff/accounts` |
| `AP` new module for the rule | A function without React: the two reads, the 10 s limit, the rule of 4.1 and the state of 4.4. It gets the API and an abort signal and returns numbers only. A failure of the staff read is handled also when it is not awaited |
| `AP` new component | The lines of 4.4 and 4.5; reads on mount, aborts on unmount |
| `AP/screens/confirm-dialog.tsx` | One optional prop for content between the texts and the buttons. Without it the markup is as now, so the other confirmations do not change |
| `AP/cities.tsx` | `CitiesApi` gets `listRouting` and `listStaffAccounts`; the opening dialog gets the component |
| `AP/cities-story-kit.tsx`, stories | Fakes of the two reads; the change of the story `Open` (section 3); new stories |
| `packages/i18n`, `docs/help` | 4.6, 4.7 |
| `AP` contract test, `pacts/` | One interaction: a platform admin reads `GET /staff/accounts`, with only `items[].role`, `status`, `units[].id` and `nextCursor` |

**Contracts:** `api.yaml` and `internal.yaml` are unchanged. **Permissions:** unchanged; a platform admin may make both reads today, also for a waiting city, and the permission matrix already lists them. **Compatibility:** the new panel works with the present server. **Cost:** one request per 50 staff of the whole platform at each opening of the dialog.

**Personal data:** the staff answer carries names and emails of all staff to the panel of a platform admin, who may see them in the staff portal. The panel neither shows, keeps nor logs them (4.3).

## 6. Non-functional requirements

- **Accessibility (NFR-02, NFR-03):** 4.5; no Storybook A or AA violation without an opt-out; at 360 px and 1280 px no sideways scrolling, and the buttons are reached by scrolling and by keyboard.
- **Performance and reliability:** the dialog and "Open city" are usable at once; a result or "could not be checked" stands within 10 seconds.
- **Security:** no new access; 4.3 for personal data.

## 7. Open items

None.

## 8. Documents to change at implementation

**`REQUIREMENTS.md`, ADM-01**, after "opening it for the first time needs a confirmation.":

> The confirmation shows how many routes are missing, how many of the units that routes of enabled categories in shown districts lead to have no executor, and how many categories are disabled; when no category is enabled, it says this instead. These numbers never prevent the opening, also when they cannot be read.

**`ARCHITECTURE.md`**, a new paragraph after the one that begins "Only a platform admin changes categories, departments, routes":

> The numbers of the confirmation of a first opening (ADM-01) are counted in the admin panel from `GET /admin/cities/{id}/routing-rules` and `GET /staff/accounts`. No service checks them: opening a city does not depend on them.

**`README.md`:** no change. **`SLICES.md`:** the status of 12b-2e when accepted. `PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.

## 9. As built

- The rule and the two reads are in `AP/city-readiness.ts`, the lines in `AP/screens/city-readiness-lines.tsx`, the example answers of the tests in `AP/readiness-example.ts`. The test plan calls the module `opening-readiness.ts`.
- `ConfirmDialog` takes optional `children` between its texts and the buttons. Only the opening dialog gives them.
- The region of the lines is as high as three lines from the start. Where a line is broken, on a phone, the buttons can still move.
- AC-05 says that the lines stay when the opening is refused. That holds for refusals that the dialog shows itself (for example "busy"). A changed version, a missing city and a city without a map close the dialog with a message on the page, as before this slice: a SPEC-ISSUE for the human.

**Not proven** by the allowed tests: the real duration with many staff; a slow or dead service behind the gateway; the first minute after a first map; that an ended session during the reads leads to the sign-in page; the speech of a screen reader. Integration tests, browser journeys, look and speed runs were not run.
