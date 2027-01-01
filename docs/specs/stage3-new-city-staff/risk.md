# Risk: stage3-new-city-staff, slice 12b-2c (2027-01-01)

Basis: `reviews/reconcile.stage3-new-city-staff.md` (D-1 to D-7), both BA reports, `docs/app-core/app.md`, the code at `3f3a99f`. The spec was not read. Nothing was run. `IDS` is `services/identity-service/src`, `CAT` is `services/catalog-service/src`, `GEO` is `services/geo-service/src`, `SP` is `apps/service-portal/src`. "Waiting": added in the panel, never opened, with a published map.

**Lane: critical.** Who may give a role changes (D-2), a role becomes possible in a city where it was refused (D-1), and two services open a read to `identity-service` (D-4). Keep both gates separate.

**Checked, no problem found:** permission comes before any city read, so a portal admin of another city gets 403 (`IDS/application/staff-administration.ts:131-135`, `access-requests.ts:129-135`). An approval moves the request row to the new city, so the portal admin of the city that was asked for does not see it among decided requests (`access-requests.ts`, `approve`). `geo-service` clears the mark on opening (`GEO/domain/city-change.ts:107`). The catalog tokens of the callers must differ (`CAT/settings.ts:21-30`). Admin unit and department reads are for the platform admin only.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | Platform admin only before opening (D-2); `identity` may read prepared cities and waiting units (D-4) |
| `pii` | D-1 with an open city in the request: its portal admin sees the name and email of a future executor or controller (business G-3, accepted) |
| `data-integrity` | No migration; roles are saved while the city may be opening (D-3) |
| `public-contract` | A mark on `CityRef`, a closed schema (`api.yaml:2368`); callers of two internal routes |
| `ui` | Role forms offer a waiting city and its units; "(not open yet)"; changed texts (D-4) |

Not marked: `money`, `external-input` (no new input; the public form keeps its fields), `perf` (a small read on role decisions and for screens of cities that are not enabled).

## 2. Specialist passes (by reading only)

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | `auth`, `pii` | Public form identical for waiting and unknown; D-2 on the server for both save routes; the two opened reads and no other; the new call is not followed on redirect and not logged; a failed read saves and widens nothing |
| performance | no | none | none |
| accessibility | no | none | Existing controls with new states and texts; stories with the axe check prove them (NFR 3). Becomes **yes** if the spec adds a control, form or dialog |

## 3. NFR criteria needed

1. A request on the public form with the ID of a waiting city gets the same status and body as with an unknown ID, for all four roles, also while the prepared list cannot be read.
2. A role save whose city, prepared or unit read fails, times out or is invalid changes no role, request, audit entry or event; saves for open cities do not call the prepared list.
3. Changed forms, lists and header: `uk` and `en`, keyboard, 360 px and 1280 px, no axe A or AA violation.

## 4. Gaps the criteria must cover

| # | Severity | Gap and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | blocker | **Anonymous caller.** `create`, `decide` and `changeRole` share `readCityUnits`. Only the two staff paths may ask the prepared list; `create` stays on the public list, also for the platform admin role. Waiting and unknown answer alike | unit; API | `IDS/application/staff-scope.ts:43-54`, `access-requests.ts:51-55` |
| G-2 | blocker | **D-2 is not given by `canManage`**, which lets the portal admin of the city pass. Refuse on approval and on role change, whatever the role and units. Check again with the approver read inside the transaction: someone demoted to that portal admin meanwhile passes `requireScope`. Block, unblock and 2FA reset stay. A portal admin of another city still gets 403 before any city read | unit; API | `IDS/domain/roles.ts:26-34`, `staff-administration.ts:131-151`, `access-requests.ts:144-147` |
| G-3 | blocker | **Widening units.** Change `active` for the `identity` audience only, never the shared `ACTIVE` text (public units and `submission-rules` use it). Disabled city: still inactive. An unmatched or missing caller gets today's audience. Units stay 404 for `complaint` and `notification`: `hidden-city.ts` asks `units` only with the identity token, so nothing would notice | unit; API | `CAT/infrastructure/postgres-catalog-reader.ts:29`, `city-refusal.ts:19-23`, `CAT/api/catalog.controller.ts:56-60`, `tests/api/src/fixtures/hidden-city.ts:15-20` |
| G-4 | major | **Service credentials.** `identity` gains `prepared-cities` and nothing else; `complaint`, `analytics`, the gateway and no token stay 401; `catalog` still cannot read `/internal/cities`. The bypass spec now expects 401 for identity: change that one expectation, keep the rest. The new call sends a token and should use `redirect: 'error'`; `readUpstream` does not | unit (guard); contract; API | `GEO/api/internal-cities.controller.ts:23-24`, `IDS/infrastructure/read-upstream.ts:16`, `tests/api/src/gateway-bypass.spec.ts:229-250` |
| G-5 | major | **Failed checks.** A failed or invalid prepared read is 502, never "unknown" and never "waiting". No decision uses the names cache. A failed read for a screen leaves the mark absent and fails no view; `/staff/me` of open cities makes no such call. Public then prepared, each up to 3 s, can exceed the 5 s of the gateway, and the role is then saved after the admin saw an error: one time budget | unit | `IDS/infrastructure/geo-directory.ts:34-76`, `read-upstream.ts:3-4` |
| G-6 | major | **Update order.** Executors of open cities must not break: same route and schema for units, public list first. `identity` before `geo-service`: roles in waiting and disabled cities answer 502. Older `catalog-service`: 400 on units for waiting cities only. Order `geo-service`, `catalog-service`, `identity-service`, portal, panel, in `ROLLBACK.md` | unit; contract (rest by reading) | `IDS/infrastructure/catalog-directory.ts:25-32` |
| G-7 | major | **Roles around the opening.** Controller and portal admin save before, during and after. Executor units stay active while the catalog still has the city as waiting. Opening between the two reads gives one refusal with nothing saved. Before the catalog has the city: "not ready, try again", not a wrong-unit error. After opening, the city's portal admin may give roles at once on the server, while the screen mark can lag 5 minutes | unit; API; Storybook | `geo-directory.ts:17`, `CAT/infrastructure/city-refusal.ts:32-36` |
| G-8 | major | **Portal forms.** Waiting cities go in the platform admin's role and approval forms under their own query key, never into `['cities']`, which the public form reads. Only waiting with a map, never disabled. Units from admin reads: drop hidden districts (`districtActive`), read every page, key by staff ID. The portal admin of a waiting city gets an explanation, not a failing public units read | unit; Storybook | `SP/queries.ts:9-19,43-48`, `city-options.ts:16-28`, `api.yaml:2492` |
| G-9 | major | **Other cities' data.** Staff of a waiting city get empty lists and 404 for a complaint of another city. A person moved there loses the old city's lists, cards and actions, and their complaints return to the queue (D-7). Filters and statistics show no names and no error that blocks the page | API | `IDS/application/staff-administration.ts:146-153` |
| G-10 | minor | **Mark texts.** "(disabled)" and "No role can be saved" only for a disabled city; "(not open yet)" only for a waiting one; unknown state shows neither claim wrongly (a failed prepared read currently reads as disabled: accept or show the plain name). Both languages; `disabled-city-forms` stays green | unit; Storybook | `SP/city-text.ts:16`, `assignment-fields.tsx:101-105` |
| G-11 | minor | **Going back.** No migration, roles stay. The older version refuses changes of them, shows "(disabled)" and units as inactive without names until the opening; block still works. Record in `ROLLBACK.md`; check that a change of such a person is refused, not saved with units dropped | unit (`describeUnits` keeps all) | `IDS/domain/staff-units.ts:19-34` |
| G-12 | minor | `preparedCities` asks the mark and a map, not "not enabled". A mark left by older code on a city later disabled would allow roles there. Filter on status, or backlog | unit | `GEO/infrastructure/postgres-map-catalog.ts:91-101` |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Order of reads and each failure, public path never asks, D-2 table and its repeat in the transaction, audience and `active` by caller and city state, guards, screen fallback |
| contract | `identity` to `geo-service` prepared list; `identity` to `catalog-service` waiting city with active units; provider test sends the consumer's token |
| API (stand-in, own city, serial) | Approval and role change for three roles; all refusals; public form equal to unknown; other tokens 401 or 404; roles kept and usable after opening; isolation after a move |
| Storybook | Both role forms, portal admin of a waiting city, not ready yet, mark, panel texts, both languages |

**Not provable:** true races, update order and going back against real services, timeouts through the gateway. Integration tests are not run.

## 6. Exploratory charters for the final human review

1. Explore the public access form, its answers and the residents' site with the ID and name of a waiting city to discover any difference from an unknown one.
2. Explore giving roles as platform admin, portal admin of the waiting city and portal admin of another city, with two tabs and an old request, to discover a role saved against D-2.
3. Explore one executor account moved from a working city to a waiting one, then through the opening, to discover leftover complaints, missing units or a stale mark.
4. Explore preparing a city using only the help, right after the first map and after a second one, to discover unclear "not ready" states or people left with no active unit.
