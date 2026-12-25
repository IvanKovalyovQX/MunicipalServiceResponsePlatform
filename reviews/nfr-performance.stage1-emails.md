# Performance pass, narrow: stage1-emails (slice 7a), round 1

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. Minors: 4.

This is not a load test. Scope: `test-plan.md` 7.4, `risk.md` R-7, last sentence of AC-09.

## Environment

- Apple M5, 10 cores, 16 GB, macOS (Darwin 27.3.0). Disposable local API test stack (ports 4000-4099, `*_api` databases, broker space `msrp-api`).
- One `notification-service` instance: 2 notice workers and 4 email workers for complaint emails, 4 account email workers, two database pools of max 10 each. The script registers residents and subscribes followers 8 at a time.
- Noise: other testers' stacks ran on the same machine and on the same PostgreSQL and RabbitMQ containers (databases `*_acc_a`, `_b`, `_c`). Load average 2 to 3.
- Three runs, one after another: the script unchanged twice, then a copy with extra measurements. All exited 0. Ports 4000-4017 were free afterwards. No repository file was changed apart from this report.

## Results against the limits

| Limit | Result | Evidence |
|---|---|---|
| Reset email within 30 s (2 min outer) | PASS | 0.57 to 1.14 s in all runs |
| 201 emails for the closing, no duplicate, none waiting | PASS | each run: 201 rows `SENT` and no other status; 202 emails with the complaint ID (submission plus closing) |
| Closing not slower than without followers | PASS | 7 closings each: without 31-47 ms (median 41), with 200 followers 30-67 ms (median 44) |
| Account side never refused a database connection | PASS | no refusal or pool timeout in the PostgreSQL log, the stack logs of the three runs, or the `notification-service` log (captured in run 3 only) |
| Time of first and last complaint email | recorded | below |

## The script unchanged (times in ms)

| Run | Case | Close | Reset | First email | Last email | Connections, most |
|---|---|---|---|---|---|---|
| 1 | reset at once | 39 | 944 | 381 | 1646 | 10 |
| 1 | reset midway | 39 | 1140 | 660 | 1210 | 10 |
| 1 | complaint-service silent | 38 | 566 | 1633 | 2278 | 9 |
| 1 | complaint-service slow (1 s) | 45 | 1016 | 3753 | 55011 | 10 |
| 2 | reset at once | 41 | 801 | 1281 | 2568 | 10 |
| 2 | reset midway | 45 | 1096 | 658 | 1186 | 10 |
| 2 | complaint-service silent | 43 | 640 | 955 | 1505 | 9 |
| 2 | complaint-service slow (1 s) | 36 | 887 | 2772 | 53926 | 9 |

Closing without followers: 46 ms (run 1), 58 ms (run 2).

## Run 3, extra measurements

| Case | Reset, ms | `PENDING` rows at reset | When the reset email came | Last email, ms | Notification DB / server-wide connections |
|---|---|---|---|---|---|
| reset at once | 853 | 0 | 0 | 2543 | 10 / 91 |
| reset midway | 1055 | 135 | 0 | 2164 | 10 / 90 |
| slow, reset after the rows exist | 622 | 189 | 189 | 54954 | 11 / 91 |
| slow, reset later | 673 | 157 | 157 | 54633 | 10 / 87 |

The last two cases are the clearest proof for R-7 and AC-09: with more than 150 complaint emails really waiting and slow to drain, the account email left in under 1 s. `max_connections` is 100.

## Does the script measure what 7.4 asks

- **Reset while emails wait:** only partly (PERF-1).
- **Duplicates and unfinished rows:** yes. It requires exactly 201 `SENT`, no other status, and exactly 202 emails in Mailpit. It does not check that the recipients are distinct, and a duplicate arriving after the count would be missed.
- **Connection sampling:** 200 ms is enough. Short runs give only about 6 to 12 samples, but pooled connections stay open, and sampling at 25 ms gave the same peaks (10-11). What it counts is too narrow (PERF-2).

## Findings

### PERF-1 (minor): "waiting at reset" does not show that emails are waiting

- **Where:** `tests/perf/complaint-emails.mjs`, `waitingAtReset = FOLLOWERS + 1 - sent()`.
- **Reproduction:** count `complaint_delivery` rows with status `PENDING` just before `POST /auth/password/forgot`. In "reset at once" the count is 0, while the script reports 201. The rows are not created yet. By reading, the same holds for the "silent" run (the recipients read is held) and probably for the "slow" run.
- **Effect:** those runs do not show the reset overtaking waiting emails. "Midway" does have rows waiting, but they drain within about the same second as the reset. The product is not affected: run 3 shows the limit holds with rows waiting.
- **Fix:** report the real `PENDING` count, and add a case with `complaint-service` delayed and the reset requested after some emails are sent.

### PERF-2 (minor): the script cannot detect a refused connection

- **Where:** same script. It counts only the notification database, and starts `notification-service` with `stdio: 'ignore'`.
- **Effect:** the 7.4 line "account side never refused one" is not proven by the script; a pool timeout would show only as a slow or missing email.
- **Fix:** keep the service log and fail on connection errors; record the server-wide count and `max_connections` too.

### PERF-3 (minor): one baseline closing

- The script compares four closings with followers against a single one without, which is also the first closing of the run. Run 3 (7 each) found no difference beyond noise.
- **Fix:** take a few samples of each and compare medians.

### PERF-4 (minor): connection budget for deployment sizing

- `notification-service` now has two pools, so up to 20 connections per instance (observed peak 10-11).
- The server reached 87-91 of 100 during run 3. That total includes the other testers' stacks (about 50 connections after this stack stopped), so it is not a product failure.
- **Fix:** include the second pool when connections are sized (slice 9).

## Recorded, no limit

With `complaint-service` delayed 1 s per call, the closing drains at about 4 emails per second (4 email workers): 201 emails take about 54 s. A linear estimate, not measured, is about 4 to 5 minutes for 1000 followers.

## Not covered

- Load test, more than 200 followers, several closings or rejections at once, more than one `notification-service` instance.
- A rejection with followers (only closing).
- A real process suspension of `complaint-service`: the script and run 3 use a fault proxy.
- A slow or stopped mail server, and a slow `identity-service` contact read.
- The first part of AC-09 (200 unknown complaint IDs), which belongs to the integration and acceptance checks.

## Evidence

Logs and the extended copy of the script are in `/private/tmp/claude-501/s/779546237886/scratchpad/perf-own/` (`run1.log`, `run2.log`, `own.log`, `ns.log`, `emails-own.mjs`). This folder is temporary.
