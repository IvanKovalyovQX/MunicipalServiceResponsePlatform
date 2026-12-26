# Risk triage: stage1-admin-routes (slice 8a-3)

Date: 2026-12-26, code at `a943c97` plus the working tree. Read-only: nothing was run. Inputs: REQUIREMENTS (ADM-06 with the Q-6 text, LIF-02, LIF-08, LIF-09), `reviews/reconcile.stage1-admin-routes.md`, both BA reports, targeted code reads. `spec.md` was not read. `CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `AP` is `apps/admin-panel`.

## 1. Tier: Standard

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. Platform admin, the guard, CSRF and service credentials stay. A route decides which executors see a new complaint, but who may see a unit's complaints does not change (`CS/src/domain/staff-access.ts`) |
| Migrates existing data | No migration |
| Breaks a contract a deployed consumer uses | No. New admin routes only; `submission-rules`, `Unit` and `CityUnit` keep their shape |
| The human asks | No |

**The tier becomes Critical if the design** changes `CS` or `identity-service` access rules, moves existing complaints (Q-4 B), or migrates rows of `routing_rule`.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New admin read and writes; category, district and unit IDs come from the client (ADM-06) |
| `pii` | no | Audit holds an actor ID, district and unit IDs; no resident data |
| `money` | no | None |
| `data-integrity` | yes | A route is inserted and deleted for the first time by hand; races with deletion, category change and synchronisation |
| `external-input` | yes, low | IDs only; no free text |
| `perf` | yes, low | One read of categories x districts; the submission query does not change |
| `ui` | yes | Third page of a city in `AP` |
| `public-contract` | yes, internal | Admin API additions |

## 3. Risks and how to test them

| ID | Level | Risk | How to test |
|---|---|---|---|
| R-1 | high | **A wrong or ownerless unit takes complaints and nobody notices.** The unit has no executors, so the route is not "missing" and nothing is in "Unrouted" (Q-5 A). Correcting the route does not move them, and a routed complaint cannot be sent on with the same category and district (`CS/src/domain/transitions.ts:204`): a portal admin must transfer it away and back, or reject it | API: route to a unit without executors, submit, correct the route, then move the complaint as a portal admin. The fixed note and the help say that already submitted complaints stay, and how to move them. Accepted; backlog: mark such units (`identity-service`) |
| R-2 | high | **Removed route.** New complaints wait in "Unrouted" with the deadline running, and transfers there are refused. Nobody is alerted. A removal by mistake looks like any other save | API: remove, submit (no unit, listed as unrouted), transfer refused, set again, portal admin sends on. The route stays removed after a synchronisation, a change of main department and disable then enable. Story: warning before removal, cancel changes nothing |
| R-3 | high | **The page says "nothing missing" when something is.** "Missing" is decided in the submission query (`RULES`, `ACTIVE` in `CAT/src/infrastructure/postgres-catalog-reader.ts`) and again for the page. Missing also has no row, so a read that starts from `routing_rule` cannot show it. The list is paged by category, so the count and the filter can cover one page only | Integration: for each state (no row, deleted department, hidden district, disabled category, unit of another district) the page state agrees with `submission-rules`, as S-2 marks it. More categories than one page: the gap on the last page is counted and filtered |
| R-4 | medium | **Stale page overwrites a change.** If the panel reads again (after a save, on window focus) while another row has an unsaved choice, and sends the new value as "seen", S-4 lets it overwrite what the admin never saw | Story: the current value changes under an unsaved choice, then Save: refused or the row is reset, never silently written. Integration: "seen none" against an existing route gives 409, not a key error |
| R-5 | medium | **Department deletion beside a route change.** `units()` of `postgres-category-store.ts` returns units of deleted departments; reused for validation it accepts a closed unit | Check inside `inCity`. Integration, both orders: exactly one succeeds. After the last route moves away, deletion succeeds; a stale choice of that unit gets 400 at its field |
| R-6 | medium | **Category change or deletion beside a route change.** A new main department moves only routes to the old one (`CAT/src/domain/routes.ts`); a deleted category leaves no row to write to | Integration, both orders: route save against a move gives 409 when this route moved and succeeds when it did not; against a category deletion gives 404 and no row. One case with a hand-set and a removed route: both stay |
| R-7 | medium | **Unit of another district or city.** The database accepts it (`routing_rule` has no such constraint). One of another city gets complaints that its executors cannot see | API: foreign unit, category or district is refused and nothing changes. A unit of a hidden own district is accepted (S-1) |
| R-8 | low | **Hidden district and synchronisation.** A district can return or disappear between read and save (no city lock for that), which is harmless. A new district must not restore removed routes elsewhere | Integration: change a route of a hidden district, return it, submit. Add a district after a removal |
| R-9 | low | **Volume and in-flight requests.** 10 districts x 20 categories make 200 selects; one that redraws all of them is slow. A submission may use the old route up to 4.8 s later (S-8), also into a unit whose department is then deleted | No timing test. Code review: no query per category or district. S-8 is accepted |
| R-10 | low | **Accepted steps** | Own city (`ownCity()`); new gateway lines, permission matrix, `gateway-bypass.spec.ts`; `AP/src/paths.ts` must accept the new page after sign-in |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | `auth` is present, but nothing new in the mechanism | See below |
| performance | **no** | `perf` is low: rare admin reads, no change on a hot path | None |
| accessibility | **yes**, narrow | `ui` | Only the routes page and its link: each select and "Save" named by category and district; "missing", "hidden", "disabled" and "differs" in text; keyboard with no save on arrow keys; focus after save, removal warning, refusal, and when a saved row leaves the "only missing" view; results announced; 360 px in `uk` and `en` with long names, many districts and no horizontal scroll. Not sign-in, city choice or the other pages; do not repeat backlog items of 8a-1 and 8a-2 unless worse here |

**Security: why not.** Guard, CSRF, origins and assertion are those of 8a-1. What is new belongs to tests and code review: each new route as guest, resident, the other three staff roles, without the CSRF header and at `CAT` without the gateway token; the R-7 refusals. Run the pass if the diff touches `access.ts`, gateway session or CSRF code, `identity-service` or `CS`.

## 5. NFR criteria needed

Merge into existing criteria where possible.

1. **Access.** Each new endpoint answers 401 to guests and residents and 403 to other staff roles, and nothing changes.
2. **No silent overwrite.** A route and its audit record are saved together or not at all; a change whose "seen" unit is not the current one is refused; of a department deletion and a choice of its unit exactly one succeeds. The specification fixes which wins when the wanted unit equals the current one but the seen one does not (S-4 against S-6).
3. **Large city on a small screen.** With 10 districts and 20 categories the page works at 360 px and with the keyboard only, has no horizontal scroll, the automated check reports no violations, and the missing number and filter cover all categories.

## 6. Exploratory charters

1. Explore a route set to a newly added department without executors, with a resident sending complaints and a portal admin, to discover complaints that nobody notices or can move, and whether the page and help prepare the admin for it.
2. Explore removal and restoring of routes with unrouted, taken, closed and reopened complaints, to discover wrong expectations (waiting complaints that "should" have moved, unexplained transfer refusals, an overdue unrouted queue).
3. Explore two admins in two tabs (routes, category form, department deletion) with unsaved choices left open over a tab switch, to discover lost changes, false success messages or stale marks.
4. Explore a city with many districts and categories and long look-alike names on a phone in both languages, to discover saving the wrong row, losing one's place, or a missing route that cannot be found.
5. Explore a department that cannot be deleted because of routes in hidden districts or disabled categories, following only the panel texts, to discover whether the admin can find and clear every blocking route.
