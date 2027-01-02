# Test plan: stage3-district-follow (slice 12c-4a)

Base: `main` at `26d4278`. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (critical). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run**, no browser tester, no CI. E2E budget 0. Nothing was run for this plan. The build of the server side has started in the working tree; names of new functions and files may differ.

Short paths: `GEO` = `services/geo-service/src`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. C, PA, PB, K, "follow", "withdraw", "waits" and "nothing changed" are as in the criteria. K is a second city.

**Titles.** New titles start with `stage3-district-follow AC-NN` and the requirement IDs, and say in brackets which part they prove: `(statements only)`, `(the help only)`.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different thing.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | A request changes nothing that anybody sees | api (A2); contract (C1) | Rows, draft and residents' answers need the database | new `API/district-follow.spec.ts` | automated |
| AC-02 | Who may ask | api (A1, matrix, bypass); contract (C1, C2) | Sessions, CSRF and gateway need the stack | same; `API/permissions/matrix.ts`; `API/gateway-bypass.spec.ts` | automated |
| AC-03 | Every refusal, two at once | api (A1, A3); unit (U4, U5, U6) | Locks need real transactions; order and silent process need a fake | `district-follow.spec.ts`; new `GEO/domain/district-follow.spec.ts`, `GEO/application/district-follow.spec.ts` | automated |
| AC-04 | A waiting report goes out of date | api (B1); unit (U5, U6) | Staged rows and report come from a real job | new `API/district-follow-import.spec.ts` | automated |
| AC-05 | The next panel update takes OSM's border and name | api (B2); unit (U1 to U3) | Assignment and merge are PostGIS | same | automated |
| AC-06 | Dead ends and gone districts | api (E1 to E4); unit (U1) | Matching by overlap and failures need the job | new `API/district-follow-ends.spec.ts` | automated |
| AC-07 | Renewal and terminal import keep the district | api (B3, R1); unit (U1, U10) | Command and renewal are processes of the stack | `district-follow-import.spec.ts`; `API/kept-renewal.spec.ts`; `GEO/map-import/{command,panel-cities}.spec.ts` | automated |
| AC-08 | Taking back; what ends a request | api (A3, E1); unit (U1, U5) | Publications of borders and updates are jobs | `district-follow.spec.ts`; `district-follow-ends.spec.ts` | automated |
| AC-09 | `edited` in the draft read | api (A2, B1); unit (U8); contract (C1) | 100 m is `ST_DWithin`; the gone mark comes from a stored report | `district-follow.spec.ts`; `GEO/application/boundary-draft.spec.ts` | automated |
| AC-10 | Log entries, append-only | api (A2, B2); unit (U3, U5) | Written rows and trigger are the database | both files | automated |
| AC-11 | Page, dialogs, ends of the task | storybook (S1 to S8); unit (U11) | What an admin sees; time is controlled in unit | new `AP/boundary-follow.stories.tsx`; new `AP/district-follow.spec.ts`; `AP/boundary-tasks.spec.ts` | automated |
| AC-NFR-01 | 360 px, keyboard, focus, announcements, texts, help | storybook (S9); unit (H1 to H3) | axe and width in the runner; texts are files | `boundary-follow.stories.tsx`; `scripts/help.spec.mjs` | automated |

**Placement rules applied:** order of checks, statement conditions, report rules and task ends in unit; answer shapes in contract; rows, locks, roles and job results in API; what an admin sees in Storybook. Each map job costs seconds, so API cases share cities and jobs (section 4).

## 2. Unit tests

| # | File and cases | Deliberate break (must turn red) |
|---|---|---|
| U1 | `GEO/map-import/job.spec.ts`, `stage.spec.ts`, `command.spec.ts`, statements only. With an update ID, the kept-borders query, every statement of `keepDistricts`, the overlap step, the assignment and the count exclude waiting districts. Without one (`readKeptBorders`, command) each statement holds no `follow_requested_at` condition. "Waiting" is strictly later than `manually_edited_at`, false for null | `readKeptBorders` asks as the panel; leave one of the five places on "edited"; `>=` |
| U2 | `GEO/domain/map-report.spec.ts`: `follows` gives `FOLLOWS_OSM` with the current name (`oldName` when renamed), also for a gone district together with `DISTRICT_DISAPPEARS`; a report with `follows` and no change is not up to date. Existing rows of `DistrictRow` get `follows: false` | up to date when border and name are equal; warn with OSM's new name |
| U3 | `GEO/map-import/publication.spec.ts`: add step `given back` to `STEPS`, before `updated`; `followedDistricts` in the entry, absent without one; a throw at that step and after it rolls back | remove marks after the merge or outside the transaction; entry without the old mark time |
| U4 | new `GEO/domain/district-follow.spec.ts`: each row of spec 4.3 with code and field; order shown by cases with two faults at once | swap any two checks |
| U5 | new `GEO/application/district-follow.spec.ts`, fake store and `Clock`: unlocked job read first; running update and running borders refuse, dead ones do not; silent process does not refuse; allowed in a disabled and a not-open city; actor from the session; a `READY` report (also up to date) reads `OUT_OF_DATE` through `stateOf`, not cancelled; refusal writes nothing; one entry with the exact values of spec 4.7 | assert the state through `stateOf`, so a stored field that changes nothing fails; refuse on a silent process; log on refusal |
| U6 | new `GEO/infrastructure/district-follow.spec.ts`, statements only: city `FOR UPDATE`, `lockMapUpdates`, job read, district, draft; the report statement names this city and `READY` only | lock order; statement without the city |
| U7 | `GEO/api` controller spec (400 for missing, extra, wrong type, bad ID), `GEO/api/access.spec.ts`, `services/api-gateway/src/app.spec.ts` (staff session, CSRF, forwarded, 400 for a bad `districtId`) | drop the role guard or `parseUuid` |
| U8 | `GEO/application/boundary-draft.spec.ts` and store spec: `edited` only for edited shown districts; `canFollow`; neighbours without waiting, hidden and itself; `followRequestedAt` only while waiting; `osmGone` by `isGone` and equal Ukrainian name, with and without date | send `edited` for all; list a waiting neighbour |
| U9 | `GEO/infrastructure/migrations.spec.ts`: journal entry; `0010` is exactly the one `ALTER TABLE`. The list of readers of `data_release_id` stays | add a default or a backfill |
| U10 | `GEO/map-import/panel-cities.spec.ts`: the renewal passes on the kept borders of a waiting district and writes no mark change | renewal asks as the panel |
| U11 | new `AP/district-follow.spec.ts` (pure rules of spec 4.2: every reason, both buttons, the one-condition cases with all true as control, neighbour and `endsRequest` names); `AP/boundary-tasks.spec.ts`: one PUT with the version seen, 29,999 ms locked and 30,000 ms `noAnswer`, 204, 409, 503, other 5xx, other refusal, page left (told once to its owner), other person (nothing sent or told) | retry; `busy` for a network failure; button while unsaved |

### Text and help checks

| # | File | Change | Deliberate break |
|---|---|---|---|
| H1 | `scripts/help.spec.mjs` | `admin.boundary.follow.*` (exact set) and `admin.mapUpdate.warnings.followsOsm` equal spec 8.2, both languages | change one `uk` text |
| H2 | same | `district-boundaries`: add a `withFollowing` step (section and changed sentence). `map-update`: `editedSection` gets the added sentence, or the test of `stage3-edited-borders` AC-07 fails | omit one sentence |
| H3 | `packages/ui/src/help/articles.spec.ts`, `packages/i18n` specs | Bold names of "District boundaries" add `follow.action` and `follow.withdraw`; `uk` and `en` keys match | bold differs from the button |

## 3. Contract tests

**C1.** `apps/admin-panel/test/contract/consumer.spec.ts` and `services/geo-service/test/contract/provider.spec.ts`: PUT 204; 409 `VERSION_CONFLICT`; 409 `CONFLICT` (`mapJob`, `draft`); 404; 503. Draft with `edited` (with and without `followRequestedAt`, `osmGone`) and without it. `CityMapUpdate` with `follows` and `FOLLOWS_OSM`. **C2.** `services/api-gateway/test/contract/{consumer,provider}.spec.ts`: the PUT passes with its status. Break: rename `neighbourIds`; answer 200 with a body.

## 4. API tests

**Run order.** A follow is refused while **any** map job runs, so no follow test may sit in `api` or `catalog-sync`. Three new projects, one file each, `fullyParallel: false`, `mode: 'serial'`: `district-follow` depends on `boundary-publish-jobs`, then `district-follow-import`, then `district-follow-ends`; `log-scan` depends on the last. The three files join the `testIgnore` of `api`. Matrix and bypass run in `api`: PUT `{}` is 400 before any job check.

| # | Criteria (jobs) | Case and control | Deliberate break |
|---|---|---|---|
| A1 | AC-02, AC-03 (one held update in K, cancelled) | `followable` city. Guest, resident, each staff role, PA direct on geo, no CSRF: 401, 401, 403, 401, 403; bad bodies and IDs 400; every 404 and 409 of spec 4.3 with its field, each under 5 s; draft `CURRENT` and `OUT_OF_DATE`; `mapJob` while K's update is held; dead `boundary_publication` row of the city (`PUBLISHING`, past lease) lets a follow pass. After each refusal: `liveRows`, log and draft equal | check role after the city; ignore `map_update`; dead row refuses |
| A2 | AC-01, 02, 09, 10 (none) | C with PB's draft of West's outer edge; North 150 m from East; 50 m gap between West and East. Draft read: `edited` of East, neighbours West only, no `osmGone`; `canFollow` false without OSM ID and without source (controls). Follow East: 204, version +1, only `follow_requested_at` differs, public answers equal, no job row, no stand-in request; draft version, base, `CURRENT`, PB saves. West waits: gone from neighbours. Two equal withdrawals at once: 204 and 409 `VERSION_CONFLICT`, one entry; follow again. Entries equal spec 4.7; `UPDATE` and `DELETE` fail. Disabled and not-open city: 204, state kept | bump the draft version or base; write the mark; neighbour by `ST_Intersects`; two entries |
| A3 | AC-03 (held publication), AC-08 b, c (2 publications of borders) | East waits. (c) PB publishes West's outer edge: East still waits. (b) PB confirms a move of East's border; `publicationHold().beforeRelease`; follow and withdraw answer 409 `mapJob` under 5 s, nothing changed; let go: `PUBLISHED`, East no longer waits, `edited` without `followRequestedAt` | lock the city before reading the job (503); (c) clears all requests; (b) keeps the request |
| B1 | AC-04, AC-09 gone (C: 3 reports; K: 1) | K has a ready report. C: East gone from OSM, its buildings through its kept request: report up to date; draft: `osmGone` with the stand-in's date. Refused follow: still `READY`. Follow East: `OUT_OF_DATE`, publish 409, no release. New update at once (East waits): withdraw: `OUT_OF_DATE`. A report with changes: follow: `OUT_OF_DATE`. K stays `READY` | outdate no up-to-date report; outdate K; mark it `CANCELLED` |
| B2 | AC-05, AC-10 (3 reports, 3 publications) | `followedCity()`, open complaint on H1. Follow West; OSM renames it. One request with `eastmost` under x=600 none, one over it. Warning `FOLLOWS_OSM` West, 1 hidden; publish `{}` 409; with tick: West x 0 to 400, new name, same ID, unit, route, no mark; H1 hidden; complaint equal; H3 in East; East equal. Follow, withdraw, follow East, one stale refusal: 3 entries for East; second update: East x 400 to 800, H1 shown in East; entry `MAP_PUBLISHED` with `followedDistricts` for East. Then `keep` West without a border and follow: report not up to date, publishing removes the mark | panel job asks as the command (West keeps); no warning; merge before removing marks; no `followedDistricts` |
| B3 | AC-07 command (3 command runs) | `followedCity()`, East waits: `--publish`, `--publish --refresh` (asks for East's border), `--publish --if-missing` after `age`. Border, name, request and log entries unchanged | command takes waiting as not edited |
| R1 | AC-07 renewal (1 renewal) | Fourth case of `kept-renewal.spec.ts`: follow East of the published panel city, `age`, `renew()`: no stand-in request, East equal and still waits, no follow or publish entry added | renewal takes waiting as not edited |
| E1 | AC-06 c, e; AC-08 a, d (city X) | Before follow: silent East border: `SOURCE_UNAVAILABLE`. Follow East. Silent still set: report `READY`, cancel: still waits. OSM East without buildings, kept answer H2: `DISTRICT_EMPTIED`, still waits. Withdraw; serve one added building: publishes, East keeps border and name | ask East's border while waiting; drop the request on cancel or failure |
| E2 | AC-06 f (city X again) | Names moved to the other relation. Follow East: `DISTRICT_NAME_TAKEN` naming West. Follow West: publishes both OSM names | keep the check on waiting districts |
| E3 | AC-06 a, d (cities Y, Z) | a: before `DISTRICT_EMPTIED`; follow; `DISAPPEARING` with 1 open complaint and tick; East hidden, unit inactive. d: follow; new relation covers more than half: report shows renamed; publish: same district ID and unit | overlap step still skips waiting (d gives a new ID); count still calls it edited (a) |
| E4 | AC-06 b (city W with South) | Before: `DISTRICT_NAME_TAKEN` naming East; follow; publishes the OSM names | as E2 |

**Fixtures to build first**

1. `tools/overpass-double`: the present stand-in gives every kept border of a city the same `buildings[relation]` and fails only whole cities, so AC-05, AC-06 c and e cannot be shown. Add an optional `borders: [{ eastOf, elements?, failure? }]` to `CityData`, applied to a `poly` query whose largest longitude is above `eastOf`, and record that longitude as `eastmost` in `SeenRequest`. Without the option nothing changes (`kept-districts` AC-01 relies on the present answer). Failure status 500, which the client does not retry.
2. `API/fixtures/map-update.ts`: `building` gets an optional width (H1 20 m, H3 40 m, H2 20 m).
3. New `API/fixtures/district-follow.ts`:
   - `follow(visitor, cityId, districtId, wanted, status)` with the version read from the draft, `editedOf`, `followEntries(cityId)`;
   - `followable(boundaryCity)`: by SQL an OSM source for the city, OSM IDs, marks;
   - `followedCity()`: a `mapCity` whose first command publishes the border at x=500, then both marks by SQL, then the stand-in serves x=400. No publication of borders is needed. One street and one area lie wholly west of x=400, so that the hidden count is exactly H1; add none outside it.
4. Marks set by SQL are `now() - interval '1 minute'`: the request time comes from the service's clock, and a database clock ahead of it would leave the district not waiting.

**Data.** Own cities with run markers only. Cleanup is `closeBoundaryCities`, `close()` and `closeAll`, which remove named folders: **no test lists a bucket or deletes by pattern**. `mapCity` and `renew` refuse any Overpass address but the stand-in. Log rows stay. Held jobs are released or cancelled in `afterEach`.

## 5. Storybook

New `AP/boundary-follow.stories.tsx`. `fakeBoundaries` and `BoundaryApi` get the new method with a default that follows the rules of 4.3.

| # | Criteria | Story and assertions | Deliberate break |
|---|---|---|---|
| S1 | AC-11 | List: edited, no OSM ID, no source, waiting, not edited; with and without a map; button names hold the district | button for `canFollow: false`; wrong reason text |
| S2 | AC-11 | No button and why: `job` (other city, own borders), `inDraft` (current and out-of-date draft), `unsaved` (Follow only); none before the publication state is read; silent process keeps buttons | hide Withdraw for `inDraft` |
| S3 | AC-11 | Dialog with neighbours, gone with date, gone undated, waiting report; control with none. Cancel sends nothing | show an optional sentence always |
| S4 | AC-11 | Confirm and withdraw: one call each with `follow` and version; `done`, `withdrawn`; draft and state read again; unsaved work of another district kept | send the draft version; drop the work |
| S5 | AC-11 | 409, 503, other refusal, 30 s timer: its text, both reads, no second call; answer after the page was left is said once by the next | say on every mount |
| S6 | AC-11 | `AP/map-edited.stories.tsx`: report with `FOLLOWS_OSM`, both languages; tick needed | no text for the kind |
| S7 | AC-11 | `AP/boundary-publish.stories.tsx`: draft that lists a waiting district shows `endsRequest`; control without | always show it |
| S8 | AC-11 | `AP/boundary-owner.stories.tsx`: dialog closes on another sign-in, no call, nothing said to the other person; late answer too | keep the dialog |
| S9 | NFR-01 | 360 px, `uk` and `en`, long names: list, dialog, results, warning, publication line; keyboard; focus into the dialog and back; on the heading, never on the body, when a button goes; one status per result; axe, no sideways scroll | no live region; focus lost |

## 6. Risk gaps

G-1: B2, U8, S3. G-2: B1, U5. G-3: B3, R1, U1, U10. G-4: A2, E1, S3. G-5: A1, A3, U6. G-6: A1, A2, U4. G-7: E1, E2, E4. G-8: E3, B1, S3. G-9: A2, B2, U5. G-10: S4, H1. G-11: A3. G-12: `ROLLBACK.md` only. G-13: A1, S1.

## 7. Regression, data and gate

**Existing tests that change:** `playwright.config.ts` (three projects, `testIgnore`, `log-scan` dependency); `permissions/matrix.ts` (one row: PUT `.../follow-osm`, platform only, `{}` 400); `gateway-bypass.spec.ts` (`GEO_ADMIN_PATHS`); `kept-renewal.spec.ts` (R1); `publication.spec.ts` steps; `map-report.spec.ts` rows; statement specs where U1 and U8 say; `boundary-story-kit` fakes and any story that counts `api` or `window.fetch` calls; H1 to H3. `permissions/completeness.spec.ts`, `log-scan.spec.ts`, speed lists, backup specs: no change expected.

**Must pass unchanged:** `API/map-update`, `map-publish`, `new-city-*`, `kept-districts`, the first three cases of `kept-renewal`, `boundary-*`.

Local disposable stack with Docker for tiles; no new setting or credential. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run.

**Before review, affected only:**

```bash
pnpm --filter geo-service test:unit && pnpm --filter admin-panel test:unit
pnpm --filter api-gateway test:unit && pnpm --filter osm-import test:unit
pnpm --filter @msrp/ui test:unit && pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm test:contract
pnpm --filter @msrp/ui test:storybook boundary map-
pnpm --filter api-tests test:api district-follow kept-renewal   # the dependencies run too: nearly the whole suite
```

**Before acceptance, once** (migration, public contract, permissions, import): `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole). A run with skipped tests is not a pass. Named as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 8. What stays unproven

The points of `spec.md` 7, and: a silent import process at a request (unit only); true simultaneity (A2 sends two requests at once but cannot force the interleaving; lock order is shown as statements); a terminal import that holds the city during a request; a request between the staging and the merge of a command; that a real Overpass server answers a border as the stand-in rule does; backup, restore, going back and the migration on a filled database.

## SPEC-ISSUE

Criteria and spec are not edited. None blocks the build.

1. **AC-08 (a), also (b): "a map update is published".** With the stand-in as in C, a city whose East keeps its border gives a report that is up to date, and publishing it is refused. The tests add one building to the data so that there is something to publish.
2. **Spec 4.6, the name in `FOLLOWS_OSM`** when OSM also renames the district is not said. The plan asserts the name the district has now, as the working tree does; AC-05 does not contradict it.

## 9. Counts

- Primary layer per criterion (12): api 10 (AC-01 to 10), storybook 2 (AC-11, NFR-01); unit, contract, e2e, acceptance-only 0 as primary.
- Test entries: unit 11 (U1 to U11) and 3 text checks (H1 to H3); contract 2 (C1, C2); API 11 (A1 to A3, B1 to B3, R1, E1 to E4); Storybook 9 (S1 to S9). Each entry holds several cases.
- Acceptance check: `ui` 0, `automated` 12.
- **E2E budget: 0.**
