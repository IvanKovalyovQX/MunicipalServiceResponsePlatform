# Test plan: stage3-boundary-preview (slice 12c-3b)

Base: `main` with 12c-3a. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (standard). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run**, no browser tester, no CI. E2E budget 0. Nothing was run for this plan. Names of new functions, fields and files may differ.

Short paths: `GEO` = `services/geo-service/src`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. C, West, East, PA and "changes" are as in the criteria. Places are metres from the south-west corner.

**Titles.** New titles start with `stage3-boundary-preview AC-NN` and the requirement IDs, and say in brackets which part they prove: `(statements only)`, `(the model only)`, `(the help only)`.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different thing.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Moved objects, pairs, nothing changes | api (A1); contract (C1); storybook (S1) | Only PostGIS assigns; shape is a contract; mark and list are page | new `API/boundary-changes.spec.ts`; `AP/boundary-changes.stories.tsx` | automated |
| AC-02 | Ties; the import assigns the same | api (A2, A3); unit (U1) | Shares and ties are SQL; one text for both is code | `boundary-changes.spec.ts`; new `API/boundary-changes-import.spec.ts` | automated |
| AC-03 | In no district; emptied | api (A4); unit (U2); storybook (S2) | Assignment is SQL; refusal rule is domain; section is page | `boundary-changes.spec.ts`; new `GEO/domain/boundary-changes.spec.ts` | automated |
| AC-04 | New overlaps and gaps; unchecked | api (A5); unit (U3); storybook (S2, S3) | The selection of 100 is SQL (SPEC-ISSUE 1) | `API/boundary-problems.spec.ts` | automated |
| AC-05 | Open complaints, known and unknown | api (A6, A9); unit (U4); storybook (S4) | Real counts need complaint-service; 0 against unknown is the use case | `boundary-changes.spec.ts`; new `API/boundary-changes-complaints.spec.ts` | automated |
| AC-06 | 100 of 120, stable order | api (A7); storybook (S5) | Order is SQL; names of buttons are page | same | automated |
| AC-07 | When it is read, failed, dropped | storybook (S3, S6); unit (U5); api (A8) | Sequence is the page; refusals of the version are the server's | `boundary-changes.stories.tsx`; new `AP/boundary-changes.spec.ts` | automated |
| AC-08 | Roles, errors, headers, no complaint data | api (A10); contract (C1) | Only the running stack has sessions and the gateway | `boundary-changes.spec.ts`; `API/permissions/matrix.ts` | automated |
| AC-09 | No answer in 30 s; page left | unit (U6, U7); storybook (T1 to T4) | Time is controlled only in unit; what is said is page | new `AP/boundary-tasks.spec.ts`; `boundary-work.stories.tsx`, `boundary-owner.stories.tsx` | automated |
| AC-10 | Late confirmation; old messages | storybook (T5, T6); unit (U8) | Dialog and alert are page | `boundary-points.stories.tsx` | automated |
| AC-NFR-01 | 360 px, keyboard, languages, help | storybook (S7); unit (H1 to H3) | The runner checks axe and width; texts are files | `boundary-changes.stories.tsx`; `scripts/help.spec.mjs` | automated |
| AC-NFR-02 | Limits, own pool, 503, no retry | unit (U9, U4, U5); api (A9, the complaint part) | A slow count cannot be made on the stack without stopping other files | new `GEO/infrastructure/boundary-changes.spec.ts` | automated |

**Placement rules applied:** assignment, order and role checks need the database and the stack, so API; statements, limits, refusal rule, task sequence and time in unit; answer shape in contract; what an admin sees in Storybook.

## 2. Unit tests

| # | File and cases | Arrangement that must be shown | Deliberate break (must turn red) |
|---|---|---|---|
| U1 | `GEO/map-import/stage.spec.ts` and the store spec (U9). The assignment in the import and in the changes is the one text of `district-assignment.ts` | Both recorded statements contain the exported fragment | a copy with another ordering in one of them |
| U2 | `GEO/domain/boundary-changes.spec.ts`: refusals. Objects in no district; emptied = has shown buildings now and none after; one with its own edit mark counts; a district without buildings now is not named. The same predicate as the import's | Each "not named" case has a named one beside it | count areas as buildings; name a district that had none |
| U3 | `GEO/domain/boundary-draft.spec.ts` (`newTotal` goes through `problemsOf`; list still by area) and `postgres-boundary-store.spec.ts` (statements only: the cut is ordered new first, then area, before `LIMIT`) | - | order by area only; `newTotal` from the listed items |
| U4 | new `GEO/application/boundary-changes.spec.ts`, fake store and complaints with held promises. Complaints are asked while the store's promise is still held; the sum covers all moved objects (more than 100); failure: `openComplaints` absent, also per item; nothing moved: 0 although the call failed; another version, no draft, out-of-date, other base: the four refusals; 503 of the store passes | 101st moved object has a complaint; the total is above the sum of the listed ones | await the store first; sum the listed only; 0 on failure; absent when nothing moved |
| U5 | new `AP/boundary-changes.spec.ts`: the query options of the section, run in a `QueryClient` with the **defaults of `session.ts`**, fake timers, a 503. One request after 60 s; key holds city, version, base; `gcTime` 0; no refetch on focus or reconnect | Control: the same client repeats a query without these options | remove `retry: false` |
| U6 | new `AP/boundary-tasks.spec.ts`. Needs the save, open and discard sequences outside React (a pure module taking `api`, `works`, `reread`). Fake timers, one held promise per await: save, reading after a 409, second send, reading after an empty save, reading of "open", discard, reading after a discard. At 29,999 ms locked; at 30,000 unlocked. Save: `edit.noAnswer`, work and its `unanswered` mark kept. Discard: `discard.noAnswer`. Then release the held answer (success and 409): **nothing further is sent** and no later task's lock ends | Each row first asserts that its promise is the one that is held. The 30 s start at the press: one case spends 20 s in the first await and 10 s in the second | deadline per request; remove the mark on timeout; let a late 409 resend |
| U7 | same, and `AP/boundary-work.spec.ts`. After U6's timeout `settle` with the stored draft: stored, no conflict, no second send. Outcome of a save kept in `BoundaryWorks`: taken once; removed by `clear`; not given after `doubtOwner` or another `claim` | Before each change the outcome is there | keep it outside `clear`; do not mark it as said |
| U8 | `boundary-work.spec.ts`: a move, far move and join on work whose reading is out of date change nothing and add no step. Needs the rule in the model, not only in the hook | Control: the same on a current reading adds a step | check the lock only |
| U9 | `GEO/infrastructure/boundary-changes.spec.ts` (fake database as `postgres-boundary-store.spec.ts`). `BEGIN ... REPEATABLE READ READ ONLY`, statement 3 s, transaction 3.5 s, `jit` off; no `FOR UPDATE`, no write; one `COMMIT`, connection released. `57014`, `25P04`, `55P03`, `53200`, `54000`, `54001`, `54023`, XX000 of shapes and "timeout exceeded when trying to connect": 503, no rows, nothing of the shapes in the log; `42601` stays. Pool: `max` 1, connect wait 1,000. Source text: `GEO/main.ts` gives this store the preview pool, not `adminPool` | One case per code; 503 carries no partial count | give it the admin pool; default isolation; map every error to 503 |

Also `GEO/api/boundary-draft.controller.spec.ts` (missing and malformed `version`, `base`: 400; `no-store`), `services/api-gateway/src/app.spec.ts` (the new route needs a staff session and is forwarded with its query), `tests/perf/speed/contract-list.spec.ts` (the path joins the exact `NOT_READS` list).

### Owed tests (spec 5.5)

| # | Owed | Plan |
|---|---|---|
| O1 | 12c-2c item 7, saving flag | `boundary-work.spec.ts`: `beginSaving` locks that city only; an old `end` does not end a newer save; `clear` removes it. Break: delete without comparing the symbol |
| O2 | 12c-2c item 7, second part of AC-08 | `boundary-points.spec.ts`, "a place that is free again". `toContainEqual` on the sent outline holds with or without the rule, because `changeOf` sends all points. The case must assert `unsavedIn`/`draftOf` for a district whose **only** real difference is the point that arrived at the editing place. Developer runs the break (in `withoutAdded`, drop every added key without the `placeOnSide` test) and records red. If no geometry can show it, report that; do not keep a test that cannot fail |
| O3 | 12c-2c item 7, byte limit | Story in `boundary-points.stories.tsx`: below 10,000 positions, just under 262,144 bytes (longitudes such as -179.1234567, as the `long` fixture of `boundary-work.spec.ts` does by size); control: sent before the add; after "Add point" and a move: `tooLarge`, nothing sent. Break: count bytes without the new points |
| O4 | 12c-3a item 6 | `API/kept-districts.spec.ts` AC-01: read `warnings` of the update in `READY`, before publishing (today read after publication, where there are none). Split `publishReport` there. Break: server adds `DISTRICT_DISAPPEARS` for a kept district |

### Text and help checks

| # | File | Change | Deliberate break |
|---|---|---|---|
| H1 | `scripts/help.spec.mjs` | New: `admin.boundary.changes.*`, `problems.largest`, `discard.noAnswer` equal spec 8.2, both languages. The present "the page says what was approved" compares **all** of `boundary.edit` to 82 keys: overlay `noAnswer`, `distanceNear` and the `uk` `joinText` (84) | old `largest` text; old `uk` join text |
| H2 | same, article `district-boundaries` | The composed expected text gets the three changes of 8.3, both languages | keep "A point cannot be put onto another one." |
| H3 | `packages/ui/src/help/articles.spec.ts` | Bold names add `changes.again` | bold differs from the button |

## 3. Contract tests

**C1.** `apps/admin-panel/test/contract/consumer.spec.ts` and `services/geo-service/test/contract/provider.spec.ts`: the changes with moved, outside and emptied and `openComplaints`; the same without `openComplaints` (total and items); 409 `VERSION_CONFLICT`; 409 (`base`, `INVALID`); 503; `problems.newTotal` in the present draft cases and stubs. Internal contract with `complaint-service` unchanged, rerun. Break: send `openComplaints: 0` for "unknown"; rename `releaseId`.

## 4. API tests

**Run order.** No new Playwright project. No new case starts a map update in the panel or stops a shared service. Add `boundary-changes.spec.ts`, `boundary-changes-import.spec.ts` and `boundary-changes-complaints.spec.ts` to `CHANGE_CATALOG` (they add cities); the import command already runs there (`boundary-drafts`). `test.describe.configure({ mode: 'serial' })`.

**Data.** The stand-in city cannot give AC-01: its East houses at x 460 to 490 (three of them) lie in the new strip, and a street there is split in half by x = 500. So A1, A4, A6 and A7 use `boundaryCity(WEST, EAST)` with objects inserted by SQL, exactly those of the criterion. H3 (470 to 510) is 75% West, so it moves. "Total 4" is then exact.

| # | Criterion | Case and control | Deliberate break |
|---|---|---|---|
| A1 | AC-01 | C with H1, H3, H2, one street section and one area inside x 400 to 500 in East, plus a West house and a hidden East house at x=440. Border to 500. Total 4, one pair, 2/1/1, each item's title, detail, both IDs, `bbox` compared with the inserted shape. `liveRows` and the two draft tables equal before and after | count hidden; H3 by "wholly covered" only; write anything |
| A2 | AC-02 ties | (a) widen West only: H4 (450 to 470) stays, H5 (390 to 430) moves. (b) Three districts: present P moved away by the draft, drafted D and unmarked U both cover the object wholly: D, with D the **larger** ID (assign shapes by sorted ID after creation). (c) the same with a stored edit mark on U: smaller ID. (d) P moved away and D only touches the object: moves to D, `outside` 0; control 1 m further: `outside` 1. (e) an object with its own edit mark in a strip stays. (f) exchanged outlines of West and East, and objects far from the change, inside a hole and beside a hairline of 7 decimals: **the expected district of every object is written out**, which is the comparison with a full assignment | smaller ID first; drafted not kept; current district not preferred; `ST_Area` share without `ST_Intersects`; candidate set from one side of the change |
| A3 | AC-02 import | `mapCity()` with an own edition: buildings H4, H5, houses well inside each district and one far away; no street across the border. `command(true)`, draft widens West to 500, read changes. Then copy the stored draft outline into West's `boundary`, set `manually_edited_at`, `command(true)` with `buildings[city.relation]` served. District of **every** object equals "changes' new district, else the one before"; set of moved IDs is not empty | preview treats the drafted district as not kept |
| A4 | AC-03 | (a) East's east side to 700, buildings between 700 and 800: `outside` total, groups by district and type, items, none of them in `moved`. (b) border at 790, a third district without buildings also drafted, one hidden East building east of 790: `emptiedDistrictIds` = East only. Control: East building with its own edit mark: not emptied | emptied counts hidden; names the third district; outside counted as moved |
| A5 | AC-04 | `boundary-problems.spec.ts`. (a) East's west side to 410: 0 moved, `total` 1, `newTotal` 1; control: before the draft 0, and a published gap counts in `total`, not in `newTotal`. (c) West with 101 holes of 30 m (900 m²), a draft that opens a new gap of 200 m²: `total` 102, `newTotal` 1, the new one is among the 100 and the list is ordered by area | cut by area only |
| A6 | AC-05 numbers | City of A1 once the catalog has its units (`unitCount` as in `map-publish`). `submitted`: on H1 one open, one taken, one `closeAs`; on H2 one open. `openComplaints` 2, H1 item 2. In the city of A7 one complaint on the object that is **120th** by order: total 1, no listed item has a number. Control for "0": a draft that moves nothing | count closed; count H2; sum listed only |
| A7 | AC-06 | 120 East buildings inside the strip, with sort keys unlike insert order, ID order and title text, and equal titles in groups. Two reads, with `accept-language` `uk` and `en`: total 120, groups add to 120, the same 100 IDs, equal to the list computed in the test by (sort key, ID) | order by title or ID; no tie-break |
| A8 | AC-07 server | Older `version` after another save: 409 `VERSION_CONFLICT`. Wrong `base`: 409 (`base`, `INVALID`). `releaseId` is the newest; after `release(city)` without a district change the same version and base answer with the new one | accept any version; name the release of the draft |
| A9 | AC-05, NFR-02 | `boundary-changes-complaints.spec.ts`: own geo-service (port 4021) with `COMPLAINT_SERVICE_URL` = `HttpFaultProxy` of complaint-service, and own gateway (4022) with `GEO_SERVICE_URL` at it, spawned as in `complaint-lost-answer.spec.ts`; same databases, so the same sessions. Poll `/health/ready`. Control: proxy passes, number present. `answer(path, 503)`: 200, objects present, no `openComplaints`. `holdRequest(path)`, `await gate.arrived()`, never released before the answer: same answer, **elapsed under 5 s**; then `gate.discard()`. `clear()`: number again. **No fixed sleep** | await complaints without the 2 s limit; 503 for the whole read |
| A10 | AC-08 | As `boundary-drafts` AC-01: no session 401; resident, executor, city portal admin 403 **also for an unknown city**; PA 200 also disabled; unknown 404; `withoutMap` 409 (`map`,`REQUIRED`); matching version without draft (`draft`,`REQUIRED`); out-of-date (`draft`,`INVALID`); no `version`, no `base`, `version=x` 400. `no-store`; the body of A6 has no complaint ID, `MARKER` or author. Matrix line, platform only | guard after the city is read; complaint ID in the answer |

`afterAll`: `closeBoundaryCities`, `close()` of the map city, end of spawned processes and proxy. **`log-scan.spec.ts`** compares the exact list of log files: add the two of A9 to it.

**New helpers**, new `API/fixtures/boundary-changes.ts`: `addObject(cityId, districtId, { type, box, title, sortKey, status, edited })` (columns as `ownCity`, plus `sort_key`), `readChanges(visitor, city, draft, status)` with `expectSchema('BoundaryChanges')`, `reshape(districtId, outline)`, `publishAsEdited(cityId, districtId)`. `block`, `at`, `shape`, `saveDraft`, `release`, `mapCity`, `liveRows`, `holding` are reused.

## 5. Storybook

New `AP/boundary-changes.stories.tsx`. `fakeBoundaries` of `boundary-story-kit.tsx` gets `getBoundaryChanges`, answering "nothing moved" for the server's current version and base.

| # | Criteria | Story and assertions | Deliberate break |
|---|---|---|---|
| S1 | AC-01 | Count, pair, numbers, items; **Show on the map** gives the map that rectangle, choice and unsaved work unchanged, no save; the mark goes when numbers are dropped; no publish button | mark kept after Count again |
| S2 | AC-03, 04 | Outside list with numbers; emptied district by name; "What prevents publishing" and no "Nothing prevents". Only new places: `newProblems` and "Nothing prevents" | "Nothing prevents" when `outside` above 0 |
| S3 | AC-04(b), 07 | Draft without `problems`: `changes.unchecked`, no new number, no "Nothing prevents". No draft, out-of-date draft: no section, no call. Held read: `loading` in a status region, no old numbers, saving controls usable. During a save not read | show 0 new places for unchecked |
| S4 | AC-05 | Without `openComplaints`: `uncounted`, **Try again**, no number, no "Nothing prevents"; Try again shows it; focus kept. With: per item and total sentence | `?? 0` |
| S5 | AC-06 | 100 items with equal titles: "first 100 of 120", all button names differ, server order in both languages | name from title only |
| S6 | AC-07 | 503 and 404 of the route: `failed`, Count again, page works, one call, not "unknown city". 409 (both kinds) that repeats: draft read twice, changes twice, then stop. Unsaved: numbers stay with `notIncluded`. Held save, held discard, held "Check again": old numbers gone at the press | refetch on every 409 (loop); keep numbers during save |
| S7 | NFR-01 | 360 px, 60-character names, moved, outside, emptied, with and without canvas, keyboard: headings and lists, no button without canvas, focus not lost, `scrollWidth`, axe; join dialog in `uk`; point 0.2 m away says "less than 1 m", dialog never under 1 m | no wrap; "0 m" |
| T1 | AC-09(a) | `boundary-save.stories.tsx`: spy on `setTimeout`, keep only the callback with delay 30,000 and fire it by hand (no real wait). Held save: controls locked; fire: `edit.noAnswer`, work kept; `server.save` had stored it; next Save finds it: saved, no dialog, no colleague text. Same for discard. Break: no deadline | 
| T2 | AC-09(b) | `boundary-work.stories.tsx`: leave, return, success: said once, draft read once more; leave again and return: not said | say on every mount |
| T3 | AC-09(b) | Same with refusals: `SELF_INTERSECTION` and 409, answered both before and after the return; the left page sends nothing (save count 1, no reading by it) | compare from the left page |
| T4 | AC-09(b) | `boundary-owner.stories.tsx`: outcome arrives, B signs in: no notice, no alert, no request | outcome without owner |
| T5 | AC-10(a) | Question open (join; far move), the draft query then gets an out-of-date answer while the dialog stays; confirm: positions and steps equal, `mapChanged` said | guard on `isLocked` only |
| T6 | AC-10(b) | A 503 refusal, then each question opened and cancelled, then discard: the old alert is gone and does not return | clear on action only |

## 6. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | A2, A3, A4; U1, U2 | G-7 | A10; C1 |
| G-2 | U9; A8; S3, S6 | G-8 | U6, U7; T1 |
| G-3 | U4; S2 to S4 | G-9 | U7; T2 to T4 |
| G-4 | U9; Kyiv unmeasured | G-10 | A7; S1, S5 |
| G-5 | U5, U9 | G-11 | U8; T5, T6; O1 to O3 |
| G-6 | A6, A9; U4 | G-12 | S6 (404) |

## 7. Traps

1. **Story cache.** `inPanel` makes a `QueryClient` with `retry: false`, so a story cannot show that the section does not repeat: U5 does, with the defaults of `session.ts`.
2. **Every present boundary story now makes a further request.** Give every fake a default answer; `boundary-owner` and `boundary-work` stories spy on the real `api` and need the new method. The `ended` stories count `window.fetch` calls (`asked` once): spy on the changes there.
3. **Existing `BackDuringASave`** will now see "The draft was saved." and a further reading: add them, keep the rest.
4. **404.** The page reads a draft 404 as "unknown city"; a 404 of the changes route must not.
5. **Same key after a 409.** If the draft reading gives the same version and base, the changes need one explicit new reading, and never a second.
6. **`stage.spec.ts`** finds `^UPDATE osm_import\.object o SET district_id`: the shared text must keep that shape.
7. **`help.spec.mjs`** counts exact key numbers and composes the article from older specs (H1, H2).
8. **`log-scan`** lists log files exactly; **`contract-list.spec.ts`** lists `NOT_READS` exactly.
9. A `boundaryCity` needs units before a complaint can be sent: poll, do not sleep.
10. A discard goes through `saveBoundaryDraft` in `AP/api.ts`: a story that mocks only one of them proves nothing about the other.

## 8. Regression, data and gate

**Must pass unchanged:** `API/map-update`, `map-publish`, `kept-districts` (apart from O4), `kept-renewal`, `boundary-drafts`, `new-city-*`; `GEO/map-import` specs; `migrations.spec.ts` (no migration; the reader list of `data_release_id` is unchanged, so the new SQL must not name the column); present complaint contracts. Expected values may change only where H1 to H3, `newTotal`, `NOT_READS`, the log list and traps 2 and 3 say.

Local disposable stack, no new setting or credential, ports 4021 and 4022 free. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run.

**During the build, affected only:**

```bash
pnpm --filter geo-service test:unit && pnpm --filter admin-panel test:unit
pnpm --filter api-gateway test:unit && pnpm --filter perf-tests test:unit
pnpm --filter @msrp/ui test:unit && pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm test:contract
pnpm --filter @msrp/ui test:storybook boundary
pnpm --filter api-tests test:api boundary-          # with its setup and `api` dependencies
```

**Gate, once before acceptance** (public contract, shared assignment text of the import, shared texts): `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole). A run with skipped tests is not a pass. Named as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 9. What stays unproven

- Time, memory and query plan for Kyiv; the 2 s target.
- AC-NFR-02 end to end for a slow **count**: the 3 s and 3.5 s limits, the refusal of a second count and the 5 s through the gateway are shown as settings and error mapping only. A9 proves the complaint part.
- "All figures of one moment" under a real concurrent change: transaction statements only.
- Agreement with the publication of 12c-3c; real OpenStreetMap shapes; the real map picture; a real lost connection in a browser.

## SPEC-ISSUE

None blocks the build. The criteria are not edited.

1. **AC-04(c), "Observed by: unit".** The 100 places are chosen in SQL (`ORDER BY area DESC ... LIMIT`), so a unit test sees only the statement text. A5(c) proves the behaviour.
2. **AC-NFR-02.** "The answer comes within 5 s through the gateway" for a count over its limit cannot be proven by the listed unit tests (section 9).
3. **AC-09(a) is silent about the answer that comes after the 30 s.** The plan reads it as: nothing more is sent, and the next save or reading decides (U6). If the late answer should be shown, the owner says so.
4. **AC-09(a), "the next save or reading finds the draft stored"** is said for both; after a discard it means that the draft is found discarded. Tests read it so.

## 10. Counts

- Primary layer per criterion (12): api 7 (AC-01 to 06, 08), storybook 3 (AC-07, 10, NFR-01), unit 2 (AC-09, NFR-02); contract, integration, e2e, acceptance-only 0.
- Test entries: unit 9 (U1 to U9), 3 text checks (H1 to H3), owed 4 (O1 to O4); contract 1 (C1); API 10 (A1 to A10); Storybook 13 (S1 to S7, T1 to T6).
- Acceptance check: `ui` 0, `automated` 12.
- **E2E budget: 0.**
