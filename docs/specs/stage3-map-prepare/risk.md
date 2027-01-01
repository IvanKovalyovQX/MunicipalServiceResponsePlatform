# Risk: stage3-map-prepare, slice 12b-1a (2027-01-01)

Basis: `reviews/reconcile.stage3-map-update.md` (D-1 to D-11, T-1 to T-8), both BA reports, targeted code reading. `spec.md` was not read. Nothing was run.

**Tier: critical, by the migration rule** (as 12a-3). The reconciliation says "standard, unless the risk check says otherwise". It does: D-2 adds two columns of `city` and fills them for Kyiv, and the repository instructions put data migrations in the critical lane. No role or permission rule changes, the contract only adds, nothing live changes. Keep both gates separate. The main risks are the move of code that every first start uses, and unattended work on data from outside.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `data-integrity` | Migration after `0003_city_language`; job table and job mark in `osm_import`; one running job; lease; staging rows shared with the terminal import (`stage.ts:45-46`) |
| `external-input` | Up to 100 MB of Overpass JSON that anyone can edit; only its outer form is checked (`osm.ts:37-58`); `res.text()` has no limit (`overpass.ts:21`) |
| `perf` | Whole city in memory, heavy SQL on the database that serves residents, up to 60 minutes (D-3) |
| `ui` | New page in the panel with several states and a report (D-11) |
| `public-contract` | New admin operations in `api.yaml`; `pnpm map:import`, `db:seed` and the new second process are what operators depend on (T-1, T-2) |

Not marked: `auth` (new routes under the existing platform-admin rule; the matrix and bypass tests are enough to extend), `pii` (unless the report shows who started the update, see G-11), `money`.

## 2. Specialist passes

Owner's rule: unit, contract, API and Storybook tests only. Each pass is a reading of code and of those tests.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | external-input; a new process with internet and database write access | Address only from the environment, no redirect; size limits counted on the stream after decompression; types, IDs and lengths of source values before they reach SQL, paths, queries and logs; fixed error codes; no source text in logs; which secrets and rights each process uses; the new routes in matrix and bypass |
| performance | yes | perf | Heap, time and disk limits that really stop the work, including SQL in progress; nothing heavy in the HTTP process or in a status request; polling stops when the job ends; one pool counted in `connections.spec.mjs`; locks that residents or city changes could wait on |
| accessibility | yes | ui | State changes announced without moving focus; cancel reachable and confirmed by keyboard; report tables with headers at 360 px; state not shown by colour alone; headings; `uk` and `en`; Storybook a11y with no opt-out |

## 3. NFR criteria needed

1. **Nothing live changes.** After a job ends in any way (report, cancel, failure, expiry, stopped process), `city`, `district`, `geo_object`, `geo_object_source`, `map_release` and the tile storage are as before.
2. **Bounded job.** A layer over X MB, a download over Y MB, a job over 60 minutes or a redirect ends the job as failed with a fixed code, removes its files and leaves a new start possible. The spec states X, Y, the heap limit and the largest number of districts.
3. **Separate process.** Start, status and cancel answer within the gateway limit of 5 s and do no import work. The HTTP process needs no new variable or right; in this slice the import process needs only the database and `OVERPASS_URL`.

## 4. Gaps the specification and the test plan must close

| ID | Severity | Gap | Where |
|---|---|---|---|
| G-1 | blocker | **A fresh installation gets no source.** Migrations run before the first import, so the fill of D-2 touches no row, and the merge inserts Kyiv without the two columns. The import must also write them when empty, and never overwrite them. Same for the city of the stand-in. Test both: present row and new row | root `package.json` `env:start`, `publish.ts:96-101` |
| G-2 | blocker | **The API stack would call the real Overpass server.** `stackEnv` does not set `OVERPASS_URL`, and `.env` names the public one. Set it to the stand-in and make `env.spec.ts` require a value that differs from development | `tests/api/stack/env.ts`, `.env.example` |
| G-3 | major | **The move can fail silently.** `cacheDir` is relative to its file; at a new depth the present downloads are not found and D-8 of 12b-1b builds on the wrong folder. Unit tests must move with the code and still run (compare the counts before and after; no `passWithNoTests` for the emptied package). `backup` reads `tiles.ts` by path. The HTTP entry must not import the import code. `new Date()` becomes `Clock`. Name the integration tests of the import as not run: the ID rules after the move are unproven | `import-city.ts:13-14`, `content-types.spec.ts:13`, `tools/osm-import/package.json` |
| G-4 | major | **A job can block the platform for good.** With the import process stopped, who ends a queued or running job? One running job for all cities makes this total. Decide: an expired lease reads as failed at once; cancel of a queued or dead job works without the process; whether waiting counts in the 60 minutes. A cancelled or taken-over holder can never write `READY` (guarded update). The one-running rule is an index, not a read then write | D-3, T-2 |
| G-5 | major | **Limits that do not fire.** `extractFeatures` and `titleObjects` block the event loop, so timers, lease renewal and cancel wait; SQL has no statement limit. The lease must be longer than the longest block, the job connection needs a limit or a backend cancel, and the download needs one total signal, not 10 attempts of 240 s for each layer. Out of memory kills the process: the job still ends with a true state | `overpass.ts:7-35`, `stage.ts`, `pools.ts` |
| G-6 | major | **Source values are trusted.** `id` need not be a number, and district IDs go into queries and file names; tags need not be strings; names have no length limit; the number of districts sets the number of requests. Validate and cap before use, with a code for "unusable data" | `osm.ts:46-58`, `overpass.ts:76-82` |
| G-7 | major | **Source text reaches logs and errors** (`Overpass: ${remark}`, retry messages). Job state, API answer and log carry fixed codes only (invariant 8) | `osm.ts:42`, `overpass.ts:28-34` |
| G-8 | major | **Terminal import against the job.** The job takes the staging lock with the `try` form and says "waiting". Stage, match and report must be read under one hold of it, or the report can count another import's rows. The seed and `env:start` wait for a running job: say so. The count of added, changed and hidden must use the same matching and predicates as `mergeCity`, including rows kept by hand, without writing a live table; one shared source and a unit test, not a second copy | `import-city.ts:94`, `publish.ts:19-55,91-132` |
| G-9 | major | **Refusals of D-5 need exact rules:** "remaining district" after matching, not by name; "loses all its buildings" also when there are none in staging because its layer answered empty. A valid empty answer for streets or areas must show in the report as hidden objects | `import-city.ts:96`, `match-districts.ts` |
| G-10 | major | **Every starter and shared folders.** Name all: `dev`, API stack, backup test services, perf, human trials. Playwright needs a readiness sign from a process with no port. Dev and the API stack share `.cache/osm`: clean-up of job folders may remove only folders of its own database. Say which states keep the download (`READY` does, for 12b-1b) and that the rest remove it | `tests/api/stack/services.ts`, T-2, C-6 |
| G-11 | minor | **Who started it.** Decide what the page shows. The job table holds an actor ID at most; a staff name would add `pii` and a call to `identity-service` | ba-business section 5 |
| G-12 | minor | **Expiry and out-of-date.** One rule from `Clock` for 7 days, applied when read; a report is also out of date when its staged rows are gone or carry another mark, the newest `map_release` changed, or `MAP_DATA_VERSION` rose | T-3, T-4 |
| G-13 | minor | **Migration form.** Columns nullable, both or neither, positive; filling changes no `version`; journal `when` later than `0003`; a text test. Job table in `osm_import`; the previous version of the tool still inserts without the mark | D-2, T-3 |
| G-14 | minor | **API tests share one running slot** and one stand-in: tests that start a job run serially, on their own city, and end their job. Slow, oversized and broken sources are proven by unit tests with a fake `fetch` | D-10 |

Also write in the help and the release note: what to run in production and in `dev`, and the two document corrections named in the reconciliation.

## 5. What cannot be tested with the allowed tests

- A Kyiv update by the background process: time, peak memory, disk, load on residents' search.
- Stable IDs and equal results of the moved import on real data; first start of a new installation.
- A real crash or out of memory in the middle of a job with a real database, and two processes competing for a job.
- The public Overpass server: limits, slow or cut answers, very large answers.
- Backup and restore with a waiting report, upgrade of a filled database, going back.
- The real page in a browser with a screen reader: Storybook mocks the answers.

These go on the release page as not proven, and into the trials of 12j-1 after the human's word.

## 6. Exploratory charters for the final human review

1. Explore a new installation from an empty database with `env:start` to discover that Kyiv cannot be updated or that the map is downloaded again.
2. Explore stopping and restarting the import process while queued and while preparing, with a second admin trying another city, to discover a stuck slot or a false state.
3. Explore a Kyiv update on the development machine while searching the public map, watching memory and `.cache`, to discover slow answers, leftovers or a failure at a limit.
4. Explore `pnpm map:import kyiv` during a running job and after a waiting report to discover a report that shows other data or a command that hangs without a word.
5. Explore the report of a real update against a few known places to discover counts of hidden or changed objects that an admin would misread.
