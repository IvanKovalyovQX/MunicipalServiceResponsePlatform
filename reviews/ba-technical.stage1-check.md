# Technical analysis: stage1-check (slice 9)

Date: 2026-12-27. Read-only analysis. No suite, load script or application was started. The shared containers were only queried (sizes, settings, queue list).
Marks: **[seen]** read in code, configuration or a report; **[inferred]** follows from the code, not run; **[estimate]** a calculation.

**Verdict: BLOCKED as one slice** (five themes; it breaks the size rule). Split as in section 8. The slices for speed, email outage, screens and manual checks have MINOR QUESTIONS. The backup slices are BLOCKED until D-1 to D-4 are decided.

## Summary

1. **NFR-07 is the only requirement with nothing built.** It needs a new tool, and it touches personal data.
2. **The map database cannot be rebuilt from OpenStreetMap.** Object and district IDs are random; complaints and units refer to them. It must be backed up.
3. **A plain "dump and restore" is not safe here.** It brings back deleted accounts, ended sessions and blocked staff, and can leave files waiting for ever. In the wrong dump order it can delete the evidence of closed complaints.
4. **NFR-04, NFR-05 and NFR-06 are largely proven, on one laptop.** What is missing: 15 unmeasured read endpoints, a repeatable run, and an outage test through the whole system.
5. **NFR-05 depends on an undefined word.** The map passes on 9 Mbit/s and probably fails on 1.6 Mbit/s; both are called "4G".
6. **CI has never run.** The repository has no remote. "Exists in CI" below means "is written in `ci.yml`".

## 1. Inputs

- `REQUIREMENTS.md` section 11 and PRV; `SLICES.md`; `TESTING.md`; `app.md`; `ARCHITECTURE.md` sections 3 to 13; `docs/app-core/README.md`.
- `docs/PROJECT-SPECIFICATION.md`, sections 9 to 12 (it is being edited for 6b; for 6b I used the feature spec and the code).
- `tests/perf/*`, `tests/api`, `tests/e2e`, `packages/ui/.storybook/*`, `.github/workflows/ci.yml`, `turbo.json`, `infra/`, `scripts/`.
- Start-up, outbox, deletion, file cleanup and encryption code of the services; migrations; `tools/osm-import`; `packages/map`.
- `reviews/nfr-performance.stage1-*.md`, the human reviews and backlogs.

## 2. Requirement to implementation

| Requirement | Status | Evidence | Missing |
|---|---|---|---|
| NFR-01 languages | Implemented, partly verified | `test-runner.ts` checks each story for text of the other language | Interaction in `en`; a native reader |
| NFR-02 360 px | Implemented, partly verified | Same file: page overflow and clipped content at 360 and 1280 px; some e2e journeys at 360 px | Interaction at 360 px for most stories; a real phone |
| NFR-03 WCAG 2.2 AA | Partly verified | axe with A and AA tags on every story | Screen reader, Safari, Firefox, 200% zoom of some screens, open small gaps |
| NFR-04 reads under 500 ms | Met where measured | Worst required p95 is 83 ms (search) | 15 GET operations; one repeatable run |
| NFR-05 map in 3 s | Met at 9 Mbit/s | `tests/perf/map-open.mjs`: 1.88 to 2.20 s | Definition of 4G; a run on the current build |
| NFR-06 email or analytics down | Implemented | Outbox in the transaction; section 5 | One test through the whole system. Analytics does not exist until stage 2 |
| NFR-07 backup and recovery | **Not implemented** | No backup code, script, volume or schedule; `PROJECT-SPECIFICATION.md` section 11 lists it as not settled | Everything |
| PRT-04 | Built, not traced | No test cites it; related tests cite HIS-02, 04, 06, 07 | Citation, and a check that nothing is uncovered |
| CMP-03, AUTH-01, STF-04, STF-05 | Built, partly verified | Gap table of `SLICES.md` | A person with a phone, a real Google client, an authenticator app |

## 3. What exists, and the gates

### Test tools

- **`tests/perf`**: 11 scripts, 1,583 lines. No `package.json`, no turbo task, no root command. They need cookies, IDs and database addresses set by hand. `complaint-data.mjs` accepts only databases named `_acc_a` to `_acc_f`, `_api` or `_test`.
- **`tests/api`**: Playwright against eight real processes with their own databases, broker space, buckets and ports (`tests/api/stack/env.ts`).
- **`tests/e2e`**: Chromium only, one worker, same stack, applications served by the Vite dev server.
- **Storybook**: 609 stories, 499 from the three applications. The built Storybook is tested by `@storybook/test-runner` with `axe-playwright`.
- **`infra/compose`**: only PostgreSQL, RabbitMQ, Redis, MinIO, ClamAV and the email stub. Services run on the host. There is no Dockerfile for any service or application, and no `infra/k8s`.

### Gates of `TESTING.md` 7 to 9

| Gate | In `ci.yml`? | Note |
|---|---|---|
| Linter, types, unit, build, generated contracts | Yes | |
| Contract tests | Yes | Local files in `pacts/`, not a broker |
| Storybook with axe | Yes | |
| API tests | Yes | All of them on every pull request, more than the document asks |
| Permission matrix must be complete | Yes, in the `api` job | `permissions/completeness.spec.ts`, with a self-test |
| 90% branches in `domain/` | Partly | Threshold set in `complaint-service` and `identity-service` only |
| Visual snapshots | **No** | No library or images |
| Load test before a release | **No** | Scripts exist, run by hand |
| Requirement to tests report | **No** | IDs are in test titles; nothing collects them |
| Pact Broker, `can-i-deploy` | **No** | Known drift OP-04. There is no deployment to guard |
| Stryker | **No** | Not a dependency |
| Nightly run, dependency check | **No** | No `schedule` trigger, no audit step |
| Rollback and migrations tested (section 9) | **Partly** | Some upgrade tests; several reviews list "going back" as not verified |

`git remote -v` is empty, so no pull request or merge gate has ever worked.

A count of IDs in test files finds no citation for CMP-01 and PRT-04 among the stage 1 requirements. Every stage 1 ID in LIF, SLA, PRV, ROLE and STF is cited at least once. A citation is not proof of coverage.

## 4. NFR-04: reads

### Measured so far (p95, 10 requests at a time)

| Reads | Data | Worst p95 |
|---|---|---|
| Map objects and search | Kyiv, 132,602 objects | 83 ms; the worst accepted search ("а а а") 286 ms |
| Resident complaint reads | 100,000 complaints | 52 ms |
| Staff queue and card | 100,000 complaints | 32 ms; 73 ms for resolved ones of all cities |
| Moderation list | 100,000 waiting | 41 ms (pipeline log; no separate report) |
| Catalog, staff list, session reads | 100 accounts | 40 ms |
| Own files | 1,000 records | 65 ms |

All from one developer laptop and a local client. The reports themselves say it is not a capacity claim.

### Cost by kind of read

| Read | Calls between services | Index or cost |
|---|---|---|
| Every signed-in read | Gateway to `identity-service`, no cache | One more call per request |
| Search | None | GIN index, then sort: up to 97,410 rows for one-letter words |
| Public and own complaint page | Media for links | Primary keys |
| Staff list | Catalog for unit names | Partial indexes per city, unit and state |
| Staff card | Catalog, media and identity | Up to three calls, each with a time limit |
| Admin lists | None | Small tables; the routes page returns categories times districts |

### Never measured (15 of 38 GET operations)

- Six admin reads: categories, departments, routes, units, settings, rejection reasons.
- Public rejection reasons, sign-in providers.
- Subscription state, followed rejected complaint.
- `/staff/complaints/units`, `/staff/media`, `/staff/media/{id}`.
- `/auth/google` and its callback, which depend on Google and should be excluded.

### Reads at risk

1. **Search with one-letter words**: 286 ms at 10 at a time; 100 ordinary searches at once gave 630 ms. No rate limit (OI-01).
2. **A hanging `catalog-service`**: staff lists take 1.5 s, over the limit while it lasts (P-3 of the queue report).
3. **Resolved complaints of all cities**: a sequential scan that grows with history (P-1).
4. **"Only mine"** misses its index (P-2). Harmless at 100,000.
5. **Admin routes** in a large city: the largest unmeasured answer.

### A repeatable measurement

- **Tool:** the existing scripts already share `measure` in `complaint-data.mjs`. A new dependency such as k6 is not needed for "10 at a time, p95".
- **Where:** on the existing API stack, as `complaint-overdue.mjs` already does. That stack can sign people in, so no cookies by hand. Its city is small, so search still needs the Kyiv copy.
- **Data:** 100,000 complaints, 100 staff accounts, one city with many categories and districts.
- **Reliability on a laptop:** a warm-up, two or three runs, the median of the p95 values, zero errors, no other copies running, power connected. Record processor, memory and versions. Use the limit of 500 ms, not a comparison with the last run.
- **CI:** possible as a manual or nightly job. Shared runners are noisy, so it should not block a pull request.
- **Limit of the proof:** it finds missing indexes and repeated calls. It does not prove production capacity.

## 5. NFR-05 and NFR-06

### NFR-05: how a district opens [seen]

- Scripts: application 186 KB, map library 260 KB, map worker 143 KB, compressed. Styles about 13 KB. The map is in the first load of `citizen-web`; the staff portal loads it on demand.
- API: `/cities` and `/cities/{id}/districts`, then tile ranges from storage. District tile files are 2.1 to 5.5 MB, read in parts. 630 to 906 KB in total until drawn.
- No web fonts and no font server: labels use fonts of the device.

`map-open.mjs` already measures the right thing: an empty cache, 360 px, a throttled network, and the moment a **click is acted on**. It has negative controls in its report. Limits: the worker script may escape the throttle (a second method agreed: at most 2.32 s), and connection set-up, a real phone and a real network are not covered. There is no production web server; the script itself does the compression.

| Profile | Result |
|---|---|
| 9 Mbit/s, 170 ms, every district (step 2) | 1.88 to 2.20 s, passes |
| 1.6 Mbit/s, 150 ms, one district (step 5) | Canvas after about 2.8 s, last answer after 3.9 s. **Probably over 3 s [inferred]** |

Bundle growth since step 5 looks small [estimate], so the 9 Mbit/s result should hold. It needs one run on the final build.

### NFR-06: what an outage does [seen]

| Down | Submitting and closing | Email | Tests |
|---|---|---|---|
| Mail server | Not affected | Kept and retried for 24 hours | `complaint-retry.spec.ts` |
| `notification-service` | Not affected; events wait in durable queues that `complaint-service` also declares | Later | `service/broker-outage.spec.ts` |
| RabbitMQ | Not affected; events wait in the outbox | Later | `service/broker-outage.spec.ts` (submit), `faults/close-outages.spec.ts` (close), `faults/reopen-outages.spec.ts` |
| Analytics | Does not exist | - | Nothing to test in stage 1 |

- **Gap:** each half is tested alone. Nothing submits and closes through the gateway while the email side is down and then finds the emails. That is API-16 in `TESTING.md`; no test carries that ID.
- **Not a breach, but worth knowing:** without email a **new** resident cannot confirm an address, so cannot send a first complaint with a password account. Google sign-in still works.
- An outage longer than 24 hours loses the emails of that time.
- Closing needs `catalog-service` and `media-service`. NFR-06 does not cover them.
- There are no alerts. Outbox lag, dead letters and a stopped deadline job show only in logs, although `ARCHITECTURE.md` section 12 lists such alerts.

## 6. NFR-07: backup and recovery

### What must be saved

| Data | Back up? | Reason |
|---|---|---|
| `identity`, `complaint`, `media`, `catalog`, `notification` databases | Yes | Cannot be rebuilt |
| `geo` database | **Yes** | IDs come from `gen_random_uuid()` (`publish.ts:125`, `match-districts.ts:44`). A new import into an empty database gives new IDs, so history and units lose their places |
| Schema `osm_import` inside `geo` | Structure only | Staging data: 1,040 MB of 1,403 MB |
| Bucket `media-files` | Yes | Processed photos, videos and evidence |
| Bucket `media-uploads` | **No** | Holds originals with location data, which PRV-05 says are deleted. Cost: files in processing at that moment must be sent again |
| Bucket `map-tiles` | Optional | Can be rebuilt from `geo`, but no command does only that today. Simplest: copy the live release |
| Redis | No | Attempt counters only; sessions are in PostgreSQL |
| RabbitMQ | No | Events can be sent again from the outbox, whose rows are never deleted |
| Secrets | Yes, **separately** from the data | See below |

**Secrets.**
- `TOTP_ENCRYPTION_KEY` with `TOTP_KEY_ID`: without it no authenticator code works. It is not total loss: recovery codes are separate hashes, and `staff:reset-admin-2fa` exists.
- A trap: `ensure-env.mjs` silently makes a **new** key when `.env` is missing, with the same key ID `1`. A restore must check that a stored secret opens.
- `LINK_HMAC_KEY`: only open email links stop working. The other tokens and keys can be made again.

### Why the order and the steps after a restore matter

| Risk | Cause | Handling |
|---|---|---|
| Evidence of a closed complaint is deleted | If `media` is older than `complaint`, a file looks unattached and `expire()` removes it after 24 hours. That breaks invariant 1 | Dump `complaint` before `media`, then copy files. Check after a restore, **before** any service starts |
| A file stays "processing" for ever | Its event was sent between the two dumps | Send recent outbox events again; receivers ignore repeats by `eventId` |
| Emails are sent twice | `notification` older than the others | Dump `notification` last; a restore test never starts that service |
| Deleted accounts return (PRV-07) | An older backup | Apply the newest list of deleted account IDs again, through the normal deletion event |
| Ended sessions and blocked staff return | Same | End all sessions; show the administrator the date of the data so blocks can be repeated |
| Complaint numbers are used twice | The sequence goes back | Move the sequence forward by a safe step |

`identity.citizen` keeps the ID and time of each deletion, so the list needs no new table. Deletions after the **last** backup are lost with the database. That remainder must be accepted or the interval shortened.

A single physical copy of the whole server would give one moment for all six databases. It is not recommended here: it ties recovery to one server and one PostgreSQL major version, and on this computer it would also copy about 10 GB of test databases.

### Smallest maintainable design

1. A workspace `tools/backup`, next to `tools/osm-import`, with the packages already used there (`pg`, `@aws-sdk/client-s3`). **No new service and no new major dependency.**
2. `backup:create`: `pg_dump` of the PostgreSQL container for each database in the order `complaint`, `identity`, `catalog`, `geo`, `media`, `notification`; then new files; then a manifest with times, migration versions, row counts and checksums. Result files are written under a key for each attempt, so only new keys need copying.
3. Encryption with Node's own AES-256-GCM, key outside the backup folder.
4. `backup:check`: restores into a **new** PostgreSQL container without published ports, and compares files with rows. It removes only what it created.
5. `backup:prune`: deletes sets beyond the retention period, and files that no kept set needs.
6. `backup:restore`: a deliberate action into an empty target. It refuses a target that has tables.

**The check must prove:**
- the row counts match the manifest and no migration is missing;
- every `READY` file exists with the right checksum;
- every `CLOSED` complaint has `READY` evidence;
- the append-only triggers exist;
- one stored 2FA secret opens, without printing it.

Notes:
- The user's databases are only read. `pg_dump` needs a few of the 100 connections; 87 to 91 were once in use with all copies running.
- `pg_restore` can print a failing row, which is personal data. Its error output must be reduced to a code.
- The tool reads several databases. Invariant 5 speaks of services, so an operator tool is allowed, but the document should say so.
- No SQL here may change a complaint's status or the log. None of the steps needs it.

### What is impossible without production

- Proof that a backup really runs **every day**, and an alert when it does not.
- A copy in another place, access rules, and a key kept in a secret store.
- Real recovery time and real data volume.
- The **quarterly** test as a habit. Now we can deliver the command, one recorded run and the instruction.

A timer on the developer's computer is not "daily": it stops when the computer sleeps. A nightly CI job with test data can keep the restore path working, once CI runs.

## 7. NFR-01 to NFR-03: what the checks prove

**Proven for each of the 609 stories,** in both languages and at both widths, in the state **after** its `play` function: no overflow, no clipped dialog or article, no axe error, no text of the wrong language.

**Not proven:**
- **`play` runs only in `uk`** and at the start size, not at 360 px (unless `windowSize` is set). Many `play` functions already take their texts from `globals`, so an `en` run looks feasible; others may hold fixed Ukrainian text.
- **Pages:** the panel and the portal have stories that render their real routes. The `citizen-web` shell with the live map has none; only e2e covers it.
- **Looks:** overlap, wrong colours or a broken layout inside the width pass unnoticed.
- **Sense:** axe does not judge reading order, wording or announcements. Two announcement gaps are recorded (F3; removing a file and unsubscribing).
- Other browsers, real phones, a screen reader.

### Visual snapshots

- **Number:** 609 stories x 2 widths x 2 languages = 2,436 images. At 30 to 60 KB each that is 75 to 150 MB for one set [estimate], and changed images stay in git history.
- **A chosen set** of about 40 whole pages and key states gives 160 images, about 5 to 10 MB [estimate].
- **Platform:** macOS and Linux draw text differently, so images must be made in one fixed Linux container, both locally and in CI. A Mac with an ARM processor may still differ slightly from an Intel runner; a small tolerance is needed.
- **Tool:** `@playwright/test` is already installed and compares screenshots. `packages/ui` does not have it, but `tests/e2e` does.
- **Stable input:** fixed dates, no animation, bundled fonts, and a static background for the map.

## 8. Conflicts and drift

| No. | Finding | Which side to trust |
|---|---|---|
| C-1 | One slice against the size rule: five themes, all applications | Split |
| C-2 | `TESTING.md` 7 describes blocking gates; there is no remote and CI never ran | The code. D-7 |
| C-3 | `TESTING.md` 5 asks for snapshots of every story; nothing exists | The document is a decision not carried out. D-5 |
| C-4 | NFR-05 "4G" is undefined; the result depends on it | Needs a decision. D-6 |
| C-5 | NFR-07 against PRV-07: backups keep deleted people. No document gives a period | Needs a decision. D-2 |
| C-6 | NFR-07 against PRV-05: saving `media-uploads` would keep location data | Exclude the bucket |
| C-7 | NFR-07 "daily" and "quarterly" cannot be shown without production | Record an exception. D-1 |
| C-8 | `docs/specs/stage1-moderation` has no `traceability.md`, unlike `TESTING.md` 8 and 9 expect | Closing gap; documents only |
| C-9 | `ARCHITECTURE.md` lists `infra/k8s`, OpenTelemetry, Prometheus, Grafana, Loki and alerts. None exists. It also says "three browser journeys"; the e2e configuration says ten | The code. Mark the first group as planned |
| C-10 | `TESTING.md` 7 and 9 require a load test and `can-i-deploy` before release | Load test: build. Broker: D-7 |

## 9. Proposed slices

| Order | Slice | Content | Touches | Tier |
|---|---|---|---|---|
| 1 | **9a Backup and restore check** | Create, encrypt, check in a new container, prune, instructions | `tools/backup` | Critical |
| 2 | **9b Safe return to work** | Restore into an empty target; deleted accounts, sessions, event repeat, number sequence | `tools/backup`, `identity-service` (a command like the two existing ones) | Critical |
| 3 | **9c Speed** | One command for the reads, the unmeasured ones added, map opening on the final build, recorded figures | `tests/perf`; fixes only if a limit is missed | Standard, light |
| 4 | **9d Email outage** | API-16 through the whole system; PRT-04 citation; the missing traceability file | `tests/api` | Fast |
| 5 | **9e Screens** | `play` in `en`; the chosen snapshots | `packages/ui`, stories | Standard |
| 6 | **9f Checks by a person** | One list: screen reader, Safari, Firefox, phone, HEIC and HDR files, authenticator app, Google, native reader | No code; defects become Fast fixes | Checklist |

Each fits into 12 criteria. 9f touches all three applications, but writes no code.

**Why this order:**
- 9a and 9b first: the only missing function, the greatest loss if absent, and the only part that may change the design.
- 9c and 9d next: small, and any fix should come before the images are taken.
- 9e before 9f, so that a person checks the final screens.
- 9f can start earlier for the authenticator app and phone files, which do not depend on other slices.

If the human prefers a quick start, 9d can go first without harm.

## 10. Regression risks

1. **Backup work against live data.** A wrong target name could overwrite the user's databases. Refuse targets that are not empty, and test that refusal.
2. **Starting services on restored data** triggers cleanup, the deadline job and emails at once. Checks must come before the start.
3. **Running `play` in `en`** may turn many stories red at first. Those are test defects or real ones; assertions must not be weakened. It also lengthens a CI job that has a 15-minute limit.
4. **Snapshots** fail on every intended change. A large set teaches people to accept images without looking.
5. **The load run** fills the API stack with 100,000 complaints. `prepare:stack` empties it before the next run, but the two cannot run together.

## 11. Decisions for the human

"Ask" marks what "Ask before you" in `app.md` requires.

**D-1. What counts as done for "daily backup" without a production server? (Ask: requirement)**
- A: commands, a passed restore test and instructions now; the daily schedule and the quarterly habit become a recorded condition before launch.
- B: also a timer on this computer.
- C: move all of NFR-07 to the launch.
- **Recommended: A.** B looks like a backup but stops when the computer sleeps. C leaves the riskiest part untested.

**D-2. How long are backups kept? (Ask: requirement; also a question for the lawyer)**
- A: 30 days. B: 7 days. C: 90 days or more.
- **Recommended: A as a setting, confirmed by a lawyer before launch.** A deleted person stays in old backups for that long. A shorter time protects people better but leaves less time to notice damage.

**D-3. What happens to deleted accounts after a restore?**
- A: the restore deletes them again from the newest list, and the instruction says that deletions since the last backup (up to a day) are lost.
- B: also write every deletion at once to a second place.
- **Recommended: A now.** B needs a new storage path; consider it before launch.

**D-4. Who keeps the backup key and the 2FA key?**
- A: a person, outside the backup folder, for example in a password manager; the commands refuse to run without the key.
- B: beside the backup.
- **Recommended: A.** With B, whoever takes the backup can read everything. If the key is lost, the backup is lost.

**D-5. How many screenshots are compared automatically? (Ask: changes `TESTING.md` 5)**
- A: about 40 pages and states, 160 images. B: every story, 2,436 images. C: none.
- **Recommended: A.** B costs much storage and review for little gain. C needs the rule removed from `TESTING.md`.

**D-6. Which connection does "4G" mean? (Ask: requirement wording)**
- A: 9 Mbit/s with 170 ms delay, as measured since step 2. B: 1.6 Mbit/s, a weak signal.
- **Recommended: A, written into NFR-05, with the weak profile recorded without a limit.** With B the map probably needs a redesign of its first load.

**D-7. What about the gates that need a server: CI, Pact Broker, `can-i-deploy`, Stryker, nightly run?**
- A: record them as exceptions for stage 1. Connect a remote repository and see CI pass once before launch.
- B: build all of them now. The broker is a new service **(Ask)**, Stryker a new major dependency **(Ask)**.
- **Recommended: A.** Nothing is deployed yet, so a broker protects nothing. The human decides about the remote; no agent should create one.

**D-8. Who does the checks by a person, and when?**
- A: the human before stage 1 closes: authenticator app, phone files and VoiceOver on the main path. The rest (NVDA, native reader, real Google) before launch.
- B: everything before stage 1 closes. C: everything before launch.
- **Recommended: A.** Real Google sign-in needs a real client secret, which must stay out of the repository.

**D-9. Load tool? (a new one would be "Ask")**
- A: the existing scripts. B: k6 or similar.
- **Recommended: A.** It answers the requirement without a new dependency.

## 12. Lower-priority notes

- `docker-compose.yml` uses `latest` for the mail stub and a floating tag for others; a restore test should pin the PostgreSQL version.
- `mc`, the MinIO client, is inside the storage image, but the S3 package keeps the tool independent of MinIO.
- `notification-service` can open 20 connections per instance (PERF-4, marked for slice 9). This matters for production sizing, not for this proof.
- P-2 of the queue report is a small query change; do it only if the human wants it in 9c.
- PERF-1 to PERF-3 and NP-1 to NP-3 concern scripts that do not measure reads. Leave them in the backlog.

## 13. Not inspected

- No measurement, suite or restore was run; the figures are those of earlier reports.
- The performance figures of the moderation step come from its pipeline log only.
- Stories were counted and searched, not read one by one, so the number that would fail in `en` is unknown.
- Pact content, front-end code outside the map and stories, and the wording of help articles.
- The report of the business analyst for this slug was not opened.
