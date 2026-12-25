# Test plan: stage1-emails (slice 7a)

Base: commit `475f306`. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `docs/app-core/TESTING.md`, the existing tests. Nothing was run for this plan.

Short names: NS = `services/notification-service`, CS = `services/complaint-service`, IS = `services/identity-service`, API = `tests/api/src`.

## 1. Layer map

Every criterion appears once; a letter marks a part that needs its own layer. The layer of the criterion (used in the counts) is in the first column after the ID. "Acceptance check" `ui` means a black-box tester observes it in the mail stub (http://localhost:8025) and the browser.

| AC-ID | Criterion layer | Parts: behavior, layer, planned test | Why this layer | Acceptance check |
|---|---|---|---|---|
| AC-01 | api | a: `uk` text, HTML, one link, date across midnight in Kyiv; unit, NS `src/domain/complaint-templates.spec.ts`. b: submission through the stack gives the author one email; api, API `complaint-emails.spec.ts` | Texts and dates are pure rendering; only the stack proves the wiring of three services | `ui` |
| AC-02 | integration | a: template, link and language per role, one email per recipient, nothing for moderation or taking; integration, NS `test/integration/complaint-emails.spec.ts`. b: recipients and fields per role; integration, CS `test/integration/service/notification-recipients.spec.ts`. c: close gives three emails and a follower sees the evidence at the linked ID; api, API `complaint-emails.spec.ts` (same file, one closing test) | Recipients come from persisted state, sending from the queue and the tables | `ui` |
| AC-03 | integration | a: rejected texts, subscriber without object and number; unit, `complaint-templates.spec.ts`. b: no `object` or `number` in the subscriber's read; integration, `notification-recipients.spec.ts`. c: two emails after a real rejection; api, `complaint-emails.spec.ts`. d: the linked page for a signed-in follower: already proven by `followed-access.spec.ts` and `tests/e2e/src/followed-rejected.spec.ts`, rerun only | Content rules sit in the read and the template | `ui` |
| AC-04 | integration | Language read at send time, whole email in it (subject, lines, names, date, `lang`); integration, `complaint-emails.spec.ts` of NS: change the stub's locale between event and send | Needs a held send and a changed answer | `ui` |
| AC-05 | integration | a: unsubscribed, deleted, city off for a subscriber are cancelled, author still sent; integration, NS `test/integration/complaint-state.spec.ts`. b: the reads leave them out or answer 410; integration, `notification-recipients.spec.ts` | Needs waiting rows and a change before the send | `ui` |
| AC-06 | integration | a: a closing with an old `resolutionNo` answers 410; integration, `notification-recipients.spec.ts` (close, reopen, close). b: 410 cancels, the new closing sends once, the third sends again; integration, `complaint-state.spec.ts` | State and queue, no screen | `ui` |
| AC-07 | integration | a: mail server and broker down, events wait, then one email each; integration, NS `test/integration/complaint-retry.spec.ts` with `TcpProxy` and `FakeClock`. b: actions succeed with the broker down: existing CS `broker-outage.spec.ts`, extended to check the event is published into `notification.complaints` afterwards | Outages are controllable only below the shared API stack | `ui` (6-minute bound in wall time only at acceptance) |
| AC-08 | integration | One contact answers 503, the service restarts, the event is redelivered, the fault is removed: one email each; same `Message-ID` on a retry; two instances send each row once; `complaint-retry.spec.ts` | Per-recipient state is in the database | `ui` |
| AC-09 | integration | a: `complaint-service` hangs, 200 events wait, an account email leaves; no dead letters. b: the same with 200 waiting recipient rows (one closing for 200 followers); integration, NS `test/integration/complaint-isolation.spec.ts` | Isolation of queue, tables and workers inside one service | `ui` |
| AC-10 | acceptance-only | a: the new migration only adds, old `delivery` rows are unchanged and still sent; integration, NS `test/integration/migration.spec.ts`. b: each relay declares its new queue, so an event published before NS is upgraded waits there; integration, CS `broker-outage.spec.ts` and IS `complaint-queue.spec.ts`. c: old and new versions side by side; acceptance-only, section 7 | No automated layer can run two versions of the code | `ui` |
| AC-NFR-01 | integration | a: ID erased on SENT, CANCELLED, FAILED; deletion cancels within 1 minute; 24 h gives FAILED; no address, marker or text in any column or message; integration, NS `test/integration/complaint-erasure.spec.ts`. b: no log line of any service holds an address or marker, none of NS or CS a resident ID; api, `log-scan.spec.ts` | Tables, queues and logs are not visible to a user | `automated` |
| AC-NFR-02 | api | a: every credential and the gateway against the three reads; api, `gateway-bypass.spec.ts`. b: 410, 400, 503 and empty-list rows of spec 5.3; integration, `notification-recipients.spec.ts` and IS `test/integration/contact.spec.ts` | Real running services with real credentials | `automated` |

## 2. What the tests must contain

### 2.1 Unit
- `complaint-templates.spec.ts`: five templates x `uk`, `en` against the table of spec 4.5; date formats at 22:30Z with `Europe/Kyiv`; object with and without detail; two closing paragraphs; `<html lang>`; escaping of a quoted, tagged and URL-like object name in HTML and subject (charter 5, security pass).
- Keep complaint texts out of `texts.*.templates`: `templates.spec.ts` asserts that there are exactly eight.
- Retry schedule and the 24-hour limit from the receipt time: extend `src/domain/delivery.spec.ts` only if the complaint side has its own function.

### 2.2 Integration
- NS: extend `test/integration/harness.ts` (truncate the two new tables, publish complaint events, wait for notice and delivery rows, read the two new dead-letter queues) and `identity-stub.ts` (contact route); add `complaint-stub.ts` beside it. No second harness.
- 24-hour case: `FakeClock.advance(24 * HOUR)` with the mail server down; assert `FAILED`, `resident_id` null, one error line without a resident ID, and no email after the server returns. A second row checks 24 h minus 1 ms is still tried. Never the test clock of the shared API stack: it would expire everything.
- Also in these files, without a criterion of their own: 410 on the list cancels the notice; 404 and a timeout are retried; no recipients gives `EXPANDED` with no rows; repeated `eventId` after erasure changes nothing; database outage between send and record.
- CS `notification-recipients.spec.ts`: `Harness` and `ComplaintFixture`; role matrix AUTHOR, SUBSCRIBER, unsubscribed, deleted, unrelated x `received`, `closed`, `rejected` x city on and off; no description, comment or file in any answer.
- Start-up: CS `src/settings.spec.ts` (notification token equal to the gateway token stops the start); NS `src/entry-points.spec.ts` gets the two new variables in `run()`.

### 2.3 Contract (supports the rows above, proves no criterion alone)
- NS `test/contract/complaint.consumer.spec.ts` (new): both recipient reads, 200 and 410. Extend `identity.consumer.spec.ts` with the contact read.
- Message pacts: three complaint events and `citizen.deleted.v1` in `events.consumer.spec.ts`, under their own provider names; CS `test/contract/provider.spec.ts` gets a message provider and verifies the new HTTP pact; IS `provider.spec.ts` gets the state handlers.
- `packages/contracts`: event data snapshot must not change.

### 2.4 API
- `complaint-emails.spec.ts`, two tests with fresh residents and unique addresses: (1) submit, moderate, follow twice, take, close (AC-01, AC-02); (2) submit, moderate, follow, reject (AC-03). Assert recipients, subjects, links and absence of the markers. Do not repeat the full texts. Await with `expect.poll`.
- The stack is shared and parallel: no stopped service, mail server or clock change here.
- `gateway-bypass.spec.ts`: add the three reads.
- `log-scan.spec.ts`: add `notification_api` URL and password, both notification tokens and the staff comment marker; report a `resident ID` found in `notification-service.log` too (today only `complaint-service.log`). The new spec must `remember` its resident IDs.
- `stack/env.ts`: `COMPLAINT_NOTIFICATION_TOKEN`.
- Permission matrix: no public operation is added and `completeness.spec.ts` compares with the public document, so the matrix should not change. Confirm at build.

### 2.5 Help texts (spec 5.7, no criterion)
Extend `scripts/help.spec.mjs` (runs in `test:unit`): the two sentences of spec 5.7, exact, in `docs/help/{uk,en}/complaints-executor.md` and `complaints-portal-admin.md`, each after the named section. The `code-reviewer` checks ARCHITECTURE and TESTING by reading.

### 2.6 Test support to add
`HttpFaultProxy` (`packages/test-kit`) can hold, delay and drop, but cannot answer 503. AC-08 needs `answer(path, status)`, with one case in `http-fault-proxy.spec.ts`.

## 3. Superseded tests of AC-48 of stage1-complaints

| Test | Asserts now |
|---|---|
| API `complaint-events.spec.ts`, "AC-48 D-12: events about complaints reach no other queue, and send no email" (retitle with D-02 and NOT-01) | `complaint.created.v1`, `closed` and `rejected` are bound to `notification.complaints` and the test queue, to no other; `notification.events` and `media.events` have bindings but none for `complaint.*`; every `.dlq` is empty and there are at least six; three submissions give the resident exactly three more emails, each "received"; `nobody@example.test` as before |
| `packages/contracts/src/events.spec.ts`, "AC-48: complaint events are bound to no queue, and each queue has its own dead letters" (retitle) | Over all queues, including the two new ones, the only `complaint.*` bindings are the three of `notification.complaints`; `notification.accounts` binds only `citizen.deleted.v1`; other bindings and dead-letter names as before |

The other tests titled "AC-48" (media, identity) belong to other specifications and do not change.

## 4. E2E budget

**No new UI test.** The slice changes no screen. The link targets are existing routes: the own complaint page and the followed rejected page are covered by the existing suite (`submit-complaint`, `followed-rejected`, `resolve-complaint`), and emails are asserted by API tests. The suite is rerun unchanged. Nothing goes to the Playwright planner or generator.

## 5. Regression before acceptance

Run once on the final code, before the first acceptance round: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:integration`, `pnpm test:api`, `pnpm test:e2e`, `pnpm build`. `test:storybook` is not needed while no application or `packages/ui` file changes; if one does, run it and report the deviation from spec 2.

Watch in particular: NS account-email specs (`retry`, `dedupe`, `decision-email`, `dead-letter`, `database-outage`, `delivery-limit`, `cancelled-link`, `entry-points`), IS notice and queue specs, CS `broker-outage` and `access`, API `email-links`, `resident`, `staff`, `separation`, `media`, `complaint-deletion`, `log-scan`. No existing test was found that counts the emails of a resident who submits, apart from `complaint-events.spec.ts`. NOT-05 is covered by these, no new test.

During development run only the affected package.

## 6. Deliberate breaks

Once, after the tests are green: make the change, run the named test, see it fail for the stated reason, revert, confirm `git diff` shows no trace. Record the result in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | Send to the recipients saved at expansion, without the one-recipient read | `complaint-state` (AC-05) |
| 2 | Ignore `resolutionNo` in the reads | `notification-recipients` (AC-06) |
| 3 | Give a subscriber the author's fields | `notification-recipients` (AC-03) |
| 4 | Do not consume `citizen.deleted.v1` | `complaint-erasure` (AC-NFR-01) |
| 5 | Retry the whole event instead of one recipient | `complaint-retry` (AC-08) |
| 6 | Share the account sender's table or workers, or call `complaint-service` inside the consumer | `complaint-isolation` (AC-09) |
| 7 | Accept the gateway token on the recipients route | `gateway-bypass` (AC-NFR-02) |
| 8 | Log the full request URL of an internal read | `log-scan` (AC-NFR-01) |
| 9 | Format dates in UTC | `complaint-templates` (AC-01) |

## 7. Acceptance, specialist passes, upgrade

### 7.1 Testers
Disposable local stack with the data of the test conditions, `complaint-service` and, for the 24-hour case, `notification-service` started with their test entry points; fault proxy; a publisher for the 200 messages of AC-09 and the repeat of AC-08. Credentials from environment variables. "Nobody else" is checked against the total message count of the mail stub, so one tester per stack. If the guard hook refuses a command, report the case as not covered.

### 7.2 AC-10: old and new side by side
1. A second worktree at `475f306` with its own `.env`, empty volumes. Create Old (outbox sent), two pending staff requests, stop the mail server, request a password reset.
2. In the same infrastructure, from the new code: add the new settings (`ensure-env` keeps existing lines), run `db:migrate`, restart `identity-service` and `complaint-service` only. The old `notification-service` keeps running.
3. R1 submits New. Check it waits in `notification.complaints`.
4. Stop the old `notification-service`, start the new one, start the mail server, approve one request, reject one, close Old.
5. Check the emails of AC-10, subjects and links of step 1, every `.dlq` empty, old `delivery` rows unchanged.
6. Finish within 1 hour of step 1, the life of the reset link.

Also once: the rollback of spec 5.5 (old `notification-service` on the migrated database sends an account email and leaves complaint events waiting), and charter 4 of `risk.md`.

### 7.3 Security
Mandatory, `risk.md` R-1 to R-5: both reads and the contact read by every caller, gateway path variants, data in logs, tables, queues and dead letters, content per role, link origins, escaping in HTML and subject. Charters 1 and 3.

### 7.4 Performance, narrow (not a load test)
Script `tests/perf/complaint-emails.mjs` on a disposable stack, reusing the API fixtures: 200 residents registered and subscribed to one complaint through the API.

| Run | Action | Record and limit |
|---|---|---|
| 1 | Close; request a password reset at once | Reset email: within 30 s (AC-09), 2 minutes is the outer limit of DF-06. Time to the first and the 200th complaint email (no limit, recorded). 201 emails, no duplicate, no row left PENDING |
| 2 | The same with the reset requested midway | As run 1 |
| 3 | Close with `complaint-service` suspended, then resumed; reset meanwhile | Reset time; after resume one email per recipient |
| 4 | Close with `complaint-service` delayed 1 s per call by the fault proxy | Reset time, database connections in use, account side never refused one |

Note the machine and the worker count. The closing request itself must not get slower than without subscribers. Accessibility pass: none (`risk.md` 4).

## 8. Test data and environment

PostgreSQL, RabbitMQ, Mailpit, `NOTIFICATION_TEST_DATABASE_URL`; new setting `COMPLAINT_NOTIFICATION_TOKEN` in `.env.example` with `<generate>`. Unique `@example.test` addresses per test; markers `MARKER-4471`, `MARKER-CLOSE`, `MARKER-REJECT`; no real personal data. Time only through `FakeClock` or test entry points, no fixed pauses. Each test deletes or truncates only what its own disposable database holds.

## 9. Gaps and SPEC-ISSUEs

Not automated: AC-10c (two versions), the wall-time bounds of AC-07 (6 minutes) and of AC-01 to AC-03 (2 minutes; API tests only use a poll timeout), native review of the `uk` texts, rendering in real mail clients, a crash between sending and recording (accepted, D-5).

Settled by the orchestrator before approval: P-1 to P-3 and P-5 to P-8 are in the criteria and spec 5.6 and 6. P-4 was refused: a resident can follow any complaint that is not rejected, moderated or not (`complaint-service/src/domain/visibility.ts:17`, `complaint-reads.ts:175`).

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| P-1 | AC-09, spec 4.4 and 6, `risk.md` 5 | The 200 unknown complaints create no recipient, so nothing shows that "thousands of waiting complaint emails" do not delay account emails. The fan-out bound proposed by risk triage is in no criterion | Add to AC-09: "And with `complaint-service` running and one closing for 200 followers waiting, a password-reset email arrives within 30 seconds." |
| P-2 | AC-NFR-01, Given | The second complaint has no named follower, and R3's rows for W are already sent, so "within 1 minute no row holds R3's ID" passes trivially | "a second complaint followed by R2 and R3, closed with the mail server stopped" |
| P-3 | AC-NFR-01, Then | (1) "no row of any table" also covers `complaint-service`, which must keep the IDs. (2) The 24-hour case cannot follow "after the mail server returns and all rows are finished". (3) "no log line holds a resident ID" forbids what the accepted log scan allows for services other than `complaint-service` (stage1-complaints AC-NFR-01); whether `identity-service` logs one today was not checked | (1) "no row of any table of the `notification-service` database". (2) "and, for a third closing with the mail server still stopped, each recipient is `FAILED` without an ID after the test clock passes 24 hours". (3) "no log line of `notification-service` or `complaint-service`, none written for the three new reads, and no complaint event holds a resident ID" |
| P-4 | Test conditions | "Followed by" is only possible after moderation has shown the complaint; only AC-02 says so | "'Followed by' means PA-A has shown the complaint and those residents then follow it." |
| P-5 | AC-05, AC-09 | "R2 and R3 get none" and "the 200 send nothing" have no moment at which a tester may conclude | AC-05: "within 6 minutes of the start every row is finished; R2 and R3 got none". AC-09: "within 6 minutes of resuming every notice is finished and the mail server holds no new message" |
| P-6 | AC-NFR-02 | "complaint and media credentials" do not name values. "The reads for a deleted resident and for an unknown complaint answer 410" does not fit the recipients list, which answers 200 without a deleted resident, and the one-recipient read gives 410 only after `complaint-service` has erased them (spec 5.3) | "with the gateway credential of `complaint-service`, the credentials `complaint-service` and `media-service` use to call others"; "the one-recipient and contact reads for a deleted resident, once `complaint-service` has processed the deletion, and both recipient reads for an unknown complaint answer 410" |
| P-7 | AC-10 | An unsent outbox row of Old would be published after the upgrade and give Old a "received" email | Add to Given: "with every earlier event published" |
| P-8 | Spec 5.6, last line | "Other tests of steps 1 to 6b stay unchanged" cannot hold: the new required settings must be added to test environments and harnesses | "Other tests of steps 1 to 6b keep their assertions; their settings and fixtures may gain what the new settings require." |

## 10. Totals

| Layer | Criteria | Parts |
|---|---|---|
| unit | 0 | AC-01a, AC-03a |
| integration | 9 (AC-02 to AC-09, AC-NFR-01) | all other integration parts |
| contract | 0 | supporting only (2.3) |
| api | 2 (AC-01, AC-NFR-02) | also AC-02c, AC-03c, AC-NFR-01b |
| e2e | 0 | existing suite rerun |
| acceptance-only | 1 (AC-10) | AC-10c |
| **Total** | **12** | |

Acceptance check: `ui` 10 (AC-01 to AC-10), `automated` 2 (AC-NFR-01, AC-NFR-02). Inside `ui` criteria the tester also reads tables or dead-letter queues where the criterion says so (AC-05, AC-09, AC-10). E2E budget: 0 new tests.
