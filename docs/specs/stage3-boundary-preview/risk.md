# Risk: stage3-boundary-preview, slice 12c-3b (2027-01-02)

Basis: `reviews/reconcile.stage3-boundary-publish.md` (P-1 to P-14), both BA reports of 12c-3, `reviews/backlog.stage3-boundary-points.md`, the risk of `stage3-edited-borders`, the boundary store, `map-import/stage.ts` and `count.ts`, the open-complaints path, the gateway and the boundary page. The spec of this slice was not read. Nothing was run. `GEO` is `services/geo-service/src`, `AP` is `apps/admin-panel/src`.

**Lane: standard.** No rule of authentication, permissions, personal data or money changes, there is no migration and no live row is written, and the contract only grows. It turns **critical** if the diff adds a role or lets another service or role call complaint figures, writes a live table, or changes which district the import assigns (`stage.ts` beyond moving the same rule to a shared text).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | New admin read with complaint figures (P-5); owner checks of `AP/use-boundary-editor.ts` are touched again (backlog 2 to 5) |
| `data-integrity` | The preview is the basis of a publication that has no undo (P-7); maps, drafts and complaints change beside it |
| `perf` | Shape intersections over 132,602 objects of Kyiv inside an admin request; pool of 2 (`GEO/infrastructure/pools.ts`) |
| `external-input` | Object and district names of OpenStreetMap in the list of 100 |
| `ui` | Numbers, list, refusals and "Show on the map" on the boundaries page; saving lock |
| `public-contract` | New route and schema in `api.yaml`, gateway route list, pacts |

Not marked: `pii` (counts only, PRV-03 already lets a platform admin read complaints), `money`.

## 2. Required specialist passes

All by reading only.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth | Role on the new route, refusal before the city is read, gateway list and permission matrix; no complaint ID, text, status or author in answer or log; `complaint-service` call outside any transaction; owner checked after every new wait and for any outcome kept across pages |
| performance | yes | perf | Plan of the candidate search, time budget against the 5 s of the gateway, pool and connection use, automatic retries, parallel calls, memory for the exchanged-outlines case |
| accessibility | yes | ui | Table or list of pairs, up to 100 "Show on the map" with distinct names, loading and failure announced, focus, 360 px, no canvas, saving lock and late messages |

## 3. NFR criteria needed

1. The preview answers within the gateway limit (5 s, the complaint call included) with figures or a clear "could not be counted". It locks no row, holds at most one database connection of a pool that other admin requests do not use, and the page does not repeat it by itself.
2. Every figure names one draft version, `base` and release. The page shows it only beside that draft on those borders, and a part that was not computed is never shown as zero or "none".
3. A save, discard or "open" that gets no answer releases the lock after a stated time, keeps the work as "may be stored", and changes nothing of another person who has signed in meanwhile.

## 4. Gaps the criteria and test plan must cover

| # | Severity | Gap, scenario and where to prove it | Lowest layer |
|---|---|---|---|
| G-1 | blocker | **Preview and publication (12c-3c) assign differently.** `stage.ts` orders by share (whole cover counts as the object's area), then the current district, then a kept (edited) one, then the smaller ID. Publication marks the drafted districts as edited, so the preview must already treat them as kept, or an object wholly in two new districts goes elsewhere later. Also the same: `ST_Intersects` (a district that only touches wins over "no district"), shown objects only, emptied as in `count.ts` (has buildings now, none after, hidden and object-edited ones not counted). One SQL text and one domain function of refusals for preview, publication and import, not a copy. The candidate set must be all objects that touch the changed area of any drafted district, both sides of the change; compare with a full assignment in a test | API (ties, wholly in two drafted, partly, none, touching, emptied, district with no building before); unit |
| G-2 | blocker | **Figures of another moment.** A save, discard, colleague's draft or map update between two statements or two requests gives numbers of one release beside a list of another, or old figures beside a new draft. `base` does not change when only houses change, and the page reads the draft once (`staleTime: Infinity`). Read in one statement or one `REPEATABLE READ READ ONLY` transaction; return version, base and release ID (12c-3c repeats all three); answer a clear conflict for another version or base; key the page query by them; drop the figures on save, discard, "Check again"; say that unsaved changes are not counted; none for an `OUT_OF_DATE` draft | API; Storybook |
| G-3 | blocker | **Not finished reads as harmless.** Preview over the time limit, problem search omitted (`problems` absent), or complaints not counted must each be shown as unknown, never as 0, an empty list or "nothing prevents publishing". Say where "check not finished" comes from: the `problems` of the same draft version. Running the overlap search a second time inside the preview does not fit the budget | unit; API; Storybook |
| G-4 | major | **Time and database load.** Measured: 0.5 s for a strip, 2.1 s for exchanged outlines, over the 2 s statement and near the 3 s transaction of `admin-database.ts`. A ring-shaped changed area has the bounding box of the city, so the GiST index `geo_object_geometry` does not help: cut it into parts (`ST_Dump`, `ST_Subdivide`). An outline rounded to 7 decimals differs from its neighbour along its whole border, so the changed area includes that hairline. Turn `jit` off. No `FOR UPDATE` on the city. A draft too costly ends as 503 or "not counted", never 500. A single 2 s statement limit may make large drafts never countable: state the limit chosen and that 12c-3c then refuses | API (limit path); read |
| G-5 | major | **Repeated and parallel calls.** `AP/session.ts` retries every 503 twice, so one slow preview runs three times. The admin pool has 2 connections and waits 1 s: two tabs, or the preview beside the draft `GET`, make saves, city and map update pages answer 503. A left page or a gateway time-out does not stop the statement. Set `retry: false`, give the preview its own pool of 1 (or refuse a second one at once), do not start it inside the saving lock | unit; API (parallel); Storybook |
| G-6 | major | **Open complaints.** `COMPLAINTS_LIMIT_MS` (2 s) plus the calculation (3 s) leaves nothing of the gateway's 5 s: call beside or before the SQL, never inside the transaction. The count must cover all moved objects, not the listed 100, and the client cannot send their IDs. Failure keeps the other figures and offers "Try again" (P-6). It counts `OPEN` and `IN_PROGRESS` of every moderation state, by object, while a transferred complaint may already belong to another district: the text must not say "complaints of district A". The number is "now" and may change before publishing | API (with and without `complaint-service`); unit |
| G-7 | major | **What the answer tells.** Same role (`PLATFORM_ADMIN`) and route guard as the draft, line in `CITY_ADMIN_ROUTES`, pacts, permission matrix, `Cache-Control: no-store`. Totals (and at most per pair or per listed object) only; no complaint identifiers, and no error detail or log line with the answer of `complaint-service` | API (401, 403 by role, unknown city); contract |
| G-8 | major | **Lost answer (backlog 2).** The limit must be longer than the gateway can take (session read plus 5 s, so above 10 s) and cover the whole task, including `reread` in `compare`, `open`, after an empty save, and the discard dialog. A timed-out save may still be stored: keep the `unanswered` mark, and the text must not say "not saved". The next save must find it stored, not overwrite or report a colleague | unit (fake timers); Storybook |
| G-9 | major | **Page left and reopened during a save (backlog 3).** The old hook's `reread` is a refetch of an unmounted query (`gcTime: 0`) and can give old data to `compare`, which may send again; the new page may have read the draft before the save ended. The outcome must live with `BoundaryWorks`, belong to the owner (`ownership`, cleared by `clear`), be said once, and make the open page read again | unit; Storybook |
| G-10 | major | **List of 100.** "By name" needs a language, a collation and a tie-break by ID, or it differs between calls and between `uk` and `en`; say that 100 of N are shown. Titles are those of the old district and may repeat (P-10). "Show on the map" needs a place or bounds in the answer (a long street makes it large) and a mark, or the object cannot be told apart; it must not move points, drop the choice or stay after the figures changed; without a canvas no button | API (order); Storybook |
| G-11 | minor | **Backlog 4 and 5.** `answers.far` checks only the lock and `canEdit` is known in the workspace, not in the hook: a question open while the map goes out of date must not change the work. A refusal must not return after a discard. Backlog 7: unit test of the saving flag, second part of its AC-08, story of the byte limit | unit; Storybook |
| G-12 | minor | **Rollback.** An older server has no route: the new panel must show "could not be counted", not break the page. Deploy server first | read |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Refusal rules, unknown against zero, time limit, owner and kept outcome, failed complaint call |
| API (own city) | Ties and candidate set, one moment (version, base, release), roles, complaint totals, no complaint service if the stack allows it, order of the list, two parallel calls |
| contract | New route and optional figures |
| Storybook | Loading, unknown, out of date, 100 rows, "Show", saving lock, late messages |

**Not provable:** time, memory and plan on Kyiv, real shapes, true races, agreement with a publication that does not exist yet. State Kyiv time as unmeasured, not as met. The trial of P-14 and reconciliation is after 12c-3c.

## 6. Exploratory charters for the final human review

1. Explore the preview with a large, real draft (a wide strip moved, two districts exchanged) with a Kyiv map to discover waiting times and "not counted" states that the admin cannot get out of.
2. Explore moved borders along long streets, courtyards and overlaps with the list and "Show on the map" to discover objects that move although the admin would not expect it.
3. Explore two admins with one city (saving, discarding, updating the map) to discover figures that stay on screen although they are no longer true.
4. Explore a slow or cut network while saving, leaving and reopening the page, signing in as another person, to discover locks, messages or work that belong to the wrong moment or person.
5. Explore the page by reading only its text, with complaints on moved objects, to discover whether an admin understands what would happen to them and what blocks publishing.
