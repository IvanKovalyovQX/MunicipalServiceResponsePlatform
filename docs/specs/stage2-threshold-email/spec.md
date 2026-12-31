# Specification: stage2-threshold-email (slice 11e-3)

Stage 2, `notification-service` sends the controllers of a city an email when a unit goes above its overdue threshold. Base: commit `3b973ee` with slice 11e-2 in the working tree. Sources: `reviews/reconcile.stage2-threshold-email.md` (E-1 to E-12), `reviews/ba-business.stage2-threshold-email.md`, `reviews/ba-technical.stage2-threshold-email.md`, [the specification of slice 11e-2](../stage2-threshold-state/spec.md), `REQUIREMENTS.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`NS` is `services/notification-service`, `IS` is `services/identity-service`, `CS` is `services/catalog-service`, `AN` is `services/analytics-service`, `BK` is `tools/backup/src`. Statements about the code come from reading it; nothing was run.

**How the decisions were made.** The human said "approved implementation 11e-2 and 11e-3" before the questions of this slice existed. **E-1 to E-12 are recommendations. The human has not seen them.** They become decisions only when the human approves the criteria. Four need a yes by name there:

- **E-1 (changes access):** `notification-service` may read the controllers of a city, and the address and language of one.
- **E-2 (changes access):** `notification-service` may read the units of a city from `catalog-service`, with a new credential.
- **E-6 (changes requirements):** new wording of NOT-07 and ANL-05.
- **E-10 (changes locked criteria):** parts of earlier locked criteria are replaced.

The tier is **critical**, because rules of access and of personal data change. Both gates are explicit and the security pass is mandatory.

**Read O-1 first.** E-2 and E-7 do not fit together as recommended.

## 1. Goal and user value

A controller of a city must hear when a unit has too many overdue complaints, without opening the statistics page. Slice 11e-2 notices it and publishes one event. This slice turns the event into one email for each controller, in the controller's language. The next email about the unit comes only after its share was no longer above the threshold.

## 2. Scope

**In scope:** a queue for `threshold.exceeded.v1`; two tables and a migration in `NS`; a sender; the email in `uk` and `en`; two internal reads in `IS`; a new credential for the units read of `CS`; `AN` declares the queue; contracts and pacts; the backup tool; settings; requirements, help and documents. Code: `NS`, `IS`, `CS`, `AN` (relay only), `packages/contracts`, `BK`, `tests/api`, `scripts`, `turbo.json`, `.env.example`, `docs`.

**Out of scope:** one email for several units; a daily summary; opting out; a status screen; an email to portal or platform admins; an email for "normal again"; the time of the check in the email; editable email templates (stage 3); links with parameters; any change of a page, so no story; a new dependency or database; a change of `packages/service-kit`; a change of how complaint and account emails behave.

**Release:** 11d, 11e-1, 11e-2 and 11e-3 are released together.

## 3. Decisions

All are recommendations until the approval. `D-` is the ID in the criteria, `E-` the ID in the reconciliation.

| ID | Decision |
|---|---|
| D-01 (E-1) | **Changes access.** Two new internal reads of `IS` with the present credential of `notification-service`. The second takes person and city. It is asked before every attempt. 410 when the person is no longer entitled |
| D-02 (E-2) | **Changes access.** Names of the unit come from the present read `GET /internal/cities/{id}/units` of `CS`, with a new credential `CATALOG_NOTIFICATION_TOKEN` for this read only. While names cannot be read, the email waits |
| D-03 (E-3) | One email for each unit and controller. Many emails can come at the installation |
| D-04 (E-4) | An active controller has the role CONTROLLER of the city, is `ACTIVE` and has set a password |
| D-05 (E-5) | A city without such a controller: no email, one log line, no retry |
| D-06 (E-6) | **Changes requirements.** NOT-07 and ANL-05 name the exceptions after a restore and after a repair (5.11) |
| D-07 (E-7) | Content: department and district, share with counts, threshold, link to `/statistics`. No time of the check. See O-1 |
| D-08 (E-8) | A late event is sent whatever its age, also when the unit is normal by then. Retries last 24 h from the receipt |
| D-09 (E-9) | The present complaint pool of `NS` with one more worker and one more consumer: 10 of 10. The sum of connections stays 120 |
| D-10 (E-10) | **Changes locked criteria.** `stage2-threshold-state` AC-08 "the relay declares no queue". `stage2-overdue-threshold` AC-11 "Alerts are not sent yet.", with the sentence of `stage2-overdue-alert` that keeps it |
| D-11 (E-11) | One sentence of the help article is replaced. No opting out. One log line with the number of recipients, and a way to try it in the root `README.md` |
| D-12 (E-12) | A switched-off city, a hidden district and a deleted department: the email is sent |

## 4. Functional behavior

### 4.1. Who gets the email

Every account of staff that at the time of the attempt:

- has the role `CONTROLLER` in the city of the event,
- has the status `ACTIVE`,
- has set a password. This proves the address.

Nobody else: no blocked account, no account without a password, no executor, portal admin or platform admin, no controller of another city. Residents never.

The list of recipients is read once for an event, when `NS` handles it. Who becomes a controller later gets nothing for it. Each recipient is checked again before every attempt. Who is not entitled any more gets nothing: the delivery is cancelled. The address and language are those of the moment of the attempt.

A city without a recipient gets no email and no retry (D-05). The unit stays "reported" in `analytics-service`, so this crossing is never emailed.

### 4.2. States

| What | States |
|---|---|
| Notice (one for each event) | `PENDING` (recipients not read yet) to `EXPANDED` (also with 0 recipients), `FAILED` (24 h), `CANCELLED` (restore) |
| Delivery (one for each recipient) | `PENDING` to `SENT`, `CANCELLED` (not entitled, restore), `FAILED` (24 h) |

### 4.3. Cases

| Case | Behaviour |
|---|---|
| Unit goes above | One email for each recipient and unit |
| Unit stays above | No event, so no email (11e-2) |
| Unit was normal and goes above again | A new event, a new email |
| Two units | Two emails. No order is promised |
| The same `eventId` again | Nothing, also after the first one was finished |
| One recipient fails | Only that delivery is retried. The others are not repeated or delayed by it |
| Read of recipients, contact or names fails; mail server fails | Retry: delays double from 30 s to 5 min in the first hour, then hourly. The last attempt is 24 h after `NS` received the event. Then `FAILED` and an error line |
| 410 from `IS` for one person | Delivery cancelled, not retried |
| 401, 404, 503 or any other status | A failed attempt, retried. Never "do not send" |
| The unit is not in the answer of `CS`, or a name is empty | A failed attempt. An email never goes out with an ID or without a name |
| Event days old, unit normal again | Sent (D-08). The first attempt is always made |
| Switched-off city, hidden district, deleted department | Sent (D-12) |
| Crash between sending and saving | A second copy with the same Message-ID can be sent. Known limit of all emails |
| `NS` stopped or mail server down | Events wait in the queue or rows wait in the tables. Complaints are closed as now (NOT-07, NFR-06) |

### 4.4. The email

Plain text and HTML, laid out as the complaint emails: subject, introduction, detail lines in one paragraph, link, three closing paragraphs, signature. `{unit}` is the name that `catalog-service` gives in the recipient's language: "department, district". `{share}` is `formatShare` of `@msrp/contracts/statistics` with `overdue` and `active` of the event. `{percent}` is `thresholdPercent`.

| Part | `uk` | `en` |
|---|---|---|
| Subject | Перевищено поріг прострочення: {unit} | Overdue threshold exceeded: {unit} |
| Introduction | Частка прострочених звернень підрозділу перевищила його поріг. | The share of overdue complaints of a unit went above its threshold. |
| Line 1 | Підрозділ: {unit} | Unit: {unit} |
| Line 2 | Прострочено серед активних: {share} | Overdue among active: {share} |
| Line 3 | Поріг: {percent}% | Threshold: {percent}% |
| Link | Відкрити статистику | Open the statistics |
| Closing 1 | На сторінці показано поточний стан, тому цифри можуть відрізнятися. Щоб її побачити, увійдіть до порталу. | The page shows the present state, so the figures can differ. Sign in to the portal to see it. |
| Closing 2 | Новий лист про цей підрозділ може надійти лише після того, як частка перестане перевищувати поріг. | Another email about this unit can come only after its share is no longer above the threshold. |
| Closing 3 | Ви отримали цей лист, бо маєте роль контролера в цьому місті. | You receive this because you are a controller of this city. |
| Signature | Міські звернення | City complaints |

Example of line 2: `Прострочено серед активних: 25,0% (1 з 4)` and `Overdue among active: 25.0% (1 of 4)`.

**Link:** `<origin of SERVICE_PORTAL_URL>/statistics`, without parameters or fragment. It signs nobody in.

**Never in the email:** a complaint, its number or text, a resident, a member of staff, another recipient, an ID.

A line break or control character in a name becomes a space. HTML is escaped as in the other emails.

### 4.5. Log lines

JSON, as the other lines of `NS`. Never an address, a name, a staff ID, an answer of another service or a request path.

| Level | Message | Fields beside `eventId`, `correlationId` |
|---|---|---|
| info | `threshold email given to its recipients` | `cityId`, `recipients` (a number, 0 included). Written once, after the commit |
| info | `threshold email no longer needed, not sent` | `deliveryId` |
| warn | `threshold email not sent, will retry` | `deliveryId` (none for the notice), `attempts`, `code`, `error` |
| error | `threshold email not sent within the retry limit` | `deliveryId` (none for the notice) |
| error | `threshold email tables unavailable` | `error` only |

Codes are fixed words, such as `IDENTITY_503`, `CATALOG_401`, `CATALOG_UNAVAILABLE`, `UNKNOWN_UNIT`.

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `packages/contracts` | First: queue (5.2), `internal.yaml` (5.3, 5.4) |
| `NS/src/domain` | Pure functions: parse the three answers, render the email, texts |
| `NS/src/application` | A new sender for this family and its store port. `ComplaintSender` behaves as now and its unit tests stay unchanged |
| `NS/src/infrastructure` | Store, clients (through `getInternal`), schema |
| `NS/src/app.ts`, `config.ts` | Third consumer, the sender, three settings (5.6) |
| `IS/src` | Two routes of `InternalController`, `@Access('notification')` |
| `CS/src` | `notification` as a caller of the units read only; settings |
| `AN/src/start.ts` | The relay declares the queue |
| `BK` | 5.8 |

The new tables belong to `NS`. No service reads another service's database (invariant 5). The complaint tables are not reused: `kind` has a CHECK, `complaint_id` is required, and the backup tool and the erasure search `resident_id`.

### 5.2. Queue

```ts
export const NOTIFICATION_THRESHOLDS_QUEUE = eventQueue('notification.thresholds', [
  'threshold.exceeded.v1',
]);
```

Its dead-letter queue is `notification.thresholds.dlq`. **Both sides declare it:** the consumer of `NS`, and the relay of `AN` (`queues: [NOTIFICATION_THRESHOLDS_QUEUE]`), so that an event published while `NS` was never started waits in it. A queue of its own is needed, because a consumer sends a type that it does not know to the dead-letter queue. Receiving only saves the notice. An event of another type or with a wrong schema goes to the dead-letter queue. No new broker right. The event and its schema do not change.

### 5.3. Reads of identity-service

Caller: only the credential `IDENTITY_NOTIFICATION_TOKEN`. `Cache-Control: no-store` on both. Nothing is stored and there is no migration; the index `staff_role (city_id, role)` exists.

| Request | 200 | Other answers |
|---|---|---|
| `GET /internal/cities/{cityId}/controllers` | `{"staffIds":["<uuid>", ...]}`: the recipients of 4.1, each once, not paged | A city without one, an unknown city included: 200 `{"staffIds":[]}`. 400 not a UUID. 401 without this credential. 503 when the database cannot be read |
| `GET /internal/cities/{cityId}/controllers/{staffId}/contact` | `{"email":"...","locale":"uk"}` or `"en"` | 410 `NOT_FOUND` "Nothing to send": unknown person, blocked, no password, not a controller, or a controller of another city. 400, 401, 503 as above |

Schemas `CityControllers` and `StaffContact` with `additionalProperties: false`. api-gateway routes neither.

### 5.4. Read of catalog-service

`GET /internal/cities/{cityId}/units` stays as it is: `{"items":[{"id","districtId","name":{"uk","en"},"active"}]}`, all units, also inactive ones and of a disabled city. `name` is "department, district". The only change is a third caller. The new credential gets 401 on every other route of `CS`, the `structure` read included. `catalog-service` refuses to start when the credential is missing or equal to another one; the message is `CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN, CATALOG_MEDIA_TOKEN, CATALOG_COMPLAINT_TOKEN, CATALOG_ANALYTICS_TOKEN and CATALOG_NOTIFICATION_TOKEN must differ`. The summary in `internal.yaml` names the new caller.

### 5.5. Data, sender and connections

Migration `NS/drizzle/0002_threshold_emails.sql`, additions only. The journal gets entry 2 with a `when` above `1798156800000`, or drizzle skips it.

```sql
CREATE TABLE threshold_notice (
  event_id uuid PRIMARY KEY,
  correlation_id uuid NOT NULL,
  city_id uuid NOT NULL,
  unit_id uuid NOT NULL,
  active integer NOT NULL,
  overdue integer NOT NULL,
  threshold_percent integer NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING', 'EXPANDED', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  created_at timestamptz NOT NULL
);
CREATE INDEX threshold_notice_due ON threshold_notice (next_attempt_at) WHERE status = 'PENDING';

CREATE TABLE threshold_delivery (
  id uuid PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES threshold_notice,
  staff_id uuid,
  status text NOT NULL CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  sent_at timestamptz,
  UNIQUE (event_id, staff_id),
  CHECK ((status = 'PENDING') = (staff_id IS NOT NULL)),
  CHECK ((status = 'SENT') = (sent_at IS NOT NULL))
);
CREATE INDEX threshold_delivery_due ON threshold_delivery (next_attempt_at) WHERE status = 'PENDING';
```

`id` is the Message-ID. `staff_id` exists only while the email waits. No address, name, link or text is stored (invariant 8).

**One attempt, in this order:** past the limit, give up; read the contact (410 cancels, also when `catalog-service` is down); read the units of the city and find the unit; render; send; save. Names are read at every attempt and not cached. A row stays locked while it is handled, as in the complaint store. An email that the mail server accepted but that could not be saved is not sent again by the same process.

**Connections.** The complaint pool has now 2 + 4 workers and 2 consumers. Added: **one** worker (it reads recipients, then sends) and one consumer: 10 of 10. `scripts/connections.spec.mjs` and the sum 120 do not change. Alerts are therefore sent one after another. With a slow dependency they take longer, but they do not hold up complaint or account emails.

### 5.6. Settings and start order

| Setting of `NS` | Value |
|---|---|
| `CATALOG_SERVICE_URL` | Present in `.env.example`; new for `NS`, required |
| `CATALOG_NOTIFICATION_TOKEN` | New, `<generate>` in `.env.example`; required by `NS` and `CS` |
| `SERVICE_PORTAL_URL` | Present and already read by `NS`; its origin builds the link |

`pnpm env:start` adds the new line to an existing `.env` and changes no other line. `pnpm dev` alone does not. **Without it `catalog-service` does not start**, so there are no categories and no new complaints.

Start order: `pnpm env:start` or `pnpm db:migrate`; `identity-service` and `catalog-service`; `notification-service`; `analytics-service` last.

| Out of order | Effect |
|---|---|
| Old `IS` or `CS` with new `NS` | 404 or 401, retried for up to 24 h. Nothing is lost in a short gap |
| `analytics-service` of 11e-2 before the new `NS` | Its events are dropped, as in 11e-2 |
| New `analytics-service` before the new `NS` | Events wait in the queue |

A development system that ran 11e-2 alone needs `TRUNCATE threshold_state` once (11e-2 spec 5.10).

### 5.7. Contracts and pacts

All additive. Order: contract, consumer tests of `NS`, then the providers.

| Pact | Content |
|---|---|
| `notification-service` to `identity-service` | The list; the contact with 200; the contact with 410 |
| `notification-service` to `catalog-service` (new pair) | The units of a city |
| `notification-service` to `analytics-service` (new message pact) | `threshold.exceeded.v1`. `analytics-service` verifies it |

`turbo.json`: `notification-service#test:contract` runs before `catalog-service#test:contract` and `analytics-service#test:contract` (it already runs before `identity-service#test:contract`). The `pacts/` folder is ignored by git.

### 5.8. Backup and restore

| Where | Change |
|---|---|
| `BK/adapters/restored-rows.ts`, `cancelOldEmails` | First `threshold_delivery` whose notice is older than 24 h and that is `PENDING`: `CANCELLED`, `staff_id` null. Then such notices of `threshold_notice`. Both counts join the returned number |
| `BK/adapters/broker.ts` | The queue list gets `NOTIFICATION_THRESHOLDS_QUEUE` |
| `BK/domain/event-window.ts` | No change: `threshold.exceeded.v1` is already `EMAIL` |
| `BK/domain/databases.ts` | No change: `OWN_TABLES.notification` stays `delivery`. Adding the new tables would call a database that is only not migrated damaged |

A restore migrates before it cancels, so a backup made before this slice works.

| Restore case | Effect |
|---|---|
| Waiting alert email, received more than 24 h before | Not sent |
| Waiting alert email, newer | Sent; a few people may get one twice |
| Event of the last 24 h, sent again with the same ID | Nothing if `NS` knows the ID; else an email, maybe a second one |
| Unit went above after the backup; backup without the state; repair of the statistics database | The unit can be reported and emailed once more (D-06) |

### 5.9. Compatibility

No public API and no event changes. Older code of `NS` ignores the new tables; the queue keeps its messages until new code runs. Older `backup:restore` refuses a backup of this slice as made by newer code. Staff accounts are never deleted, so no erasure event is needed.

### 5.10. Help, shown to the platform admin

`docs/help/{uk,en}/overdue-thresholds.md`. Title, roles and place stay.

The paragraph that starts "Alerts are not sent yet." / "Сповіщення поки що не надсилаються." becomes exactly:

| `uk` | `en` |
|---|---|
| Коли частка підрозділу перевищує його поріг, контролери міста отримують лист. Наступний лист про цей підрозділ може надійти лише після того, як частка перестане перевищувати поріг. Сторінка статистики в порталі працівників показує підрозділи, що перевищили свій поріг. | When the share of a unit goes above its threshold, the controllers of the city get an email. Another email about this unit can come only after its share is no longer above the threshold. The statistics page of the staff portal shows the units above their threshold. |

Under "Змініть поріг" / "Change a threshold", the last paragraph ("Зміна діє лише для цього підрозділу. ...") gets one more sentence at its end:

| `uk` | `en` |
|---|---|
| Зміна порога також може спричинити лист. | A changed threshold can also cause an email. |

### 5.11. Requirements

`docs/app-core/REQUIREMENTS.md`, changed only after the yes to E-6.

**NOT-07**, whole text:

> **NOT-07.** An email failure does not prevent a complaint from being closed. Sending is retried, and duplicate emails are not sent. There are two exceptions. After a restore from a backup (NFR-07), an email that was waiting in the backup and is at most 24 hours old is sent, although it may have been sent before the loss; an older one is not sent. After a restore, or after the statistics database was made new, an email about a unit above its overdue threshold (NOT-04) can be sent once more, if the restored data do not show that it was reported.

**ANL-05**, last sentence:

> Another email about the unit can be sent only after its share was no longer above the threshold, with the exceptions of NOT-07.

### 5.12. Other documents

| Document | New text |
|---|---|
| Root `README.md`, "Current stage" | Replace "no email about them is sent yet" sentence with: "So far the staff portal shows the statistics of a city and the units above their overdue threshold, and the controllers of the city get an email when a unit goes above." |
| Root `README.md`, after the sentences about `pnpm env:start` | "`notification-service` has a third migration, and `catalog-service` and `notification-service` need `CATALOG_NOTIFICATION_TOKEN`: without it they do not start. Start `identity-service` and `catalog-service`, then `notification-service`, then `analytics-service`." |
| Root `README.md`, new paragraph | "To try the email about a unit above its threshold, have a controller who has set a password and a unit with an overdue complaint. In the admin panel set the threshold of the unit below its share. Within about 3 minutes the email is in the email stub (`http://localhost:8025`). If the unit was already reported, first set the threshold above its share and wait 2 minutes." |
| `ARCHITECTURE.md`, `notification-service` tables | "- `threshold_notice`: event_id, correlation_id, city_id, unit_id, active, overdue, threshold_percent, status, attempts, next_attempt_at, last_error_code, created_at. One row per event" and "- `threshold_delivery`: id (also the Message-ID), event_id, staff_id?, status, attempts, next_attempt_at, last_error_code, sent_at?. One row per recipient; `staff_id` exists only while the email waits" |
| `ARCHITECTURE.md`, internal reads | "`GET /internal/cities/{id}/units` of `catalog-service` also answers `notification-service`." and "`GET /internal/cities/{id}/controllers` and `.../controllers/{staffId}/contact` of `identity-service` answer `notification-service` only: the active controllers of a city who have set a password, and the address and language of one; 410 when the person is not one." |
| `ARCHITECTURE.md`, service calls | `notification-service`: `identity-service`, `complaint-service`, `catalog-service` |
| `ARCHITECTURE.md`, event table | `threshold.exceeded.v1`: `notification` |
| `ARCHITECTURE.md`, queues | "`notification-service` has four queues: ... and `notification.thresholds` for `threshold.exceeded.v1`. `analytics-service` declares the last one too. Before every attempt it asks `identity-service` whether the person is still an active controller of the city." |
| `TESTING.md`, contract table | `notification-service`: `identity-service`, `complaint-service`, `catalog-service` |
| `TESTING.md`, API-21 | "The threshold email is sent once to each controller until the figure returns to normal \| ANL-05, NOT-04" |
| `BACKUP.md`, "What the restore changes", end of the point about units above their threshold | "A controller can then get a second email about the unit." |
| `SLICES.md` | Status of 11e-3. The paragraph "11e-2 is not installed alone" becomes: "11d to 11e-3 are released together. At the first start every unit already above its threshold is reported, one email for each unit and controller. On a development system that ran 11e-2 alone, `TRUNCATE threshold_state` in the `analytics` database makes units be reported again." |

`docs/PROJECT-SPECIFICATION.md` is updated by `ba-spec-update` after acceptance (1, 3.16, 3.17, 6, 7, 10, 11).

### 5.13. Tests that change by design

No assertion becomes weaker.

| Place | Change |
|---|---|
| `packages/contracts/src/events.spec.ts`, list of queues | A ninth queue |
| `CS/src/settings.spec.ts`, `access.spec.ts` | Six credentials; the third caller of the units read |
| `scripts/env-file.spec.mjs` (catalog credentials) | Six different ones |
| `scripts/help.spec.mjs`, `stage2-overdue-alert` AC-10 | The new paragraph of 5.10 |
| `scripts/help.spec.mjs`, `stage2-overdue-threshold` AC-11 | It takes its sentences from the locked 11d specification. Leave out the one replaced row and name this slice |
| `tests/api/src/analytics-thresholds.spec.ts`, receivers of the event | `notification.thresholds` beside the queue of the tests |
| `NS` tests that build the app or the config | The new settings. Integration tests are only kept type-correct; they are not run |
| `tests/api/stack/env.ts`; `log-scan.spec.ts` | The new credential, also in `serviceSecrets()`. `notification-service.log` joins `STAFFLESS` |
| `tests/api/src/gateway-bypass.spec.ts` | The three reads |
| `tests/api/src/fixtures/mail.ts` | For addresses of staff `newestEmail` leaves out the two alert subjects, because tests of the same project make units of city A overdue. No count changes |
| `tests/api/playwright.config.ts` | The new file |

### 5.14. Traps for API tests

- `newestEmail` waits for exactly N emails. A controller can now get alert emails too. Count alerts by their subject, with a helper of their own. Do not loosen any present count.
- With D-04 no alert arrives before a password is set, so the set-password email is not affected.
- A check runs every 5 s. A unit may be above before the controller of a test has set a password; that event never reaches this controller. Set up the people first, then cause the crossing.
- A test that jumps the clock makes complaints of other cities overdue. Their controllers get alert emails. A test uses its own city and its own controllers.
- "No email" is proven only after a later email or log line of the same city.
- A clock that jumps more than 24 h ends waiting deliveries that had an attempt.
- Special cases can be made by publishing an event straight to the queue `notification.thresholds` through the management API (through `msrp.events` it would also reach the queue of the 11e-2 tests, whose counts would fail): a repeated `eventId`, an unknown unit, a city without a controller.
- The threshold email link needs no token: do not use `tokenIn` on it.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security | Three reads open to `notification-service` only; 401 for any other credential; nothing through api-gateway | AC-07 |
| Privacy (invariant 8, ANL-07) | No address, name or staff ID in logs of `NS` or in a finished row | AC-NFR-01 |
| Reliability (NOT-07, NFR-06) | Retries for 24 h; complaints close and other emails go while alerts fail | AC-05, AC-08 |
| Capacity | Pool of 10 fully used; sum 120 of 200 | AC-08 |
| Observability (D-11) | One line with the number of recipients; lines for retry, cancel, give up | AC-06, AC-NFR-01 |

## 7. Open items

Each needs an answer with the approval.

| ID | Item | Recommendation |
|---|---|---|
| O-1 | **E-2 and E-7 do not fit together.** The units read gives one joined name, "department, district", and one `active` flag for the whole unit. It cannot give the business texts of section 7 as written: a line "Department:", a line "District:", and a mark "(inactive)" on the part that is inactive. Splitting the name at a comma is wrong, because a name can hold a comma | Keep E-2. One line "Unit: {unit}" and no inactive mark (written in 4.4 and AC-03). The other ways: add fields to the units read (changes a schema that `identity` and `complaint` use), or let the new credential read `structure` (a second route, with thresholds) |
| O-2 | E-10 names two locked criteria. Two more are affected. `stage2-overdue-alert` AC-10 asks for its two-sentence help paragraph, which this slice replaces. And `stage1-catalog` AC-NFR-02 says "only identity's credential opens `/internal`" for the units. `complaint-service` already made this untrue; this slice adds `notification-service` | Yes: name both as replaced too. Their other parts stay |

**Known limits, accepted with E-4, E-5 and E-8.** A crossing that no controller could be told about, or that failed for 24 h, is not emailed later. An email can describe a unit that is normal again.

**The texts in `uk` should be read by a Ukrainian speaker at the approval.**

**Not verified in this slice.** The owner allows no integration test, browser journey or CI. No criterion depends on these.

| Point | What is shown | What is not verified |
|---|---|---|
| Store of `NS` | API run on a working database | Lock and transaction under failure; two instances |
| Sending twice | Unit test with doubles | A crash between sending and saving |
| Failure of one recipient; retries; 24 h | Unit tests with fakes and a test clock | A real mail server, broker or service outage |
| Restore | Unit tests of the statements and queue list with doubles | A real restore; the statements against a real database |
| Migration | API stack on an empty database | A database with data |
| Volume | - | Emails at an installation with many units above; time to send them |
| Look | Unit tests of text and HTML | Rendering in mail programs; delivery by a real provider |
| Integration tests of `NS` | Type check | Not run |

## 8. As built

Accepted on 2026-12-31. Built as specified, with these differences from the test plan:

- Unknown extra fields in the answers of `identity-service` and `catalog-service` are ignored, as for the other emails, not refused. No criterion asks for a refusal.
- `codeOf` exists a second time in `application/error-code.ts`, because `ComplaintSender` and `Sender` had to stay unchanged.
- `threshold-clients.spec.ts` was added after the code review: it proves that only a 410 to the contact read means "do not send".

Open minors: `no-store` is set on the 200 answers of the two controller reads only; the store runs with `CANCELLED` and `FAILED` in no allowed test.
