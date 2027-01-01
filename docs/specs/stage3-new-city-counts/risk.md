# Risk: stage3-new-city-counts, slice 12b-2e (2027-01-01)

Basis: `reviews/reconcile.stage3-new-city-counts.md` (D-1 to D-7), both BA reports, `docs/app-core/app.md`, the code at df2c3ea. The spec was not read. Nothing was run. `PANEL` is `apps/admin-panel/src`, `UI` is `packages/ui/src`, `ID` is `services/identity-service/src`, `CAT` is `services/catalog-service/src`.

**Lane: standard.** No change of permissions, no server, OpenAPI, event or data change. The weight is twofold: personal data of all staff reaches a dialog that needs none of it, and a wrong number can make an unready city look ready. It would become critical with a new or changed read on the server.

**Needs the human before approval: nothing.** D-1 to D-7 are enough. G-4 is a choice for the spec.

**Checked, no problem found:** both reads are open to a platform admin already, and the catalog serves a waiting city to the panel (`CAT/infrastructure/city-refusal.ts:19`). `countMissing` and the routing answer use the same rule for an active unit as a submission (`CAT/infrastructure/postgres-route-store.ts:14-25`). Unit IDs stay in the staff answer when the catalog cannot be asked. A failed page fails the whole list, so no partial count comes from `all()` (`UI/http.ts:74-85`). Opening sends the same request as today and `changeCity` does not look at the numbers.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `pii` | D-5: `GET /staff/accounts` has no city filter, so names and emails of the staff of every city reach the panel (`ID/application/staff-administration.ts:72-96`) |
| `ui` | The opening dialog gets numbers that arrive late, with failure and no-category states; Routes text and two help articles change (D-2 to D-6) |
| `perf` | All staff of the platform, 50 in a request, one request after another; each page also makes the identity service ask geo and catalog about every city on it (`ID/application/staff-views.ts:51-75`) |

Not marked: `auth` (same role, same routes), `money`, `data-integrity` (nothing is written), `external-input`, `public-contract` (one new pact interaction of a present operation).

## 2. Specialist passes (by reading only)

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | `pii` | Only role, status and unit IDs outlive the read; no names or emails in the query cache, storage, DOM, errors or logs; nothing left after close, sign-out or session end; no server or permission change in the diff |
| performance | no | none | No new query or route, and nothing can be measured by reading. Lateness is G-4, needless reading is G-5 |
| accessibility | **yes** | `ui` | Content that arrives in an open modal dialog: one announcement, no focus move, failure states, 360 px and 1280 px, both languages |

## 3. NFR criteria needed

1. The staff and routing lists are read only while the opening dialog is open: none from the list of cities, "Disable", "Enable" or another confirmation. Of the staff list only role, status and unit IDs are kept, and nothing after the dialog closes.
2. "Open city" and "Cancel" work by pointer and keyboard while reading, after every failure and with every result, and the opening request is the same as today.
3. The dialog in `uk` and `en` at 360 px and 1280 px: arrival and failure are announced politely, once; the focus does not move; no axe A or AA violation.

## 4. Gaps the spec and tests must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | major | **A wrong number that looks ready.** M must take only working routes: enabled category, shown district, active unit, each unit once. N takes only `ACTIVE` plus `EXECUTOR` holding that unit. Cases: one unit on several routes, one person with several units, blocked person, controller or admin only, inactive unit (counted as missing route, not in M), disabled category, hidden district, units `UNCHECKED` without names, an executor beyond the first 50 accounts. Missing routes is the very `countMissing` of the Routes page | unit | `PANEL/route-state.ts:30-32`, `ID/application/staff-views.ts:70-74` |
| G-2 | major | **A failure or a wait shown as 0.** Missing data must not become an empty list (`data ?? []` gives "N of M" with every unit without executor, or three zeros). Staff fails: routes and categories stay, units "could not be checked". Routing fails (404 in the first minute of a map, 503, 502, network): all three unchecked, also when staff answered. Staff still pending: no unit number. No category enabled: the D-4 line even when staff failed | Storybook; unit for the state logic | D-3, D-4, `CAT/infrastructure/city-refusal.ts:39` |
| G-3 | major | **Old numbers.** Routes, then the opening dialog, or close, add an executor in the staff portal, reopen. A key shared with `[ADMIN,'routing',cityId]`, or the default 5 minute cache, shows the earlier answer while it reads again, and after a failed reading keeps it. Own key under `ADMIN` (not under `ALL_CITIES`), no cache (`gcTime: 0`). Second opening shows "Checking…" and reads again; another city never sees the first one's numbers | Storybook | `PANEL/routing.tsx:57-60`, `PANEL/session.ts:14-22` |
| G-4 | major | **"Checking…" for a long time.** The default repeats a network error or 5xx twice; with the gateway's 5 s this is about 18 s, and a staff failure on a late page starts again from page one. The panel has no time limit of its own. Recommended: `retry: false` for these reads, the admin reopens to try again. If repeats stay, the spec says so. Closing the dialog aborts the reading (pass `signal`) | unit or Storybook | `PANEL/session.ts:17-18`, `services/api-gateway/src/upstream.ts:34`, `UI/http.ts:79` |
| G-5 | major | **Personal data kept.** The accounts must be reduced inside the query function. `select` leaves the full answer in the cache, and so does a query with a default cache. No names or emails on the screen. Story data uses invented people | unit; Storybook (cache empty of emails, before and after close) | `PANEL/session.ts:14-22` |
| G-6 | major | **Reading outside this dialog.** `ConfirmDialog` also serves disabling a city and five other places. Put the queries in a part that only the opening dialog renders, not in `ConfirmDialog` or `CitiesPage`. Show: list page, "Disable" and "Enable" call neither read; the present confirmation stories stay unchanged. The story `Open` assertion "asks for nothing" becomes "these two reads and no write", not removed | Storybook | `PANEL/cities.tsx:225-258`, `new-city.stories.tsx`, story `Open` |
| G-7 | major | **Announcement and focus.** A live region made together with its text may not be read, and one outside a modal dialog is not reachable. It must be inside the dialog from the first render, with "Checking…" and then the result replacing it. Do not use `Loaded` with its error: it is `role="alert"` with "Try again", which takes the button away under the focus. Failure is not an assertive alert. Focus stays on the title, or on the button the admin has moved to | Storybook | `UI/app/loadable.tsx`, `UI/state-message.tsx`, `UI/dialog.tsx:49-64` |
| G-8 | major | **The opening waits for the numbers.** The button must not be disabled, pending or hidden while reading or after failure. Confirm during reading: the dialog closes, the success message and focus on the heading as today, no late error or announcement. Dismiss during reading: focus returns to the opener. Refused confirm: the alert and the numbers both stay | Storybook | D-1, D-3, `PANEL/screens/confirm-dialog.tsx` |
| G-9 | minor | **Layout moves.** The lines arrive above the buttons and push them down, on a phone possibly under a finger. Hold the place for the three lines, and keep both buttons reachable at 360 px | Storybook | `PANEL/screens/confirm-dialog.tsx` |
| G-10 | minor | **Lag that no reading can remove.** Districts of a map published moments before are not yet in the catalog, and a change between reading and confirming is not seen. With no shown district the lines read 0 and "0 of 0". Accept, and let the help say "at the moment the dialog opened" | unit (0 of 0) | D-7, `CAT/infrastructure/postgres-route-store.ts:39` |
| G-11 | minor | **New client method not in the pact.** One interaction for `GET /staff/accounts` with only the used fields, and provider verification against the gateway stub that already answers it | contract | `apps/admin-panel/test/contract/consumer.spec.ts`, `services/api-gateway/test/contract/identity-stub.ts:83` |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | The counting rule with every case of G-1, reduction of the accounts, paging past the first page in the client |
| contract | The new pact interaction and its verification |
| API | Only if not yet proven: a platform admin reads routing and staff of a waiting city, and a given unit appears in the executor's `units` |
| Storybook | Reading, each failure, no category, zeros, reopening, no reading elsewhere, confirm and dismiss while reading, focus, announcement, both languages, axe |

**Not provable:** real duration with many staff, a real slow or dead service behind the gateway, the speech of a screen reader, the lag of G-10. Integration tests and browser journeys are not run.

## 6. Exploratory charters for the final human review

1. Explore a prepared waiting city with a second look at Routes and the staff portal (a blocked executor, a person with two units, a disabled category, a hidden district) to discover numbers that disagree with what those pages show.
2. Explore the opening dialog with the catalog or the identity service stopped, and within a minute of a first map, to discover a zero or a wait that misleads, and whether the opening still works.
3. Explore preparing and opening in turn (fix a gap in another tab, reopen the dialog, open a second city) to discover numbers left over from before.
4. Explore the dialog on a phone and with VoiceOver, confirming early and late, to discover silent or repeated announcements, lost focus and a tap on a button that moved.
