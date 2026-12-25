# Code review: stage1-media, round 1

**Verdict: CHANGES REQUESTED.** 1 blocker, 3 major, 7 minor.

Target: everything uncommitted against HEAD on 2026-12-25 (tier critical).

## Scope

- **Read in full:** `services/media-service/src` and its migration; `packages/service-kit/src/events`; the identity relay; the gateway and catalog source changes; Compose, `infra/clamav`, `infra/media-tools`, CI, scripts; the API stack changes; all media integration specs; the new API, identity and catalog specs.
- **Read in part:** `packages/contracts` (events and queue only).
- **NOT REVIEWED:** generated types, the OpenAPI YAML line by line, `pnpm-lock.yaml`, the pact consumer and provider specs, `test/integration/files.ts` (fixture builders and tag detectors), binary fixtures.

## Findings

### B-01 (blocker): a lost answer to COMMIT deletes the objects of a `READY` file

- **Where:** `services/media-service/src/application/jobs.ts:83-86` with `:102-112`; `infrastructure/postgres-job-store.ts:59-83`.
- **Defect:** `save()` repeats `store.finish()` after any error. `finish()` is not repeatable: its first run clears `lease_token` and sets the status, so a second run matches no row and returns `false`. `run()` reads `false` as "the lease was lost" and calls `discard.results(mediaId, attempt)`, which deletes the objects the saved row points to.
- **Scenario:** PostgreSQL applies the COMMIT, but the connection drops or the 5.5 s client `query_timeout` passes before the answer arrives. One second later the retry returns `false`. The row is `READY` with `file_key` set, `media.ready.v1` goes out, and both objects are gone. The sweep then deletes the original, so nothing can be recovered. If the file is evidence, a complaint can be closed with a file that does not exist.
- **Confidence:** high. Reproduced with the real `Jobs` and `Discard` and a stand-in store with the same condition: row `READY`, `file_key: m1/1/file`, objects `[]`.
- **Fix:** let `finish` recognise its own earlier success (for example, a row already `READY` with this attempt's `file_key` counts as saved). Before deleting results, ask the database whether they are referenced. Add a unit test in which the first `finish` applies and then throws. `attempts.spec.ts:130` covers only a lease that was really lost.

### M-01 (major): the service follows links that the job container leaves in `/out`

- **Where:** `infrastructure/s3-storage.ts:128-141` (`stat` and `createReadStream`); paths from `container-media-processor.ts:143-147`; writable mount in `container-args.ts:42`.
- **Defect:** `/out` is written by the container that decodes hostile files. The host then opens `/out/file.jpg` and `/out/preview.jpg` with the service's rights and follows symbolic links.
- **Scenario:** a crafted file takes over a decoder (threat H3, the reason for the isolation) and replaces `preview.jpg` with a link to a host path such as the repository's `.env` or a private key. The service uploads that content, and the uploader downloads it with the own preview link. No network or container escape is needed.
- **Confidence:** high for the host behaviour: reproduced with the real `ContainerMediaProcessor` and `Jobs`, where the content of a file outside the job folder was stored as file and preview. Not tried through a real container. It needs a decoder exploit, hence major and not blocker.
- **Fix:** open results with `O_NOFOLLOW`, require a regular file by `fstat` on that handle, set a size limit, and upload from the handle. Add a test with a link in `out`. Also note that `fsize` limits one file, so a decoder can still fill the host disk with many files.

### M-02 (major): a file that takes over 60 s to scan is retried for 24 hours as an "outage"

- **Where:** `infrastructure/clamd-scanner.ts:21,25,47`; `infra/clamav/clamd.conf:10`; `application/jobs.ts:159-169`.
- **Defect:** the client gives up after 60 s without data, but clamd may scan for 300 s (`MaxScanTime 300000`) and sends nothing meanwhile. The timeout becomes an `OutageError`, so the attempt is given back. The `MaxScanTime` verdict, which would end the file, can never arrive.
- **Scenario:** a resident uploads a file built to scan slowly (many nested or packed parts, inside the 1,200 MB scan limit). It holds the only worker of its kind for 60 s, waits 30 s and starts again, for up to 24 hours. Together with M-03, two or more such files keep the worker busy all the time. clamd also goes on scanning after the client has left.
- **Confidence:** high for the mismatch and the endless retry (read in code); medium that a file within the limits scans that long (not measured).
- **Fix:** make the client wait longer than `MaxScanTime`, or lower `MaxScanTime` below the client's limit. Count an attempt when the scanner accepted the whole file and then stayed silent while it still answers `PING`.

### M-03 (major): accounts take turns only when files finish

- **Where:** `infrastructure/postgres-job-store.ts:30-33` (order), `:85-92` (`postpone`); `infrastructure/media-rows.ts:45-47` (`REMOVED`).
- **Defect:** "served last" is computed from `finished_at` and `lease_until`. A postponed job and a removed file clear the lease and set no `finished_at`, so the account still looks never served. `NULLS FIRST` then puts it ahead of everybody who has ever had a file finished.
- **Scenario:** R1 has 10 videos that hit the 20-minute limit or crash the decoder. After the first attempt R1 still sorts first, and the next of R1's videos is taken. R2, whose photo or video finished yesterday, waits until all of R1's attempts are used up: up to 10 × 3 × 20 minutes. This breaks DF-15 and the intent of AC-47.
- **Confidence:** high (read in SQL; not run, because the stack was off limits).
- **Fix:** store when an account was last served at claim time (for example `last_claimed_at`, kept by postpone and removal) and order by it. Extend `fairness.spec.ts`, which today covers only jobs that succeed.

### Minor

| ID | Where | Defect and scenario | Suggested fix |
|---|---|---|---|
| N-01 | `application/upkeep.ts:49-53`, `application/discard.ts:7` | Kill the service between `storage.store` and `finish`. The first sweep after the restart skips the file, because it is still `PROCESSING`, and clears `mustCheckResults`. When attempt 2 is `READY`, objects of attempt 1 stay until the hourly cleanup sets the flag, not the 5 minutes of AC-39. `crash.spec.ts` hides it with `cleanupSeconds: 1`. High confidence | After a success with `attempt > 1`, delete the other attempts' prefixes, or keep the flag while open files were skipped |
| N-02 | `infrastructure/postgres-media-store.ts:36-63,163-185` | R1 requests an upload while the catalog is slow (up to 3 s) and deletes the account. The event is applied first; then `add` inserts a row with the deleted resident's ID. It stays up to about 25 hours, against the 1 minute of AC-59 (risk P6). The advisory lock does not help, because nothing records that the account is gone. High confidence, narrow window | Record deleted resident IDs as a hash for the lifetime of an assertion and check it in `add` under the lock, or repeat the erasure after that time |
| N-03 | `infrastructure/s3-storage.ts:51-52`, `application/uploads.ts:62-71`, `application/complaint-files.ts:55-58` | Storage accepts connections but does not answer: one call can take about 20 s, the gateway gives up after 5 s. `complete` gives 502, not 503; a removal that was saved is reported as 502 and its repeat as 404. Release deletes objects one after another in the request. AC-44 covers only refused connections. Medium confidence (from settings, not run) | Do not wait for object deletion before answering; give `hasUpload` a limit under 5 s |
| N-04 | `application/upkeep.ts:34-35` | Files ended by the sweep (three crashes, 24 hours) are logged only as a count. AC-NFR-04 wants a line with ID and reason for each `FAILED` file. High confidence | Log each returned ID with `PROCESSING_FAILED` |
| N-05 | `src/start.ts:84-109` | Work files and containers are removed before the port is bound. A second start by mistake deletes the running instance's jobs, which costs them an attempt, and only then fails with `EADDRINUSE`. High confidence | Bind the port first, then clean up and start the workers |
| N-06 | `src/start.ts:103-106` | If storage was never reachable since the start, `prepare()` throws and the whole sweep is skipped, so the 24-hour deadline and the erasure of owners do not run, although they need only the database. High confidence | Run the database steps before `prepare()` |
| N-07 | `test/integration/content-limits.spec.ts:23-24` | The test named "10001×10000" uploads 10002×10000. The exact boundary is proved only by the unit test. High confidence | Use 10001, or say in the title why not |

## Reviewed without a finding

- **Unscanned or failed file becoming `READY`:** only the exact reply `stream: OK\0` continues; scan and conversion use one local copy per attempt; the token is checked in `finish`.
- **Attach against cleanup, removal, release and account deletion:** row locks or conditional updates decide, and database constraints back them.
- **Access:** gateway routes are listed one by one, IDs are parsed, the two credentials must differ, foreign and unknown files give the same answer.
- **Identity relay:** same interval, batch, order, confirm before mark, timeout and log fields; `notification.events` keeps its arguments and bindings, checked against literal values in `media-queue.spec.ts`.
- **Logs:** errors are described without messages or tool output.
- **Changed existing tests:** no assertion was weakened. The longer search marker and the 20 s test limit in the catalog outage spec keep every assertion.

## Deviations and SPEC-ISSUE

| Item | Judgement |
|---|---|
| AC-03, changed `bucket` field | A real SPEC-ISSUE for the human. The test proves the safety property (nothing lands elsewhere) but not the literal criterion |
| `ffprobe` without a codec list | Acceptable: same container, no network, container formats still limited |
| Location of `attempts.spec.ts`; no media stub in the gateway provider spec; no CI cache for the tools image | Acceptable |
| AC-64, integration part | The harness builds random bucket names, so "set equal to a development one" cannot be set up there. Its guard can never fire. Safe in practice, but the human should know that this half of the criterion is not testable as worded |

## AC coverage

"Can fail" means that the test would fail if the behaviour broke. Paths: I = `services/media-service/test/integration`, U = `services/media-service/src`, API = `tests/api/src`. No P1 criterion with a planned automated test is without one. These are inspected, not executed, except U.

| AC | Planned | Test found | Can fail |
|---|---|---|---|
| AC-01 | api | API `media.spec.ts:22` | Yes |
| AC-02 | integration | I `upload-limits.spec.ts:29` | Yes |
| AC-03 | integration | I `upload.spec.ts:15,23` | Yes, except the `bucket` field (SPEC-ISSUE) |
| AC-04 | integration | I `upload.spec.ts:62` | Yes; the planned case through the gateway was not found |
| AC-05 | integration | I `upload.spec.ts:94,111` | Yes |
| AC-06 | integration | I `upload-limits.spec.ts:50`; catalog `file-limits.spec.ts:20,35` | Yes; the earlier ticket is completed before the change, not after |
| AC-07 | integration | I `upload-limits.spec.ts:72`; catalog `file-limits.spec.ts:46` | Yes |
| AC-08 | unit | U `domain/limits.spec.ts:4`; I `upload-limits.spec.ts:80` | Yes |
| AC-09 | api | API `permissions.spec.ts`, `media-access.spec.ts:79,111` | Yes |
| AC-10 | api | API `media-access.spec.ts:21`; U `domain/ownership.spec.ts` | Yes |
| AC-11 | integration | I `cap.spec.ts:41-90`; U `domain/cap.spec.ts` | Yes |
| AC-12 | integration | I `cap.spec.ts:92` | Yes |
| AC-13 | integration | I `complete.spec.ts:14` | Yes |
| AC-14 | integration | I `upload.spec.ts:120` | Yes |
| AC-15 | integration | I `formats.spec.ts:46` | Yes; playback stays manual |
| AC-16 | integration | I `formats.spec.ts:117` | Yes |
| AC-17 | integration | I `formats.spec.ts:93` | Yes |
| AC-18 | integration | I `metadata.spec.ts:36` | Yes; the source tags are shown first |
| AC-19 | integration | I `metadata.spec.ts:59` | Yes |
| AC-20 | integration | I `metadata.spec.ts:73` | Yes |
| AC-21 | integration | I `metadata.spec.ts:96` | Yes |
| AC-22 | integration | I `geometry.spec.ts:26,40,63` | Yes |
| AC-23 | integration | I `originals.spec.ts:14` | Yes |
| AC-24 | integration | I `originals.spec.ts:24` | Yes |
| AC-25 | integration | I `sweep.spec.ts:16` | Yes |
| AC-26 | integration | I `content-limits.spec.ts:15` | Yes; see N-07 |
| AC-27 | unit | U `domain/limits.spec.ts:13`; I `content-limits.spec.ts:36` | Yes |
| AC-28 | integration | I `content-limits.spec.ts:53` | Yes |
| AC-29 | integration | I `content-limits.spec.ts:93` | Yes |
| AC-30 | integration | I `scan.spec.ts:14`; API `media.spec.ts:56` | Yes; "no email is sent" is not asserted |
| AC-31 | integration | I `scan.spec.ts:43,49` | Yes |
| AC-32 | integration | I `scan.spec.ts:56` | Yes |
| AC-33 | integration | I `scanner-limits.spec.ts:12`; U `infrastructure/clamd-reply.spec.ts` | Yes |
| AC-34 | integration | I `scanner-limits.spec.ts:41` | Yes |
| AC-35 | integration | I `isolation.spec.ts:27`; U `infrastructure/container-args.spec.ts` | Yes for the arguments; M-01 is not covered |
| AC-36 | integration | I `scanner-outage.spec.ts:20` | Yes; in the suspended run one scan simply hangs for 5 s, so the client's timeout is proved only by the unit test |
| AC-37 | integration | I `tools-outage.spec.ts:17` | Yes |
| AC-38 | integration | I `cleanup.spec.ts:87` | Yes |
| AC-39 | integration | I `crash.spec.ts:38`, `sweep.spec.ts:51`, `isolation.spec.ts:75` | Partly: not for N-01 |
| AC-40 | integration | I `crash.spec.ts:52`; U `application/attempts.spec.ts:103` | Yes |
| AC-41 | integration | I `tools-outage.spec.ts:37` | Yes |
| AC-42 | integration | I `instances.spec.ts:33,46` | Yes; not for B-01 |
| AC-43 | integration | I `broker-outage.spec.ts:20` | Yes |
| AC-44 | integration | I `storage-outage.spec.ts:25` | Yes for refused connections; not for N-03 |
| AC-45 | integration | I `catalog-down.spec.ts:14` | Yes |
| AC-46 | integration | I `database-outage.spec.ts:8` | Yes; not for B-01 |
| AC-47 | integration | I `fairness.spec.ts:53` | Only for jobs that succeed (M-03) |
| AC-48 | api | API `gateway-bypass.spec.ts`; I `links.spec.ts:116` | Yes |
| AC-49 | integration | I `attach.spec.ts:13`; U `domain/attach.spec.ts` | Yes |
| AC-50 | integration | I `attach.spec.ts:52` | Yes |
| AC-51 | integration | I `attach.spec.ts:100` | Yes |
| AC-52 | integration | I `attach.spec.ts:129` | Yes |
| AC-53 | integration | I `release.spec.ts:13,45,56`; U `domain/release.spec.ts` | Yes |
| AC-54 | integration | I `links.spec.ts:14` | Yes |
| AC-55 | integration | I `links.spec.ts:48` | Yes; an unsigned write is tried only on the results bucket |
| AC-56 | integration | I `removal.spec.ts:16,35` | Yes |
| AC-57 | integration | I `cleanup.spec.ts:14`; U `settings.spec.ts:11` | Yes |
| AC-58 | integration | I `cleanup.spec.ts:58` | Yes; it requires both outcomes to occur |
| AC-59 | api | API `media-deletion.spec.ts:20`; I `account-events.spec.ts:48` | Yes; not for N-02 |
| AC-60 | integration | identity `media-queue.spec.ts:82`; I `account-events.spec.ts:116` | Yes |
| AC-61 | integration | I `account-events.spec.ts:91` | Yes |
| AC-62 | integration | identity `media-queue.spec.ts:94` | Yes |
| AC-63 | acceptance | `scripts/env-file.spec.mjs` covers the variables only | Acceptance |
| AC-64 | acceptance | `tests/api/stack/env.spec.ts` | Yes for the API stack; see the table above |
| AC-65 | api | API `media-metadata.spec.ts` | Yes |
| AC-66 | acceptance | The wording was read and matches spec 3.3 | Acceptance |
| AC-67 | integration | I `originals.spec.ts:68` | Yes |
| AC-NFR-01 | acceptance | The planned `tests/perf/media-reads.mjs` does not exist yet | Needed before acceptance |
| AC-NFR-02 | acceptance | None | Acceptance |
| AC-NFR-03 | integration | I `hostile.spec.ts`; gateway `dependency-down.spec.ts` | Yes |
| AC-NFR-04 | api | API `log-scan.spec.ts` | Yes for leaks; not for N-04 |
| AC-NFR-05 | acceptance | None | Acceptance |

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-media` | Exit 0, criteria intact |
| `pnpm --filter media-service test:unit` | Exit 0, 13 files, 136 tests |
| `pnpm --filter media-service typecheck` | Exit 0 |
| `eslint` on media-service, `service-kit/src/events`, `api-gateway/src` | Exit 0 |
| Reproduction of B-01 and M-01 with stand-ins, outside the repository | Both reproduced |
| Integration, contract, API, e2e, build, upgrade | Not run (stack off limits) |

## Summary

Do not merge before B-01 and M-01 to M-03 are fixed, each with a test that fails first. The re-review can be limited to `jobs.ts`, the job store, the scanner client, `S3Storage.store` and their tests. No defect class has recurred yet, so there is no SKILL-IMPROVEMENT.

**CHANGES REQUESTED, 1 blocker.**

---

# Round 2

**Verdict: PASS.** 0 blockers, 0 major, 1 new minor. All 11 findings of round 1 are fixed.

Scope: the fixes listed under S6 in `reviews/pipeline.stage1-media.md`, their direct callers, and the tests that cover them. The rest of the change was not reviewed again. The items marked NOT REVIEWED in round 1 are still not reviewed.

## State of the findings

The state comes from reading code and tests. The unit tests were run here; the integration and API tests were read, not run. The reproductions of B-01 and M-01 were not repeated.

| Finding | State | Why |
|---|---|---|
| B-01 | Fixed | `finish` recognises its own saved result (`isSaved`), and `discardResults` asks the database before it deletes. `lost-answer.spec.ts` covers it |
| M-01 | Fixed | `result-file.ts` opens with `O_NOFOLLOW`, checks an ordinary file and its size on the handle, and storage reads from that handle. Tests include a link made in the real container |
| M-02 | Fixed | The client waits 150 s, `MaxScanTime` is 120 s. Silence while `PING` answers now costs an attempt |
| M-03 | Fixed | `last_claimed_at` is set at claim time and used for the order. Tests cover failing, postponed and removed files |
| N-01 | Fixed | A saved result deletes the results of earlier attempts |
| N-02 | Fixed | `erased_owner` keeps a hash for 10 minutes and is checked under the same lock |
| N-03 | Fixed | `hasUpload` has a 3 s limit; answers wait at most 2 s for object deletion |
| N-04 | Fixed | One log line with ID and reason for each file the sweep ends |
| N-05 | Fixed | The port is bound before cleaning and before the workers start |
| N-06 | Fixed | The database steps run before `storage.prepare()` |
| N-07 | Fixed | The test uses exactly 10001×10000 |

## New finding

### N-08 (minor): a reused attempt number can let one instance delete another's saved results

- **Where:** `application/jobs.ts`, `judge` (postpone) before `discardResults` in `run`; `infrastructure/postgres-job-store.ts`, `postpone`.
- **Defect:** on shutdown or outage the job is released and its attempt is given back first. Only then are the objects under `<mediaId>/<attempt>/` checked and deleted. The next claim uses the same number and therefore the same keys. The order was already there in round 1 and I missed it; the check added for B-01 makes the window much smaller but does not close it.
- **Scenario:** instance A shuts down after storing results, releases the job, and asks the database, which shows no saved result. Instance B claims the same attempt number, stores and finishes before A's delete runs. A then deletes the objects of a `READY` file. After an outage the 30 s delay makes this less likely still.
- **Confidence:** high for the order in code, low likelihood. It needs two instances and a deletion slower than a whole conversion. Not reproduced.
- **Fix:** delete the results before releasing the job, or build the key from something never reused, such as the lease token. The comment "Attempts of a file have different keys" in the job store is not true for a returned attempt. Fix this before running more than one instance.

## Checked, no defect

- The result handle closes after no read, a partial read and a full read, so an upload that ends early does not hang `S3Storage.store` on `close()`. Run with the real `openResult`, without S3.
- `0001_media_review.sql` only adds a column and a table.
- The `media-service` lists in `ARCHITECTURE.md` and spec 3.3 are identical and include `last_claimed_at` and `erased_owner`.
- No assertion was weakened in the changed tests.

## Coverage gaps of round 1

| AC | State |
|---|---|
| AC-04 | Closed: API `media.spec.ts`, bad requests through the gateway |
| AC-06 | Closed: the earlier ticket is now sent and completed after the change |
| AC-26, AC-35, AC-39, AC-42, AC-44, AC-46, AC-47, AC-59, AC-NFR-04 | Closed with the findings they pointed to |
| AC-30 | Closed: the number of emails is compared before and after |
| AC-55 | Closed: unsigned write and delete are tried on both buckets |
| AC-NFR-01 | `tests/perf/media-reads.mjs` exists and was read. S6 reports a worst p95 of 49 ms against 500 ms; not run here |

## Open for the human

- **AC-03 (`bucket` field) and AC-64 (integration half):** the wording issues from round 1 are unchanged.
- **Host disk:** a decoder that was taken over can still fill the disk with many files, because the size limit is per file. S6 names it as an open risk. Decide before public launch.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-media` | Exit 0, criteria intact |
| `pnpm test:unit` in media-service | Exit 0, 15 files, 149 tests |
| `pnpm typecheck` in media-service | Exit 0 |
| `eslint services/media-service` | Exit 0 |
| Integration, contract, API, e2e, perf, build, upgrade | Not run (stack in use) |

No defect class recurred, so there is no SKILL-IMPROVEMENT.

**PASS, 0 blockers.**

---

# Round 3

**Verdict: PASS.** 0 blockers, 0 major, 3 new minor. Nothing here blocks the hand-off.

Scope: only the files changed after round 2: `application/jobs.ts`, `application/work-folder.ts`, `infrastructure/output-limit.ts`, `infrastructure/container-tools.ts`, `start.ts`, their unit specs, `attempts.spec.ts`, and the last test of `isolation.spec.ts`.

## State of the claimed fixes

| Item | State | Why |
|---|---|---|
| N-08 | Fixed | `judge` deletes the results before `postpone`, on shutdown, outage and failure. `Discard.results` waits for the deletion to end, also when storage is slow (run with a stand-in of 4 s). The shutdown order has no test, see N-11 |
| SEC-1, locked folder stops the start | Fixed | `removeFolder` unlocks and tries again; a failed removal is logged and the start goes on. The unit tests cover locked folders and a link |
| SEC-3, whole output | Fixed as far as described | The watcher looks every 500 ms. A fast writer can pass the limit for a moment, as the triage text says |
| A job ended before its container was gone | Fixed for one stop reason | Confirmed with a stand-in for the Docker client. Two reasons can still overlap, see N-09 |

## New findings

| ID | Where | Defect and scenario | Suggested fix |
|---|---|---|---|
| N-09 minor | `infrastructure/container-tools.ts:86,119` | `stop` overwrites `stopping`. If a second reason (time limit, watcher, shutdown) comes after the first removal started but before the running tool has ended, the second `docker rm` returns at once and replaces the promise of the first. The job then ends while the container still runs, and its folder is removed under it. Files of the upload can stay until the next start; the failure is logged. Reproduced with a stand-in whose tool ends 1 s after the removal starts: the job ended at 1.3 s, the container at 3.3 s. Not tried with real Docker; low likelihood | Remember only the first removal, or chain them: `stopping = stopping.then(remove)` |
| N-10 minor | `infrastructure/container-tools.ts:84,97` | The result of `docker rm` is ignored, and `isTooMuch` stops the watcher from trying again. If that one removal fails or takes over 30 s, a decoder that was taken over can go on filling the disk until the time limit of the file. High confidence from code, not run; it needs a hijacked decoder and a Docker failure together | Let the watcher try again while the container is still there and no removal is running |
| N-11 minor | `application/attempts.spec.ts`, last test | The order "delete, then release" is tested for an outage and a failure, but not for a shutdown. That branch of `judge` has its own code and is the riskiest one, because the job is free again at once. Swapping its two lines would fail no unit test, and I found no integration test for it | Add a case that calls `jobs.stop()` during the conversion and expects `['delete', 'postpone']` |

## What was asked for

- **A normal conversion stopped by mistake:** not found. A photo job writes 2 files. A video job writes 2, and 300 s at the 8 Mbit/s cap is about 300 MB, against 10 files and 1 GiB. Temporary frames go to `/tmp` in the container. One remaining case: any error while reading the folder counts as "over the limit", so a passing host error costs one of three attempts. That is a safe choice.
- **Watcher, time limit, shutdown and removal:** N-09 and N-10. A check still running when the job ends can only cause one more harmless removal.
- **Links in the unlock walk:** a link is not entered, and a test shows it. Swapping a folder for a link during the walk needs a container that is still writing, so only after N-09 or a failed removal of old containers at start. The effect would be a changed mode on a folder of the same user, not deleted content.
- **Unhandled rejections:** none found. The removal and the check catch their errors, and a failed job is caught by the background loop.
- **Timers:** the time limit, the watcher and the abort listener are all cleared in `finally`.

## Open for the human

Unchanged from round 2: the wording of AC-03 (`bucket` field) and AC-64 (integration half). The host disk risk is now smaller, but a hard limit still needs the production adapter.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-media`, from the repository root | Exit 0, criteria intact |
| `pnpm test:unit` in media-service | Exit 0, 17 files, 159 tests |
| `pnpm typecheck` in media-service | Exit 0 |
| `eslint services/media-service` | Exit 0 |
| Stand-in runs for `Discard.results` and `ContainerTools.use` | Exit 0; no container used |
| Integration, contract, API, e2e, perf, build | Not run (stack in use). The last test of `isolation.spec.ts` was read only |

No defect class recurred, so there is no SKILL-IMPROVEMENT.

**PASS, 0 blockers.**
