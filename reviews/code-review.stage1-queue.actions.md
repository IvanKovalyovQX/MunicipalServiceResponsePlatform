# Code review: stage1-queue, delivery 6a, part A, writing side (round 1)

Scope: staff actions, closing and its release job, access events, account deletion, migration and their tests in `services/complaint-service`. Paths below are relative to that folder. Working tree, uncommitted.

**Verdict: PASS.** Blockers 0, major 0, minor 3.

## Findings

### CR-A1 (minor, test gap): nothing changes a complaint or an access between a successful attach and the save

- Where: `test/integration/faults/close-late-attach.spec.ts:24-28`; code under test `src/application/staff-actions.ts:156-165`.
- Defect: both AC-36 runs hold the attach **request** until the caller gives up, so the closing always ends with 502 from the attach time-out. The save step never runs. The only test in which the second check refuses after a successful attach is "S1 I2" (`close-repeats.spec.ts:75`), by version. No test delivers a block or a lost unit in that window.
- Failure scenario: a later change moves the revision or scope check out of the shared `locked()` into `check()` only. EX1 is blocked while attach is answering, the event has nothing to return or has not reached this complaint yet, and the closing by a revoked person is saved. Every present test stays green. The code is correct today.
- Confidence: high for the gap; no present defect.
- Suggested fix: use `media.holdAnswer(ATTACH)`, meanwhile (a) return the complaint as portal admin and (b) call `receiveStaff` with a block, then release the gate within 1.5 s. Expect 409 and 403, no evidence rows, the attempt kept, the file still attached.

### CR-A2 (minor): one attempt that media-service refuses stops the release job for all others

- Where: `src/application/release-evidence.ts:24-27`, with `src/infrastructure/http-media.ts:43`.
- Defect: `release` accepts only 204, so every other status becomes `OutageError`, and the job then returns. Attempts are read oldest first, so the same one comes first in every run.
- Failure scenario: media-service answers one specific release with a lasting 4xx or 500. All newer spent attempts keep their files attached: executors cannot reuse or remove them, and they never expire. No evidence is lost. I found no input that causes this today (IDs are valid, at most 30, never an empty list).
- Confidence: high for the mechanism, low that it occurs.
- Suggested fix: stop only when there was no answer; after an answer with an unexpected status, log it and go on.

### CR-A3 (minor): a reason code can be stored in the event that the event schema does not allow

- Where: `src/application/change-event.ts:20`; pattern `^[A-Z0-9_]{1,64}$` in `packages/contracts/src/events.ts`; `rejection_reason.code` in `services/catalog-service/drizzle/0000_catalog.sql:82` is unrestricted text.
- Failure scenario: a city gets the reason code `not-ours`. Rejection succeeds and is final. The relay does not validate, so the event is published, and a consumer that uses `parseEvent` sends it to the dead-letter queue. Nobody consumes complaint events yet, but the outbox rows are kept for later.
- Confidence: medium. I did not check every place that may restrict codes.
- Suggested fix: a CHECK on the column with the same pattern, at the latest when the admin panel can edit reasons (step 8).

## What was looked at hardest

| Question | Result |
|---|---|
| Closing without ready evidence | Not found. The domain requires at least one file and every file `READY`, from the attach answer; saved under the lock. A `READY` file does not go back |
| Release of evidence that a closing needs | Not found. Only spent numbers are read, in one statement with the saved files excluded; the number and the evidence rows are saved in one transaction; a request never releases |
| Record removed although files are attached | Not found. Removed only after 400, 404 or 409, and attaching is all or nothing in media-service. An earlier attempt has its own record |
| Lock order | Person, then complaint. Access events and account deletion take several complaints in ID order. No cycle found |
| Complaint left with a blocked person | Not found. A take commits before the event and is returned, or finds the newer revision and is refused. Older events are judged by `assignee_revision` |
| Repeats | Matched by complaint, person, action, version and content, under the lock, before any refusal |
| Author ID written back | Not possible: `author_id` is not in `CHANGEABLE`, and the row is read `FOR UPDATE` |
| HTTP inside a transaction | None |
| Upgrade | Additions only; old log entries without a version are never taken for a repeat |
| Personal data | Events hold IDs, codes and times; `describeError` drops messages |
| Test integrity | No skips, retries or removed checks in the diffs read. Changed expectations in `transitions.spec.ts` (every file `READY`, no transfer without a unit) follow spec 4.2 |

## AC to test traceability

Layers as in `test-plan.md`. "Can fail" is judged by reading, not by breaking the code. `S` = `test/integration/service/staff/`, `F` = `test/integration/faults/`.

| AC | Planned layer | Test found | Can fail |
|---|---|---|---|
| AC-04 (split) | unit, integration | `src/domain/transitions.spec.ts` "ROLE-05"; `S/release.spec.ts:87` | Yes |
| AC-14 | integration | `S/take.spec.ts:21` | Yes |
| AC-15 | integration | `S/races-take.spec.ts:12` | Yes |
| AC-16 | integration | `S/repeats-actions.spec.ts:33`, `:80` | Yes |
| AC-17 | integration | `S/repeats-actions.spec.ts:61` | Yes |
| AC-18 | integration | `S/release.spec.ts:23` | Yes |
| AC-19 | unit, integration | `src/domain/transitions.spec.ts` (table); `S/release.spec.ts:53` | Yes |
| AC-20 (split) | api | `S/transfer.spec.ts:29`; API test not reviewed here | Yes |
| AC-21, 23, 24, 27 | integration, unit | `S/transfer.spec.ts:62`, `:92`, `:101`, `:119` | Yes |
| AC-22 | integration | `S/transfer-refusals.spec.ts:25` | Yes |
| AC-25, 26 | integration | `S/reject.spec.ts:13`, `:41` | Yes |
| AC-28 (split) | api | `S/close-refusals.spec.ts:92`; API test not reviewed here | Yes |
| AC-29, 30 | integration | `S/close-refusals.spec.ts:25`, `:59` | Yes |
| AC-31 | integration | `F/close-repeats.spec.ts:36`, `:63`; `F/lost-commit.spec.ts` "S2" | Yes |
| AC-32 | integration | `F/close-crash.spec.ts:60` | Yes |
| AC-33, 34, 35 | integration | `F/close-release-job.spec.ts:57`, `:86`, `:129`; S4 at `:163` | Yes |
| AC-36 | integration | `F/close-late-attach.spec.ts:36`, `:50` | Yes for late delivery; see CR-A1 |
| AC-37 | integration | `F/close-outages.spec.ts:45`, `:90` | Yes |
| AC-38 (split) | api | `S/staff-access.spec.ts:34`; API test not reviewed here | Yes |
| AC-39, 40 | integration | `S/staff-access.spec.ts:67` | Yes |
| AC-41 | integration | `S/races-access.spec.ts:12`, `:28` | Yes |
| AC-42, 43 | integration | `S/staff-access-order.spec.ts:17` | Yes |
| AC-44 | integration | `S/staff-access.spec.ts:78` | Yes |
| AC-45 | integration | `S/city-off.spec.ts:23` | Yes |
| AC-46 (split) | acceptance | `S/upgrade-rows.spec.ts:22`; `pnpm env:start` left to acceptance | Yes |
| AC-47 (split) | integration | `test/integration/service/first-start.spec.ts` "AC-47 STF-06 T-6" | Yes |
| AC-64 | integration | `F/deletion-staff-actions.spec.ts:25` | Yes |
| AC-66 | integration | `S/races-transfer.spec.ts:39`, `:67` | Yes |
| AC-67 | integration | `S/save-failure-actions.spec.ts:35`, `:58` | Yes |
| AC-68 | integration | `S/comment-limits.spec.ts:30` | Yes |

No P1 criterion in this scope is without a test. No UI tests outside the E2E budget.

## Checks run

- `node .claude/hooks/guard.mjs verify stage1-queue`: criteria intact, exit 0.
- `pnpm --filter complaint-service test:unit`: exit 0.
- `test/integration/faults/close-repeats.spec.ts` alone, local test stack: 3 tests passed, exit 0.

## Not checked

- All other integration files were read, not run. No race test was checked by breaking the code.
- Not run: lint, type check, contract, API and performance tests.
- Reading side, portal, gateway, contracts, `identity-service`, `catalog-service` and the API tests, except the few lines cited. In particular, that identity-service signs revision, role and units from one snapshot is assumed.
- `media-service`: attach and release were read only to confirm that attaching is all or nothing and that release compares the exact attachment.
