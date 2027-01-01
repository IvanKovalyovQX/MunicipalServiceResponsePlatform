# Risk: stage3-map-publish, slice 12b-1b (2027-01-01)

Basis: `reviews/reconcile.stage3-map-update.md` (D-1 to D-11, T-1 to T-8), the publication parts of both BA reports, the spec, risk and backlog of 12b-1a, targeted code reading. The spec of 12b-1b was not read. Nothing was run.

`GEO` is `services/geo-service/src`.

**Lane: critical.** The slice changes the live data of a whole city with no undo (D-6), needs a migration (new states, log), writes to storage, and gives new rights (storage keys, Docker, a new call between services). Keep both gates separate.

**Not found:** a lock that stops a resident's read or a complaint. Publication changes rows only, and readers see the old state until the commit (`GEO/map-import/publish.ts`, `GEO/infrastructure/postgres-map-catalog.ts:26-29`). The effect on their speed was never measured.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `data-integrity` | `mergeCity` rewrites districts and objects that complaints point to; one long transaction with an upload inside (T-7); saved download for the next version (D-8) |
| `auth` | Confirmation by a platform admin; a new internal read of `complaint-service` with a new token of `geo-service` |
| `external-input` | Source data reaches live tables, tile files and a container |
| `perf` | Merge and tiles on the database that serves residents (19 to 57 s, derived, not measured); counting complaints over many objects |
| `ui` | Confirmation, warning with a tick, figures of complaints, publishing and published states, failure texts |
| `public-contract` | Confirm route; new values of `state` in an answer; `internal.yaml`; setup of the import process (new variables and programs) |

Not marked: `pii` (counts only, actor ID in the log as today), `money`.

## 2. Specialist passes

Owner's rule: unit, contract, API and Storybook tests only. Each pass is a reading of code and of those tests.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input; storage keys and Docker for a process with internet | Confirm and tick enforced by the server; the internal read (token, counts only, bounded input); variables of parent, job and container; rights of the storage keys; container arguments and mounted folder; no source text, keys or paths in logs, states and answers; log entry in the transaction |
| performance | yes | perf, data-integrity at scale | Every time limit against the publication; memory of tiles and upload; row locks held and who waits; complaint counts with the 5 s of the gateway and the 5 s polling; connections (`scripts/connections.spec.mjs`); search after a large merge |
| accessibility | yes | ui | Confirmation dialog and the extra tick by keyboard, with its name and error; why "Publish" is closed, in text; publishing and result read out; focus when buttons disappear (backlog A-1 to A-3 of 12b-1a touch this page); 360 px; `uk` and `en` |

## 3. NFR criteria needed

1. **All or nothing.** After any end of a confirmed update other than `PUBLISHED` (error in merge, tiles or upload, time limit, stopped process, stale report), `city`, `district`, `geo_object`, `geo_object_source`, `map_release`, the log and the saved download are as before.
2. **Bounded and clean.** A publication ends within N minutes of the confirmation with one true state; no container or work folder of it remains after the next start of the import process. Container memory limit stated.
3. **Others go on.** While a publication runs, reading the state, and start and cancel in other cities, answer as usual (no 503); only a change of that city gets 503, within 4 s.

## 4. Gaps the specification and the test plan must close

| ID | Severity | Gap | Where |
|---|---|---|---|
| G-1 | blocker | **Publish what was reported, and prove it.** The only publish path, `importCity`, stages again and must not be used. Required: confirm names the update ID and moves `READY` to publishing in one guarded write; the job does not download, extract or stage; it takes `pg_try_advisory_lock('osm-import')`, then in the transaction locks the city row, and only then (after all waiting) checks the mark on **both** staged tables, the newest `map_release` and its **own** `MAP_DATA_VERSION`. `isStaged` today reads districts only and gets its version from the HTTP process. Matching runs again in `mergeCity`, so compare created, hidden and updated (changed plus returned) with the stored report and roll back on a difference. This also catches a new build with other matching or title rules and the same data version | `GEO/map-import/import-city.ts:112-133`, `publish.ts:91-165`, `count.ts`, `infrastructure/postgres-map-update-store.ts` |
| G-2 | blocker | **The job lifecycle is made for preparation and would kill a publication.** 60 minutes count from `startedAt`, so a report confirmed a day later reads `TIMED_OUT` and is killed at the first poll; `take` takes only `QUEUED` and always runs `runJob`; `renew` and `fail` accept only `PREPARING`; the state `CHECK` and the one-running index know no publishing state; `kept` would let the download be deleted. Decide: states, `confirmed_at` and a limit of its own, confirmed-but-not-taken, no cancel after confirm, whether publishing counts as the one running update (start elsewhere), what a silent process shows. Nothing is taken again after a crash | `domain/map-update.ts:50-72`, `map-import/update-queue.ts:25-72`, `supervisor.ts:279-289`, `job.ts:14-19`, `drizzle/0004_map_update.sql` |
| G-3 | blocker | **D-8 cannot be done as the code stands, and has a crash window.** (a) The saved download is `.cache/osm/<file name of the city>`; the database and the job do not know that name, and `GEO` must not read the files of `osm-import`. (b) Commit and folder swap are not one step: swap first leaves unconfirmed data after a rollback, commit first and crash leaves old data, which a later version publishes with no report and no log. (c) "Missing data: the map stays" is not today's behaviour: a missing layer is downloaded and published. (d) A new machine or a restore has a newer release than the saved data. Needed: the release records which data it was made from, the saved data carries the same mark, and an automatic update publishes only on a match, else warns. Say who repairs a half swap, that the swap removes old `buildings-*` files, and what happens if the download is already gone at confirmation. The command without `--publish --refresh` must keep working | `map-import/import-city.ts:13-14,73-98`, `overpass.ts:44-56`, `tools/osm-import/src/cli.ts:41-56`, `job-process.ts:173-181` |
| G-4 | major | **Row locks of the job table.** Every start and cancel locks **all** `map_update` rows `FOR UPDATE` with a 2 s limit, and the parent renews the lease on the job's row. If the publication transaction writes or locks that row early, every city gets 503 and the renewal fails, so the lease ends and the job is killed. The publishing state is committed before the long transaction; the transaction touches the row only in its last statement | `postgres-map-update-store.ts` (`inCity`), `update-queue.ts:49-57`, `supervisor.ts:266-270` |
| G-5 | major | **Rights of the import process.** One storage key pair serves the map, upload and private media buckets. The process that reads untrusted data would get it, plus the Docker socket (root on the host); `uploadTiles` also creates the bucket and makes it public on every run, so a wrong `TILES_BUCKET` publishes evidence files. Decide: a key limited to writing the tiles bucket (or record the open risk and "Before launch"), whether the policy call stays, which of parent and job get which variable (`jobEnv` is a fixed list; `docker` may also need `HOME` or `DOCKER_HOST`). The HTTP process gets none of it. Update `README`, starters and their check | `.env.example:7-11`, `map-import/tiles.ts:144-188`, `job-process.ts:131-135` |
| G-6 | major | **Containers and leftovers.** `docker run` has no name, label, memory or time limit; `SIGKILL` of the job leaves the CLI and the container running. Add them, remove at job end and at start, and scope the label to the installation, or the API stack removes a container of `dev`. Job and command share `.cache/osm/tiles-<cityId>`, which `buildTiles` deletes first; give the job a folder of its own. Uploaded files of a rolled-back release stay (D-9): say so | `tiles.ts:36-40,94-95`, T-6 |
| G-7 | major | **Figures of complaints and units.** "How many units become inactive" needs `catalog-service` too; with `geo-service`, `api-gateway` and `complaint-service` the slice is already over 2 services: drop the unit count and keep the sentences. Decide which read asks (object IDs can be thousands; not on every 5 s poll; 5 s gateway limit), what "open" means, and whether the **server** refuses a confirmation when the figures cannot be had or only the button is closed. A complaint can arrive between the figures and the publication: say the figures are of the moment of reading | D-reconcile "Split", `services/complaint-service/src/api/internal.controller.ts`, BA business section 5 |
| G-8 | major | **The end state must be true.** Merge, tiles, upload, `map_release`, log and `PUBLISHED` are one transaction, the last guarded by holder, state and live lease; no row updated means rollback. Then a lost commit answer or a late `fail` cannot say "the map has not changed" after a change. Say whether a failed publication returns to `READY` (retry without an hour of work) or ends `FAILED`, which codes are new (stale, storage, tiles), and where the count of objects missing from tiles goes: today it is a `console.warn` in a process whose output is discarded | `tiles.ts:133-139`, `job-process.ts:158`, `supervisor.ts:295-301` |
| G-9 | major | **Warning and refusal as exact rules.** One domain function over the stored report, used by page and server; confirm carries the tick and is refused without it; state "more than 10%" (hidden/now, per type, city and each district, zero "now"), which objects count (moved ones are not hidden), and that `upToDate` cannot be confirmed. A small district with 5 areas warns at one: accept or not | D-5, `domain/map-report.ts`, prepare spec 4.6 |
| G-10 | major | **Going back and the old panel.** There is no previous map: old tiles do not match the merged objects, and a restore loses newer complaints; the dialog says so. New `state` values in an existing answer are not a pure addition for an older panel or an `oasdiff` gate. An older import process ignores the new states and its clean-up deletes their downloads. State the order of update and going back and that a publishing update must be over first. Check the migration on filled rows by its text | D-6, T-8, `docs/app-core/ROLLBACK.md:21`, prepare spec 5.7 |
| G-11 | minor | **Fails only after confirm.** `district_city_name` is unique over hidden districts too, so a rename onto such a name passes the report and breaks the merge. Refuse at preparation, or accept; it is also a cheap real rollback case for an API test | `drizzle/0000_geo_foundation.sql`, `publish.ts:58-80` |
| G-12 | minor | **Waiting at publication.** A terminal import can hold the staging lock; cancel is not allowed then. Say how long it waits and what the page shows. A change of the city waits for the whole publication (503, text exists). `env:start` can wait silently | `job.ts:38-55`, `postgres-city-store.ts:27-31` |
| G-13 | minor | **Log form.** `geo_audit_log` fits with entity `CITY` and a new action; name the fields of old and new values (D-7), the actor is the confirmer (a new column of the job), no object lists | `drizzle/0002_city_admin.sql` |
| G-14 | minor | **After a large merge** the planner statistics of `geo_object` are old until autovacuum; decide on `ANALYZE` after the commit | `publish.ts` |

Also carry to help and release note: remove "cannot be published from the panel yet" everywhere; old map files stay; open pages show the old map for up to 5 minutes; new districts have units without people, and a complaint in the first minute can be unrouted.

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Order of statements, locks and rollback with a fake client, storage and container runner (fail at each step); stale rule; count comparison; limits by `Clock`; warning function; container arguments and variables; choice of the saved data after a crash at each step |
| contract | Confirm route, new states and figures; `geo` to `complaint` |
| API (stand-in, own city, serial) | Report, confirm, new map for residents; IDs kept; hidden object keeps its complaint and takes no new one; new and lost district in `catalog-service`; log entry; stale after a terminal import; second confirm; tick; access and bypass; complaint service answers; `liveRows` unchanged after a refusal or a G-11 failure; terminal import with no refresh keeps the published data |
| Storybook | Dialog, tick, closed button, each state, errors, both languages |

The API stack then needs Docker and storage in the import process and writes into the tiles bucket of development, as the seed does: never delete there by listing.

**Not provable:** a Kyiv publication (time, memory, lock length, load); a real crash during upload or commit; leftover containers; search speed after it; the limited storage key; update, going back, backup and restore with a waiting or publishing update. These go on the release page and into the trials of 12j-1, after the human's word.

## 6. Exploratory charters for the final human review

1. Explore a Kyiv update from report to publication, with the public map and search open, to discover slow answers, a half-old page or counts that differ from what the places show.
2. Explore stopping the import process (and Docker) in the middle of publishing to discover a false "map has not changed", a stuck state or a running container.
3. Explore `pnpm env:start` and `pnpm map:import kyiv --publish` after a publication from the panel to discover that the older map returns.
4. Explore the warning and confirmation, reading only what the page says, with an edition that empties part of one district, to discover whether an admin understands what will be lost and that it cannot be undone.
5. Explore complaints on a hidden object and in a lost district, before and after publishing, in the staff and resident portals, to discover work that can no longer be finished or found.
