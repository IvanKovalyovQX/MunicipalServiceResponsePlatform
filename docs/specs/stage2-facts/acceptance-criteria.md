# Acceptance criteria: stage2-facts (slice 11a-1)

Locked once the human approves. Priority: P1 blocks release, P2, P3. All criteria are service behaviour, checked without a screen. "D-" and section numbers refer to `spec.md`. [reference-dataset.md](reference-dataset.md) is part of AC-01 and is approved with these criteria.

## Test conditions

- The local test environment with default settings unless a criterion says otherwise; each service and container can be started, stopped and suspended on its own.
- "Facts" are the rows of the `analytics-service` database in the tables of spec 5.4. Tests read them; only AC-05 changes them by hand. There is no endpoint for them.
- "History complete" means that `history_state.completed_at` is set.
- City A, `Europe/Kyiv`; departments Roads and Lighting, a unit of each in districts North and South. Staff: EX-R and EX-L, executors of the units used; PA-A, portal admin. Resident R1 with a confirmed address.

## Criteria

**AC-01** (P1) ← ANL-08, ANL-07, D-02, D-05, D-11, D-13, D-14
- Given an empty `analytics-service` database and the 88 events of the reference dataset
- When they are put on `analytics.complaints` in the order of the dataset, section 2; and, on a second empty database, in the reverse order followed by every event once more
- Then in both cases, once the queue is empty, the facts equal section 3 of the dataset exactly (27 complaints, 16 closings, 5 rejections, no other complaint or closing row), and `analytics.complaints.dlq` is empty.

**AC-02** (P1) ← ANL-08, D-02, D-05, D-13
- Given all services running
- When R1 submits X (North, a Roads category) and EX-R takes it, returns it to the queue, takes it again; PA-A transfers it to a Lighting category; EX-L takes it and closes it with one photo; R1 reopens it; PA-A rejects it with the reason "Spam". And R1 submits Y in a category without a route; PA-A configures the route to Roads and sends Y on. And the deadline of R1's complaint Z (Roads, North) is moved into the past
- Then within 5 minutes of each action it is in the facts, so that all eight kinds of complaint event have been applied. X has first unit Roads North, state `REJECTED`, unit Lighting North, the version of the complaint, one closing (number 1, unit Lighting North, `reopened_at` set, `sla_started_at`, `due_at` and `closed_at` as `complaint-service` had them at the closing) and a rejection by Lighting North. Y has first unit Roads and state `OPEN`. Z is overdue. `submitted_at` of each equals `created_at` of the complaint.

**AC-03** (P1) ← ANL-08, D-08, D-11, D-12, D-16
- Given an installation of commit `8d978dc` with at least 1,200 complaint events in `complaint-service`, among them a closed complaint, an unrouted open one, one closed and reopened, and complaint M with `created_at` `2026-01-31T21:59:59.999Z` whose `complaint.created.v1` row has `occurred_at` `2026-01-31T22:00:00.004Z`; and `analytics-service` not yet installed
- When `complaint-service` is upgraded, `analytics-service` is started, and while it reads the history an open complaint W is taken and closed and a new complaint N is submitted
- Then there is exactly one fact row for every complaint of `complaint-service`, the closings equal its closings, W is `CLOSED` with one closing, N is there, M has `submitted_at` `2026-01-31T21:59:59.999Z`, and history is complete.

**AC-04** (P2) ← D-08
- Given earlier complaints and `complaint-service` stopped
- When `analytics-service` is started for the first time, and `complaint-service` 2 minutes later
- Then `analytics-service` starts and answers `/health/live`, history is not complete and an error line in the log says that it could not be read; within 5 minutes of the start of `complaint-service`, without a restart, the facts hold the earlier complaints and history is complete. And when `analytics-service` is killed during a first reading and started again, the same end state is reached with no row twice.

**AC-05** (P2) ← D-08, D-09
- Given complete facts, then changed by hand: the row and closings of complaint P removed, and a row of an unknown complaint Q added
- When `analytics-service` is restarted
- Then within 5 minutes P is back as before and Q is still there. When then `pnpm --filter analytics-service facts:rebuild` is run with the service running, it exits 0, the facts equal those built from the history (P there, Q gone) and history is complete. When it is run with `complaint-service` stopped, it exits with another status, says why, and changes no fact.

**AC-06** (P2) ← D-09
- Given `analytics-service` running
- When a `complaint.closed.v1` message without `resolutionNo` and with the extra field `"comment": "MARKER-4471"` is put on `analytics.complaints`, followed by a valid `complaint.created.v1` of a new complaint
- Then the first is in `analytics.complaints.dlq`, one error line of `analytics-service` names the queue and the rule that failed and does not contain `MARKER-4471`, and the second is in the facts.

**AC-07** (P1) ← invariants 4 and 5, D-15
- Given complaint events in `complaint-service`
- When `GET complaint-service /internal/events/complaints` is called without a credential, with the credentials of the gateway, `notification-service` and `catalog-service`, through `api-gateway` (with and without `/api/v1`), and with the credential of `analytics-service`
- Then only the last answers 200, and every event in it is of a type `complaint.*`; the other direct calls answer 401 and the calls through the gateway 404. The `analytics-service` credential gets 401 from every other route of `complaint-service` that asks for a credential.

**AC-08** (P2) ← SLA-02, ANL-08, D-06, D-17
- Given `COMPLAINT_OVERDUE_SECONDS` unset and an open complaint whose deadline has just passed
- When nothing else happens
- Then within 5 minutes of the deadline it is overdue in the facts. And `complaint-service` runs the job every 60 s with the variable unset; with `300` starts, runs it every 240 s and says so in one log line; with `601` does not start.

**AC-09** (P2) ← D-17, D-19, D-20
- Given (a) a computer with no `.env` and no volumes of the project; (b) an installation of commit `8d978dc` with complaints and `COMPLAINT_OVERDUE_SECONDS=300` in its `.env`
- When `pnpm env:start` is run
- Then in both, with no manual step: `analytics-service` answers `/health/ready` with 200 on port 3008, `complaint-service` starts, PostgreSQL reports `max_connections` 200; in (b) the earlier complaints are in the facts and still in `complaint-service`, and the line `COMPLAINT_OVERDUE_SECONDS=300` in `.env` is unchanged (spec 7, Q-1).

## Non-functional

**AC-NFR-01** (P1) ← NFR-06, D-18
- Given `analytics-service` stopped and 1,000 valid complaint events waiting in `analytics.complaints`
- When R1 submits a complaint and EX-R takes and closes it
- Then each request answers with the same status as with `analytics-service` running, the "received" and closing emails arrive within 2 minutes, and within 5 minutes of the start of `analytics-service` the queue is empty and the facts hold the new complaint and its closing.

**AC-NFR-02** (P1) ← ANL-07, invariant 8, D-11
- Given a complaint of R1 with the description `MARKER-4471`, closed with the comment `MARKER-CLOSE`, reopened with the reason `MARKER-REOPEN` and rejected with the comment `MARKER-REJECT`, processed by the live queue and then by a rebuild
- When the `analytics-service` database, the logs of `analytics-service` and `complaint-service`, and the messages of `analytics.complaints` and its dead-letter queue are inspected
- Then the database has only the tables and columns of spec 5.4 (and those of the migration bookkeeping); none of them, no log line and no message holds a marker, an email address, a token or the ID of a resident or staff member; no table holds a complaint number, category, object or reason.

**AC-NFR-03** (P2) ← NFR-06, D-19
- Given the connection pools of all services, `analytics-service` with at most 5
- When the automated test adds their largest sizes and 8 for a backup and compares the sum with `max_connections` of `infra/compose/docker-compose.yml`
- Then `max_connections` is 200, the sum is 118 and the test passes; it fails if the sum is above the limit.
