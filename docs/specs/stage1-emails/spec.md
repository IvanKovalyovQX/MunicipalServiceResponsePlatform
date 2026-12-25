# Specification: stage1-emails (slice 7a)

Stage 1, step 7, first delivery: emails to residents about their complaints. Base: commit `475f306`. Sources: `reviews/reconcile.stage1-emails.md` (GATE 1), `docs/app-core/REQUIREMENTS.md`, both BA reports, `docs/specs/stage1-moderation/spec.md` for 6b behaviour. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

## 1. Goal and user value

A resident who submitted a complaint, or follows somebody else's, learns by email that it was received, resolved or rejected, without watching the portal. The email is in the resident's language, opens the right page, and says nothing the resident may not see. Submitting, closing and rejecting never wait for email.

## 2. Scope

**In scope:** NOT-01, NOT-02, NOT-03, NOT-06 (complaint emails), NOT-07, NOT-08 in `notification-service`; two internal reads (`complaint-service`, `identity-service`); contracts, queues and an additive migration; help, ARCHITECTURE and TESTING. NOT-05 is already built: regression only.

**Out of scope:**
- NOT-04 (stage 2).
- SLA-01 to SLA-04 (slice 7b).
- Editable email templates in the admin panel (stage 3).
- The Help section in the applications (slice 8c).
- Emails about taking, release, transfer, moderation, reopening or hidden evidence (DF-02); one-click unsubscribe (Q-7); a sending history per resident (Q-6); replay of earlier events (DF-03); replay of dead-letter queues.
- Any change to an application, to the public API or to the data of an existing event.

**Release:** earlier specifications block release to residents before step 7, which is now 7a and 7b. Accepting 7a alone does not lift the block.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 | One slice over `notification-service`, `complaint-service` and `identity-service`, with two new internal reads: recipients of a complaint, address and language of a resident |
| D-02 | Q-2 | AC-48 of `stage1-complaints` is superseded by 7a. Its locked file is untouched; its two tests are adapted |
| D-03 | Q-3 | The author's link is `/my-complaints/{id}`, a subscriber's is `/complaints/{id}` |
| D-04 | Q-4 | A complaint reopened before a delayed "closed" email leaves: that email is cancelled. Each new closing sends its own |
| D-05 | Q-5 | Content: category, object, dates, result, reason from the list. The number only for the author. A subscriber of a rejected complaint gets no object. Never the description, a staff comment or files |
| D-06 | Q-6 | A recipient is stored only while the email waits, erased when it is finished, and never sent or kept after account deletion |
| D-07 | Q-7 | Subscribers are those subscribed when the event is processed, checked again before sending. One sentence says where to unsubscribe |
| D-08 | Q-8 | Two or three sentences in existing help articles, `uk` and `en` |
| D-09 | Q-9 | NOT-06 has its new wording (already in REQUIREMENTS) |
| D-10 | DF-01 | The language is the one stored in the account when the email is sent; dates are in the city's time zone |
| D-11 | DF-02 | No email about taking, transfer, moderation, reopening or hidden evidence |
| D-12 | DF-03 | No emails for events before the installation; an older complaint closed later does send one |
| D-13 | DF-04 | City switched off: the author's email is sent, a subscriber's is not |
| D-14 | DF-05 | One separate email per recipient |
| D-15 | DF-06 | In normal operation an email leaves within 2 minutes |
| D-16 | DF-07 | Complaint events get their own queue; account emails are not held up by complaint emails |
| D-17 | DF-08 | The database change in `notification-service` only adds; existing deliveries stay |
| D-18 | DF-09 | Tier Standard with a mandatory security pass, unless `risk-triage` raises it |
| D-19 | DF-10 | ARCHITECTURE and TESTING are updated with the build |

Kept from earlier steps: retries for up to 24 hours, then an error in the log (step 1, DF-26); a stable `Message-ID`; a crash between sending and recording can send a second copy; events name no resident.

## 4. Functional behavior

### 4.1. Who gets what

| Event | Template | Recipient | Link |
|---|---|---|---|
| `complaint.created.v1` | `complaint-received` | Author | `{CITIZEN_WEB_URL}/my-complaints/{id}` |
| `complaint.closed.v1` | `complaint-closed-author` | Author | the same |
| | `complaint-closed-subscriber` | Each subscriber | `{CITIZEN_WEB_URL}/complaints/{id}` |
| `complaint.rejected.v1` | `complaint-rejected-author` | Author | `/my-complaints/{id}` |
| | `complaint-rejected-subscriber` | Each subscriber | `/complaints/{id}` |

A link has no query and no fragment. It signs nobody in. The complaint ID is the only identifier in it.

### 4.2. Rules at sending time

Before every attempt, for every recipient:

| Situation | Result |
|---|---|
| Subscriber has unsubscribed | Cancelled |
| Account deleted | Cancelled; the stored resident ID is erased |
| City switched off, subscriber | Cancelled |
| City switched off, author | Sent |
| `closed` email, and the complaint is not `CLOSED` with the event's `resolutionNo` | Cancelled, for author and subscribers |
| `received` or `rejected` email, complaint changed since | Sent (both stay true) |
| None of the above | Sent in the account's present language |

Subscribers are taken when the event is processed. A resident who subscribes later gets nothing for that event. A `complaint-service` that has no author for the complaint (account deleted) sends to subscribers only.

### 4.3. State, retry, cancellation and erasure

**Per event** (`complaint_notice`): `PENDING` → `EXPANDED` (recipient rows written in the same transaction) | `CANCELLED` (410: the result no longer stands) | `FAILED` (24 h).

**Per recipient** (`complaint_delivery`): `PENDING` → `SENT` | `CANCELLED` | `FAILED`.

- One event is taken once: a repeated `eventId` changes nothing, also after the recipient IDs are erased.
- Each recipient has own attempts, next attempt time and last error code. A failure for one neither delays nor repeats another.
- Retry uses the existing schedule: delays double from 30 s to 5 minutes during the first hour, then hourly, last attempt 24 h after the event was received by `notification-service`. A first attempt is always made. After that: `FAILED` and an error in the log.
- Any answer of a read other than 200 and 410 (also 404 and a timeout), an invalid answer, or a mail server failure is a failed attempt.
- `resident_id` exists only while the row is `PENDING`. It is set to null in the same update that makes the row `SENT`, `CANCELLED` or `FAILED` (enforced by a database check).
- On `citizen.deleted.v1`, every waiting row of that resident becomes `CANCELLED` with no resident ID, within 1 minute when the broker and `notification-service` are running. A row written just after that (race with the recipients read) is cancelled at its first attempt by the 410 of `identity-service`, at most 24 h later.
- Two internal paths hold a resident ID (5.3). Services log route templates only (`service-kit` correlation log), and no query string carries a resident ID; no proxy or error may log the full URL.
- Never stored, logged or put on a queue by `notification-service`: address, name of category or object, reason, complaint number, text of an email.
- Logs carry `eventId`, `correlationId`, template, attempts and error code. No resident ID.

### 4.4. Account emails are not held up

Complaint events use their own queue, tables and sending workers. The existing `delivery` table, its workers and its queue are unchanged. The complaint side must leave database connections free for the account side. A slow or stopped `complaint-service`, or thousands of waiting complaint emails, do not delay confirmation, recovery or access-decision emails.

### 4.5. Email texts

Layout, as for existing emails: introduction; detail lines (one paragraph); link label and link; closing; application name. Plain text and HTML, `<html lang>` of the recipient's language, HTML-escaped values. Application name: `uk` "Міські звернення", `en` "City complaints".

Values: `{number}` complaint number; `{category}` the complaint's stored category name; `{object}` the stored object title, followed by ", " and the detail when there is one; `{submitted}`, `{resolved}`, `{rejected}` long dates in the city's time zone (`uk-UA`: "25 грудня 2026 р.", `en-GB`: "25 December 2026"); `{reason}` the stored name of the rejection reason. All in the recipient's language.

#### `complaint-received` (author)

| | `uk` | `en` |
|---|---|---|
| Subject | Ваше звернення № {number} отримано | Your complaint No. {number} was received |
| Introduction | Ми отримали ваше звернення. | We have received your complaint. |
| Details | Номер звернення: {number}<br>Категорія: {category}<br>Об’єкт: {object}<br>Подано: {submitted} | Complaint number: {number}<br>Category: {category}<br>Object: {object}<br>Submitted: {submitted} |
| Link label | Відкрити ваше звернення | Open your complaint |
| Closing | Ми повідомимо вам про результат листом. | We will email you about the outcome. |

#### `complaint-closed-author`

| | `uk` | `en` |
|---|---|---|
| Subject | Ваше звернення № {number} вирішено | Your complaint No. {number} was resolved |
| Introduction | Ваше звернення вирішено. | Your complaint has been resolved. |
| Details | Номер звернення: {number}<br>Категорія: {category}<br>Об’єкт: {object}<br>Подано: {submitted}<br>Вирішено: {resolved} | Complaint number: {number}<br>Category: {category}<br>Object: {object}<br>Submitted: {submitted}<br>Resolved: {resolved} |
| Link label | Переглянути результат і докази виконання | View the result and the evidence |
| Closing | Повна відповідь є на сторінці звернення. | The full answer is on the complaint page. |

#### `complaint-closed-subscriber`

| | `uk` | `en` |
|---|---|---|
| Subject | Звернення, за яким ви стежите, вирішено | A complaint you follow was resolved |
| Introduction | Звернення, за яким ви стежите, вирішено. | A complaint you follow has been resolved. |
| Details | Категорія: {category}<br>Об’єкт: {object}<br>Подано: {submitted}<br>Вирішено: {resolved} | Category: {category}<br>Object: {object}<br>Submitted: {submitted}<br>Resolved: {resolved} |
| Link label | Переглянути результат і докази виконання | View the result and the evidence |
| Closing | Ви отримали цей лист, бо стежите за цим зверненням. Припинити це можна на сторінці звернення. | You receive this because you follow this complaint. You can stop on its page. |

#### `complaint-rejected-author`

| | `uk` | `en` |
|---|---|---|
| Subject | Ваше звернення № {number} відхилено | Your complaint No. {number} was rejected |
| Introduction | Ваше звернення відхилено. | Your complaint has been rejected. |
| Details | Номер звернення: {number}<br>Категорія: {category}<br>Об’єкт: {object}<br>Подано: {submitted}<br>Відхилено: {rejected}<br>Причина: {reason} | Complaint number: {number}<br>Category: {category}<br>Object: {object}<br>Submitted: {submitted}<br>Rejected: {rejected}<br>Reason: {reason} |
| Link label | Відкрити ваше звернення | Open your complaint |
| Closing | Повна відповідь є на сторінці звернення. | The full answer is on the complaint page. |

#### `complaint-rejected-subscriber`

| | `uk` | `en` |
|---|---|---|
| Subject | Звернення, за яким ви стежите, відхилено | A complaint you follow was rejected |
| Introduction | Звернення, за яким ви стежите, відхилено. | A complaint you follow has been rejected. |
| Details | Категорія: {category}<br>Подано: {submitted}<br>Відхилено: {rejected}<br>Причина: {reason} | Category: {category}<br>Submitted: {submitted}<br>Rejected: {rejected}<br>Reason: {reason} |
| Link label | Відкрити сторінку звернення | Open the complaint page |
| Closing | Щоб побачити сторінку, увійдіть.<br><br>Ви отримали цей лист, бо стежите за цим зверненням. Припинити це можна на сторінці звернення. | Sign in to see the page.<br><br>You receive this because you follow this complaint. You can stop on its page. |

(Two closing paragraphs in the last table.) The `uk` texts have not been checked by a native reader.

### 4.6. Errors and permissions

Staff see nothing about emails; closing and rejection answer as before. No public or staff endpoint is added. The only new access is for the `notification-service` credential (5.3).

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `notification-service` | Two new consumers; `complaint_notice` and `complaint_delivery` with their store and sender; a client of `complaint-service`; the resident contact read; five templates in two languages; settings `COMPLAINT_SERVICE_URL`, `COMPLAINT_NOTIFICATION_TOKEN` |
| `complaint-service` | Access kind `notification`; the recipients reads; setting `COMPLAINT_NOTIFICATION_TOKEN` (start fails if it equals the gateway token); the outbox relay declares `notification.complaints` |
| `identity-service` | The contact read (access `notification`); the outbox relay declares `notification.accounts` |
| `packages/contracts` | `openapi/internal.yaml`, queue definitions in `events.ts`, a type for complaint templates that is separate from `EmailTemplate` (identity's `Record<EmailTemplate, …>` stays as it is) |
| Environment and tests | `.env.example`, `scripts/env-file.*`, the API stack, the permission matrix, `gateway-bypass.spec.ts`, the secrets list of `log-scan.spec.ts` |

No application changes. No schema change in `complaint-service` or `identity-service`. Each service reads only its own database. Events keep their data.

Alternative not taken (BA default D-1): `complaint-service` publishing one event per recipient. It adds work to the closing transaction and an event with a resident in it.

### 5.2. Flow

1. Consume the event, save one `complaint_notice` row, acknowledge.
2. When due: read the recipients; write the recipient rows and mark the notice `EXPANDED` in one transaction.
3. For each due recipient row: read the recipient at `complaint-service` (still a recipient? content), then the contact at `identity-service`, render, send, record.

### 5.3. Internal reads

All use `x-msrp-service-token`, are never routed by `api-gateway`, pass the correlation ID, follow no redirect and are never logged with their body.

| Operation | Caller | 200 |
|---|---|---|
| `GET complaint-service /internal/complaints/{id}/recipients?event=received\|closed\|rejected[&resolutionNo=n]` | `notification-service` only | `{ recipients: [{ residentId, role: AUTHOR \| SUBSCRIBER }] }`, not paged. `received`: the author only. `resolutionNo` is required for `closed` and refused otherwise |
| `GET complaint-service /internal/complaints/{id}/recipients/{residentId}?event=…[&resolutionNo=n]` | `notification-service` only | `{ role, category, submittedAt, timeZone, object?, number?, closedAt?, rejectedAt?, reason? }`; names as `{uk, en}`. `number` only for `AUTHOR`; `object` absent for a subscriber of a rejected one; never description, comment or files |
| `GET identity-service /internal/residents/{id}/contact` | `notification-service` only | `{ email, locale }` |

| Case | Recipients list | One recipient | Contact |
|---|---|---|---|
| Unknown complaint | 410 | 410 | n/a |
| Closing no longer stands, or status does not match the event | 410 | 410 | n/a |
| Unknown resident | n/a | 410 | 410 |
| Deleted resident (also before `complaint-service` or `identity-service` has told anybody) | left out | 410 once `complaint-service` has erased them | 410 |
| Unsubscribed resident | left out | 410 | 200: `identity-service` knows nothing about subscriptions |
| City switched off | author only | author 200, subscriber 410 | 200 |
| No recipient at all | 200, empty list | n/a | n/a |
| No or wrong credential (also the gateway, `complaint` or media credential) | 401 | 401 | 401 |
| Invalid ID or query | 400 | 400 | 400 |
| Database not available | 503 | 503 | 503 |

410 means "do not send". 404 is left to mean a wrong address and is retried. "Status does not match" for `received` never applies; for `rejected` the complaint must be `REJECTED`.

### 5.4. Data and migration

One new migration in `notification-service`, additions only:

```sql
CREATE TABLE complaint_notice (
  event_id uuid PRIMARY KEY, correlation_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('received', 'closed', 'rejected')),
  complaint_id uuid NOT NULL, resolution_no integer,
  status text NOT NULL CHECK (status IN ('PENDING', 'EXPANDED', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL,
  last_error_code text, created_at timestamptz NOT NULL
);
CREATE TABLE complaint_delivery (
  id uuid PRIMARY KEY,  -- also the Message-ID
  event_id uuid NOT NULL REFERENCES complaint_notice,
  resident_id uuid,
  status text NOT NULL CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL,
  last_error_code text, sent_at timestamptz,
  UNIQUE (event_id, resident_id),
  CHECK ((status = 'PENDING') = (resident_id IS NOT NULL)),
  CHECK ((status = 'SENT') = (sent_at IS NOT NULL))
);
```

with indexes for the due rows and for `resident_id`. The role is not stored: the one-recipient read gives it. `delivery` and its rows are not touched. A separate table also keeps a rolled-back service from reading rows it does not understand (the old sender would cancel them).

### 5.5. Queues and rollout order

| Queue (quorum, own `.dlq`) | Bindings | Also declared by the relay of |
|---|---|---|
| `notification.complaints` | `complaint.created.v1`, `complaint.closed.v1`, `complaint.rejected.v1` | `complaint-service` |
| `notification.accounts` | `citizen.deleted.v1` | `identity-service` |
| `notification.events` | unchanged | unchanged |

`notification.events` must not get the new types: the present consumer dead-letters what it does not know, and nothing replays that queue.

Order: (1) settings and the `notification-service` migration; (2) `identity-service`; (3) `complaint-service`; (4) `notification-service`. Events published between 3 and 4 wait in the new queues. Another order loses nothing either: a missing read answers 404 and is retried. Rollback of `notification-service`: the old version ignores the new tables and queues, account emails work, complaint events wait.

### 5.6. Superseded criterion

**AC-48 of `stage1-complaints` ("no `complaint.*` event is bound to `notification.events` or `media.events`, … and no email is sent") is superseded by 7a (D-02).** Its file is not edited. Two tests change:

| Test | New assertion |
|---|---|
| `tests/api/src/complaint-events.spec.ts` | `created`, `closed` and `rejected` are bound to `notification.complaints` (and the test queue) and to no other service queue; `notification.events` and `media.events` have no `complaint.*`; no dead letters; each of the three submissions gives one "received" email. `nobody@example.test` check as before |
| `packages/contracts/src/events.spec.ts`, test "AC-48" | The only `complaint.*` bindings are those of `notification.complaints`; the list of queues includes the two new ones; the other bindings and dead-letter names as before |

Other tests of steps 1 to 6b keep their assertions and pass; their settings and fixtures may gain what the new settings require.

### 5.7. Contracts and documents

- Contract tests: HTTP pacts of `notification-service` with `complaint-service` (new) and `identity-service` (contact added); message pacts for the three complaint events and `citizen.deleted.v1`.
- ARCHITECTURE: the diagram of section 3 (notification calls complaint and identity), section 5 (the two tables), section 9 (`notification` consumes `citizen.deleted.v1`; its queues; how recipients are found).
- TESTING section 3: `complaint-service` as provider for `notification-service`.
- Help, `uk` and `en` (D-08):
  - `complaints-executor.md`, after the table of actions. `en`: "When you mark a complaint as resolved or reject it, its author and the residents who follow it get an email. Your comment is not in the email; the author reads it on the complaint page." For a resolution the comment is optional. `uk`: "Коли ви позначаєте звернення вирішеним або відхиляєте його, автор і мешканці, які за ним стежать, отримують лист. Вашого коментаря в листі немає: автор читає його на сторінці звернення."
  - `complaints-portal-admin.md`, after "Other actions". `en`: "When you reject a complaint, its author and the residents who follow it get an email with the reason from the list. Your comment is not in the email. While your city is switched off, followers get no emails." `uk`: "Коли ви відхиляєте звернення, автор і мешканці, які за ним стежать, отримують лист із причиною зі списку. Вашого коментаря в листі немає. Поки місто вимкнено, ті, хто стежить, листів не отримують."

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Timeliness | Email in the mail server within 2 minutes of the action, all services up, up to 3 recipients | AC-01 to AC-03 |
| Reliability (NFR-06, NOT-07) | Actions succeed with mail, broker or `notification-service` down; after recovery one email per recipient within 6 minutes for an outage of up to 5 minutes | AC-07, AC-08 |
| Isolation | An account email arrives within 30 s while `complaint-service` hangs and 200 complaint events wait, and while the emails of one closing for 200 followers wait | AC-09 |
| Privacy | No address, text, reason or resident in events, logs; no resident ID in finished rows | AC-NFR-01 |
| Security | New reads refuse every caller but `notification-service` | AC-NFR-02 |

Security note: the credential of `notification-service` can now resolve any resident ID to an address, and a complaint to its recipients. This is accepted by D-01; a security pass is required (D-18).

Accepted limits: the number of subscribers, and so of emails per closing, is unlimited (look at it in slice 9); "received" can arrive after "closed" following an outage; an address refused for good is retried for 24 h.

## 7. Open items

None.

## 8. As built

Accepted by the human on 2026-12-26 after one review round and one acceptance round. Built as specified; no criterion was changed.

- `notification-service` runs 2 workers for events and 4 for complaint emails beside the 4 for account emails, on a database pool of their own, so it can hold up to 20 connections.
- The number of an event's resolution has no upper limit in the event contract (SEC-M1 in the backlog).
- When an email is given up after the service was down for the whole 24 hours, the log line lacks the attempts and the last code that 4.3 asks for (CR-M2).
- Measured on one laptop with 200 followers: a password reset arrived in about 1 second, the last complaint email within 3 seconds, or 55 seconds with `complaint-service` 1 second slower per call.
- Open remarks: `reviews/backlog.stage1-emails.md`. Tests per criterion: `traceability.md`.
