# Test plan: stage3-boundary-publish (slice 12c-3c)

Base: `main` with 12c-3b. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (critical). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run**, no browser tester, no CI. E2E budget 0. Nothing was run for this plan. Names of new functions, fields and files may differ.

Short paths: `GEO` = `services/geo-service/src`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. C, D, PA, PB, K, H1 to H3, "held publication" and "nothing changed" are as in the criteria. "Job" is the publication job of borders.

**Titles.** New titles start with `stage3-boundary-publish AC-NN` and the requirement IDs, and say in brackets which part they prove: `(statements only)`, `(the help only)`, `(with a made-up job)`.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different thing.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Published exactly as previewed; release; draft gone | api (A1); unit (U1); contract (C1) | Only PostGIS, tiles and one real transaction show the result; the order of statements is code | new `API/boundary-publish.spec.ts`; new `GEO/map-import/boundary-publication.spec.ts` | automated |
| AC-02 | Old complaints stay, new ones follow | api (A2) | Crosses complaint, catalog and geo services | `API/boundary-publish.spec.ts` | automated |
| AC-03 | Who may confirm, and every refusal | api (A5); unit (U2); contract (C1) | Sessions, CSRF and gateway need the stack; order of checks and a silent process need a fake | new `API/boundary-publish-jobs.spec.ts`; new `GEO/application/boundary-publications.spec.ts`; `API/permissions/matrix.ts`; `API/gateway-bypass.spec.ts` | automated |
| AC-04 | The job refuses: prevented, tick, changed | api (A3); unit (U1, U3) | Refusals run on real rows after the locks | `boundary-publish.spec.ts` | automated |
| AC-05 | All or nothing | api (A4); unit (U1, U4) | One real rollback; failure at each step needs a fake | same; `GEO/map-import/supervisor.spec.ts` | automated |
| AC-06 | One map job; dead job does not block | api (A6, A7); unit (U4 to U6); storybook (S6) | Exclusion spans two tables and two processes; expiry needs `Clock`; pages are UI | `boundary-publish-jobs.spec.ts`; `GEO/application/map-update.spec.ts`; new `AP/map-borders.stories.tsx` | automated |
| AC-07 | One log entry, append-only | api (A1, A4); unit (U7, U8) | Written rows and trigger are the database; backup demand is code | `boundary-publish.spec.ts`; `GEO/infrastructure/migrations.spec.ts`; `tools/backup/src/**/*.spec.ts` | automated |
| AC-08 | Later updates and renewal keep the borders | api (A8); unit (U9) | The command and the renewal are processes of the stack | `API/kept-renewal.spec.ts` | automated |
| AC-09 | Dialog, tick, states, time limits | storybook (S1 to S5, S7); unit (U10) | What an admin sees; time is controlled in unit | new `AP/boundary-publish.stories.tsx`; `AP/boundary-tasks.spec.ts` | automated |
| AC-10 | Another person | unit (U11); storybook (S8) | A late answer is a sequence in `session.ts` | `AP/session.spec.ts`; `AP/boundary-owner.stories.tsx` | automated |
| AC-11 | Command without the map service | unit (U12) | A fake service gives the only safe failure | `GEO/map-import/command.spec.ts` | automated |
| AC-NFR-01 | 360 px, keyboard, announcements, texts, help | storybook (S9); unit (H1 to H3) | axe and width in the runner; texts are files | `boundary-publish.stories.tsx`; `scripts/help.spec.mjs` | automated |

**Placement rules applied:** order of statements, states, expiry, refusals, owner and time limits in unit; answer shape in contract; moved rows, locks, exclusion, roles and complaints in API; what an admin sees in Storybook. API cases are kept few because a publication that ends takes seconds.

## 2. Unit tests

| # | File and cases | Arrangement that must be shown | Deliberate break (must turn red) |
|---|---|---|---|
| U1 | new `GEO/map-import/boundary-publication.spec.ts`, fake `pg` that records statements, as `publication.spec.ts`. Order: ready, staging lock, `BEGIN`, city `FOR UPDATE`, facts, **one** statement with `DRAFT_CHANGES` into a temporary table, check, old outlines, objects by ID, districts, city union, `ANALYZE`, draw, upload, release, log, draft delete, guarded `PUBLISHED`, `COMMIT`. A throw at each step, upload and final row count 0 give `ROLLBACK` and no `COMMIT`. `ready()` fails: nothing locked. No `map-update` lock in the job; no staged table, `mergeCity` or saved mark | The recorded statement contains the exported `DRAFT_CHANGES`, and no later statement does. The index of that statement is below that of the first write to `district`, `boundary_draft*` and `geo_object` | compute after the outlines are written; recompute for the log; delete the draft first; commit with 0 final rows |
| U2 | new `GEO/application/boundary-publications.spec.ts` (fake store, `Clock`) and the store's spec (statements only). Each row of spec 4.2 with its code and field; order shown by cases with two faults at once. Process silent at 30 s, accepted just before. Disabled and not open city accepted. Actor from the session. Statements of the confirmation: city `FOR UPDATE`, then the `map-update` lock, then both job tables; no `ST_`, no count, no tile work | A case per refusal with a control that is accepted; nothing is inserted after a refusal | lock before city row; actor from the body; drop one check |
| U3 | U1's file. `MAP_CHANGED` for another version, base, newest release (also one that appears during the staging wait); `PREVENTED` for outside and emptied through `changesRefusalOf`/`obstaclesOf`; `NOT_CONFIRMED` for a different `newTotal`; a check that cannot finish ends `INTERNAL`. Release row: `update_id`, date, `data_version` copied, `data_release_id` = previous value, or previous ID when null | Two inputs for the release: previous with and without `data_release_id`. In both, the written value differs from the new release ID | write previous ID always; write null; write `MAP_DATA_VERSION`; read the release before the wait |
| U4 | `GEO/map-import/supervisor.spec.ts`. `PostgresUpdateQueue` takes, renews, fails, lists and names sessions for both kinds, one job at a time, `map-update-<id>`; waiting mark of `takeStaging` goes to the table of the job. Timeout at 60 min from confirmation, lost lease, stop, kill: containers removed. **Failed outcome while the row is `PUBLISHED` (lost commit answer): no "not published" line** | Made-up job of each kind; the lost commit case has a control that does log | claim only `map_update`; write the waiting mark to `map_update`; log before looking at the state |
| U5 | domain spec of the new states (`GEO/domain/boundary-publication.spec.ts`): not taken for 5 min, lease lost, 60 min, on the boundary of each. `application/map-update.spec.ts`: start **and** confirm of an update refused while a border job lives, allowed when it is dead. `application/city-admin.spec.ts`: source change the same. Queue of `QUEUED`/`CONFIRMED` updates with a border job running | Each refusal beside the dead-job control | ignore the new table; treat a dead row as running; guard start only |
| U6 | `GEO/infrastructure/postgres-map-update-store.spec.ts`, `postgres-city-store.spec.ts` (statements only): both read the new table under `lockMapUpdates`; the update store takes no city row | Order of recorded statements | read before the lock; add a city `FOR UPDATE` to the store |
| U7 | `migrations.spec.ts`: journal entry; `0009` only adds `osm_import.boundary_publication` with the unique index on running, and `boundary_log` with the append-only trigger. The list of readers of `data_release_id` gets the job file, nothing else | Exact statements | index per city; trigger without `DELETE` |
| U8 | `tools/backup/src/domain/databases.spec.ts`, `prove.spec.ts`: a set with `0009` demands the trigger of `boundary_log`, an older one does not. U1: log values come from the temporary table and the old outlines; no title, complaint or email | Both sets; trigger missing and switched off | demand from every set; not at all |
| U9 | new `tools/osm-import/src/cli.spec.ts`: mock the imported `geo-service` modules, set `--panel-cities`, import `cli.ts`, call the `find` it hands to `renewPanelCities`. Add a `test:unit` script to the package | `readKeptBorders` returns one border that the found city must carry | drop `keptBorders` in `cli.ts` |
| U10 | `AP/boundary-tasks.spec.ts`: the confirmation runs as a task. At 29,999 ms locked, at 30,000 released with "no answer", one POST, late 202 or 409 sends nothing further; left page: outcome only for the same owner; **discard refused or failed after its page was left is kept and taken once**. `AP/boundary-changes.spec.ts`: the reading is given up at 30,000 ms, not before. New spec of the pure "may publish" rule: one case per condition of spec 4.3 | Each condition false alone, with all true as control | retry the POST; say "not published"; button with uncounted complaints or unsaved work; drop the discard outcome |
| U11 | `AP/session.spec.ts`: PA's `getMe` is held, another tab posts `signed-in`, the held answer arrives: the doubt stays and a save is not sent; a read that started after the message lifts it. Through `extendSession`, `checkSessionEnd` and the query | The held request is the one started before the message | `claim` on every answer |
| U12 | `command.spec.ts`: outdated city, `--publish --if-missing`, all layers saved but the kept one, fake download that rejects: published from saved data, exit without error, warning names the district. Controls: another layer missing too: not updated; without `--if-missing`: fails as now; service answers: kept layer is used. The border carries the name (`keptBordersOf`, statement only) | The fake records that it was asked for the kept layer only | fail on the missing layer; publish with another layer missing; warn without the name |

Also: `GEO/api` controller spec of the two routes (400 for missing, unknown, malformed field; `no-store`), `GEO/api/access.spec.ts`, `services/api-gateway/src/app.spec.ts` (staff session, CSRF, forwarded), `tests/perf/speed/contract-list.spec.ts` (the new GET, in the list where the implementation puts it).

### Text and help checks

| # | File | Change | Deliberate break |
|---|---|---|---|
| H1 | `scripts/help.spec.mjs` | `admin.boundary.publish.*`, `changes.newHeading`, `admin.mapUpdate.bordersPublishing` equal spec 8.2, both languages; the exact `changes` set of 12c-3b gets the one new key | change one `uk` text |
| H2 | same | Articles `district-boundaries`, `map-update`, `statistics`, `complaints-view` with the text of 8.3, both languages | omit one sentence |
| H3 | `packages/ui/src/help/articles.spec.ts`, `packages/i18n` specs | Bold names add `publish.action`; `uk` and `en` keys match | bold differs from the button |

## 3. Contract tests

**C1.** `apps/admin-panel/test/contract/consumer.spec.ts` and `services/geo-service/test/contract/provider.spec.ts`: POST 202; 409 `VERSION_CONFLICT`; 409 `CONFLICT` (`mapJob`); 503; GET with no publication, `PUBLISHING` (waiting, `otherJob`), `PUBLISHED`, `FAILED`; `CityMapUpdate` with and without `bordersPublishing`. No outline in any answer. **C2.** `services/api-gateway/test/contract/{consumer,provider}.spec.ts`: both routes pass with status and headers. Internal contracts unchanged, rerun. Break: rename `processAnswers`; send `publication: null`.

## 4. API tests

**Run order.** Two new projects, one file each (two files of one project can run at once), `fullyParallel: false`, `mode: 'serial'`: `boundary-publish` depends on `kept-renewal`; `boundary-publish-jobs` depends on `boundary-publish`; `log-scan` then depends on `boundary-publish-jobs`. Both files join the `testIgnore` of `api`. Nothing else then runs a map job. A8 goes into `kept-renewal.spec.ts`, which already has its place. Matrix and bypass lines run in `api` and never start a publication: POST `{}` is 400.

**Holding.** "Held" is `LOCK TABLE map_release IN EXCLUSIVE MODE` (the job waits at the release, everything before is done). "Waiting" is `pg_advisory_lock(hashtext('osm-import'))` held by the test: the job is `PUBLISHING` and has not begun its transaction, so the draft and the city are free. Use `holding` of `fixtures/waiting-city.ts`; release in `afterEach`. Poll states; no fixed sleep. After each case wait until no publication of the file runs.

| # | Criteria | Case and control | Deliberate break |
|---|---|---|---|
| A1 | AC-01, 07; G-1, G-5, G-15 | `boundaryCity(WEST, EAST)` with H1, H3, H2, a street section, an area, a hidden East object, a West house. PA saves D, PB reads changes, confirms 0. Moved IDs **and counts equal the preview**; object rows equal apart from `district_id`; hidden one equal; outlines, edit mark, version +1, names; city = union of districts; draft GET: none, `newTotal` 0; old version: 409; public object, city list (new tile URL; old and new `HEAD` 200); release fields, `data_release_id` = the first release. One log entry with pairs, types, old and new outlines; `UPDATE` and `DELETE` of that row fail; `geo-import.log` and `geo-service.log` hold neither the marker title nor a drafted coordinate. Then a second draft and publication: `data_release_id` **still the first release**, two entries | compute changes late (0 moved); `data_release_id` from the previous ID; write the edit mark on objects; no trigger |
| A2 | AC-02 | Own `boundaryCity` with units; remove West's route for one category. Before: open assigned and resolved complaint on H1; read complaint rows and East's statistics (after `untilFact`). Publish. Rows and statistics equal; reopened one in East's unit; new one West and West's unit; unrouted category: West, unrouted | complaint data rewritten; district and unit from two reads of different states |
| A3 | AC-04; G-2, G-4 | One city, each case ends `FAILED` with nothing changed and the draft kept: H2 outside (`PREVENTED`); all East buildings to West (`PREVENTED`); new gap with `newProblems` 0 and 2 (`NOT_CONFIRMED`), with 1 `PUBLISHED`. Waiting: GET shows `waitingForImport`; PB's save is **accepted** (the city is not held); let go: `MAP_CHANGED`, newer draft kept. Waiting again: `release(city)`, let go: `MAP_CHANGED` | skip any of the three checks in the job; take the city row before the staging lock (the save gets 503); mark the wrong table |
| A4 | AC-05, 07; G-6, G-7 | C and D. Two confirms at once while waiting: 202 and 409, one publication. Then held: residents' cities, districts, H1, search as before; PB's state `PUBLISHING`, `confirmedByMe` false; save and rename 503 under 4 s. `pg_terminate_backend` of `map-update-<id>`: `FAILED INTERNAL`, `liveRows`, draft rows, log and residents equal. Confirm again: `PUBLISHED`, exactly one entry | commit in steps; job name not `map-update-`; entry for the failed one |
| A5 | AC-03 | No publication starts. Guest, resident, each staff role, PA direct on geo, no CSRF: 401, 401, 403, 401, 403; unknown city 404; each bad body 400; no map, no draft, old version, other base, old release: codes of 4.2; **a map update held in a second city** (stand-in `isHeld`): 409 `mapJob`, then cancel. After each: nothing changed and no publication row. GET: same roles, no outline, `otherJob` names that city | confirm not looking at `map_update` (202); check role after reading the city |
| A6 | AC-06; G-3 | C = `mapCity()` with a report that waits and a saved draft; K = second city with a source. Waiting: start of update of K and of C 409; **change of C's source 409**; publish of C's report 409; `bordersPublishing` on C's page, C named on K's; confirm in K 409 `mapJob`. Held: starts still 409. Let go: report `OUT_OF_DATE`, its publish 409, a new start 202, cancel | either direction left out: A5 (confirm against update) or A6 (update against publication) turns red |
| A7 | AC-06; G-3 | At once: confirm D in C and start of update of K: exactly one accepted; end or cancel it. Dead jobs, rows aged by SQL (only own city): `CONFIRMED` 6 min old (the queue will not take it) and `PUBLISHING` with a past lease read `FAILED INTERRUPTED`; a start of an update passes (cancel it); then a confirmation in **another** city passes although the dead row is stored | dead row still blocks; the unique index answers 500 |
| A8 | AC-08; G-5, G-12 | Third case of `kept-renewal.spec.ts` (panel city, stand-in, saved data): save a draft, publish, age the city, save and publish again: `data_release_id` names the data release both times, the saved mark is unchanged, the city is still listed as outdated. `renew()`: succeeds, no request to the stand-in, search 200, districts equal the published ones, the probe house stays. Then report and publish an update from the same source: outlines and names equal | copy or write `data_version` wrongly; lose `data_release_id`; drop the edit mark |

**Data.** Every case uses its own cities (`boundaryCity`, `mapCity`, `newMapCity`) with run markers. `mapCity.command` refuses any Overpass address but the stand-in; panel cities use it through the stack settings. No public server is reachable. Cleanup is `closeBoundaryCities`, `close()` and `closeAll`, which remove named folders only: **no test lists a bucket or deletes by pattern in `.cache/osm`**. Log and publication rows stay. Tile drawing for a city without one kind of object is not known to work: if it fails, the fixture adds one of each.

**New helpers**, new `API/fixtures/boundary-publish.ts`: `confirm(visitor, city, over, status)`, `readPublication`, `publicationEnded`, `logEntries(cityId)`, `waitingImport()`, `heldRelease()`. Reused: `addObject`, `area`, `readChanges`, `saveDraft`, `liveRows`, `release`, `categoryIn`, `submitted`, `closeAs`, `member`.

## 5. Storybook

New `AP/boundary-publish.stories.tsx`. `fakeBoundaries` gets `getBoundaryPublication` (none, process answers) and `publishBoundaryDraft`.

| # | Criteria | Story and assertions | Deliberate break |
|---|---|---|---|
| S1 | AC-09 | Colleague's draft, 1 new gap, 3 complaints, waiting report, disabled city: every sentence of 4.3 with numbers; own draft, not open city; confirm without tick: error at the checkbox, no call; with it: one call, `newProblems: 1`, version, base, release as shown | send 0; drop a sentence |
| S2 | AC-09 | No button: uncounted (**Try again**), unsaved, prevented, other job (sentence with city), silent process, also while reading | show the button in one |
| S3 | AC-09 | Each state and each `FAILED` code has its 8.2 text; running: no point change, save, discard, publish, unsaved work kept; polled, and not polled at an end state | poll for ever; editing allowed |
| S4 | AC-09, G-7, G-14 | `CONFIRMED` to `PUBLISHED`: draft, changes, state read again, "published" and "There is no draft.", never "discarded"; a colleague's later publication ID is not taken for one's own | keep cached draft |
| S5 | AC-09 | 409 and 503: their texts, page reads again. No answer (captured 30,000 ms timer): `noAnswer`, never "not published", no second call. Changes not read in 30 s: "could not be counted". Discard fails after its page was left: said once by the page open next | retry; say on every mount |
| S6 | AC-06 | `AP/map-borders.stories.tsx` with `mapOf`: own city publishing borders: sentence, no start, no publish with a waiting report; other city: named | show Start |
| S7 | AC-09 | New panel on an old server (publication read 404): page works, no button, not "unknown city" | treat as unknown city |
| S8 | AC-10 | Dialog open with tick, then sign-out, then another sign-in: dialog gone, tick and numbers gone on return, no call in B's session, B is told nothing | keep the state |
| S9 | NFR-01 | 360 px, `uk` and `en`, long names: dialog, states, prevented; keyboard only; focus into the dialog and back; focus not on body when button or numbers go; one status announcement per change, also "prevents" and "nothing prevents"; own heading for new overlaps and gaps; axe, no sideways scroll | no live region; announce twice; focus lost |

## 6. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | A1; U1 | G-9 | A1; U1, U8 |
| G-2 | A3, A5; U3; S1, S2 | G-10 | A2 |
| G-3 | A5 (confirm against update), A6 (update against publication), A7; U5; S6 | G-11 | A5; Kyiv unmeasured |
| G-4 | A3 (order of job locks, waiting mark); U2, U6 | G-12 | A8; U9, U12 |
| G-5 | A1 (twice), A8; U3 | G-13 | U5 (untaken job), S7; documents only |
| G-6 | A4; U1, U4 | G-14 | A1; S4 |
| G-7 | A4; U10; S4, S5 | G-15 | A1 (gap list, city union) |
| G-8 | U11; S8; A5 | | |

## 7. Traps

1. `help.spec.mjs` and `articles.spec.ts` compare exact sets and composed articles (H1 to H3).
2. The list of readers of `data_release_id` in `migrations.spec.ts` is exact (U7). `contract-list.spec.ts` lists GETs exactly.
3. Every present boundary story makes a further request: give every fake a default, and add the method where `boundary-owner` and `boundary-work` stories spy on `api` or count `window.fetch`.
4. While a job holds a city, anything that takes that city row answers 503, not 409: assert 409 only in the waiting state (SPEC-ISSUE 1 and 2).
5. `EXCLUSIVE` on `map_release` blocks every release on the stack: only in the two new projects.
6. A leftover `CONFIRMED` or `PUBLISHING` row blocks later map jobs: every case waits for its end.
7. The analytics projects move a clock before these run: compare statistics before and after, never to a fixed figure.
8. The queue takes a confirmed job within a second: a case that needs "before the job starts" must use the waiting hold.

## 8. Regression, data and gate

**Must pass unchanged:** `API/map-update`, `map-publish`, `new-city-*`, `kept-districts`, the first two cases of `kept-renewal`, `boundary-*`; `GEO/map-import` specs of publication, import and command. Expected values may change only where U4, U7, U8, H1 to H3, traps 2 and 3 say, and where `stage3-boundary-preview` asserted that there is no publish button.

Local disposable stack with Docker for tiles; no new setting or credential. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run. Never start an API run while another one uses the tree.

**During the build, affected only:**

```bash
pnpm --filter geo-service test:unit && pnpm --filter admin-panel test:unit
pnpm --filter api-gateway test:unit && pnpm --filter perf-tests test:unit
pnpm --filter osm-import test:unit && pnpm --filter backup test:unit
pnpm --filter @msrp/ui test:unit && pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm test:contract
pnpm --filter @msrp/ui test:storybook boundary map-
pnpm --filter api-tests test:api boundary-publish kept-renewal   # runs their dependencies too
```

**Gate, once before acceptance** (public contract, migration, shared job queue): `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole). A run with skipped tests is not a pass. Named as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 9. What stays unproven

- Duration, memory, statement plans and log size for Kyiv; the 60-minute and 10-minute limits on a running system.
- The real Overpass server with kept borders; real OpenStreetMap shapes; the real map picture and browser caches.
- A crash, restart or lost commit answer at each step on a running system, and a failed tile build, upload or missing Docker there (made-up fakes only).
- True simultaneity: A4 and A7 send two requests at once but cannot force the interleaving; the lock order is shown as statements.
- "Also with the import process stopped": A7 ages rows, the process is not stopped. A silent process is unit only.
- Backup and restore of `boundary_log`, migration on a filled old database, going back and mixed versions.
- A browser journey, and a real lost connection or second tab in a browser.

## SPEC-ISSUE

The criteria and spec are not edited. Issues 1 and 2 concern expected results and need the owner before the build settles them.

1. **Second confirmation of the same city during the job: 409 or 503?** Spec 4.4 says 409. Spec 5.2 makes the confirmation take the city row first, and the job holds that row until commit, so the request waits and answers 503 ("database busy" in 4.2). Either the confirmation looks for a running publication before it locks the city, or 4.4 accepts 503. The plan asserts 409 only before the job takes the row (A4) and for another city (A6).
2. **AC-06 and spec 4.5, "the source change is refused".** The same cause: while the job holds the city the change gets 503 (4.4), and 409 is possible only before that. The plan reads: 409 while waiting, 503 while held.
3. **AC-02, "East's statistics for the period before"** names no screen or figure. The plan compares the staff statistics answer for the district before and after.
4. **AC-11 and backlog 4 ("names the district").** The command's kept border holds no name today; the build must add it. No criterion changes.

## 10. Counts

- Primary layer per criterion (12): api 8 (AC-01 to 08), storybook 2 (AC-09, NFR-01), unit 2 (AC-10, AC-11); contract, integration, e2e, acceptance-only 0.
- Test entries: unit 12 (U1 to U12) and 3 text checks (H1 to H3); contract 2 (C1, C2); API 8 (A1 to A8); Storybook 9 (S1 to S9). Each entry holds several cases.
- Acceptance check: `ui` 0, `automated` 12.
- **E2E budget: 0.**
