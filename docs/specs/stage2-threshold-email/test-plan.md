# Test plan: stage2-threshold-email (slice 11e-3)

Base `3b973ee` with slice 11e-2 in the working tree. Inputs: `spec.md`, `acceptance-criteria.md` (12), `risk.md`, the present tests. Layers: unit, contract, API (`tests/api`, Playwright), Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`), no browser journey, no browser tester, no CI. E2E budget 0. No suite was run for this plan; statements about the code come from reading it.

Short paths: `NS` = `services/notification-service`, `IS` = `services/identity-service`, `CS` = `services/catalog-service`, `AN` = `services/analytics-service`, `BK` = `tools/backup/src`, `API` = `tests/api/src`, `CON` = `packages/contracts/src`. `em.spec` = the new `API/threshold-emails.spec.ts`; `th.spec` = `API/analytics-thresholds.spec.ts`; `send.spec` = the new `NS/src/application/threshold-sender.spec.ts`; `text.spec` = the new `NS/src/domain/threshold-email.spec.ts`; `gw.spec` = `API/gateway-bypass.spec.ts`. New titles start with `stage2-threshold-email AC-NN` and the requirement IDs. Names of new modules are proposals.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | One email per unit and controller; repeat and second overdue add none; again after normal | api; unit for "one delivery per recipient" | The chain analytics, broker, store, mail; dedupe is a primary key that a double cannot show | `em.spec`; `send.spec` | automated |
| AC-02 | Only active controllers with a password of the city; the two reads | api; unit for the guard and the 410 answer | The recipient rule is a query of `identity-service` | `em.spec`; `IS/src/api/access.spec.ts` | automated |
| AC-03 | Subject, parts, order, link, escaping | unit; api smoke of both languages | A pure rendering | `text.spec`; `em.spec` | automated |
| AC-04 | Contact asked before every attempt: 410, new address, 404/503, catalog down | unit | Needs answers that no public action gives between two attempts | `send.spec` | automated |
| AC-05 | One recipient fails; 24 h; old event; switched-off, hidden, deleted | unit; api only for a hidden district | Test clock and a refusing mailer | `send.spec`; `em.spec` | automated |
| AC-06 | No recipient; unknown unit; names read fails once | unit; api for (a), (b) | Retry and log lines with fakes | `send.spec`; `em.spec` | automated |
| AC-07 | Who may call the three reads | api; unit for the guards | Credential, header and gateway route of the running services | `gw.spec`; `CS/src/api/access.spec.ts`; `IS/src/api/access.spec.ts` | automated |
| AC-08 | Queue, pacts, pools; complaints go on while an alert fails | contract; unit and api support | The queue and the reads are contracts | `CON/events.spec.ts`; the pacts; `AN/src/start.spec.ts`; `em.spec`; `scripts/connections.spec.mjs` | automated |
| AC-09 | Restore cancels old alerts; queue list; not damaged | unit | Statements and lists | new `BK/adapters/restored-rows.spec.ts`, `broker.spec.ts`; `BK/domain/databases.spec.ts` | automated |
| AC-10 | The new credential and the two settings | unit; api log scan | Pure readers and the env completion | `scripts/env-file.spec.mjs`; `CS/src/settings.spec.ts`; new `NS/src/config.spec.ts`; `API/log-scan.spec.ts` | automated |
| AC-11 | Help, requirements, README | unit | Text of files | `scripts/help.spec.mjs` | automated |
| AC-NFR-01 | No personal data in logs or finished rows | api; unit for the failure logs | Real log files and rows; failures only with fakes | `log-scan.spec.ts`, `em.spec`; `send.spec` | automated |

Placement: rules, texts, retries and states go to unit; one API assertion per chain or query that unit cannot prove; no behaviour is asserted twice beyond that wiring.

## 2. Unit and contract

### Unit

| Where | What |
|---|---|
| new `text.spec` | AC-03: `uk` and `en`, subject and whole plain text by `toEqual`; HTML holds the same parts in the same order (compare indexes), one link `<origin>/statistics` with no `?` or `#`, taken from a portal URL that has a path; no ID in text or HTML; a line break and a control character become a space; `<`, quotes escaped. A comma in a name stays |
| same | AC-02, AC-06: parsing of the three answers; an empty name, extra or missing field is a failed attempt, not "do not send" |
| new `send.spec` | AC-01: two staff IDs give two deliveries, `recipients` 2 written once, after the commit |
| same | AC-04, `test.each`: 410 at the second attempt after a mail failure (`CANCELLED`, no `staff_id`, the line); new address and `en` used; 404 and 503 wait; 410 while the units read fails cancels. The order of calls is asserted: contact first, at every attempt |
| same | AC-05: C2 refused, C1 sent once; the whole schedule with a set clock: 30 s, doubling to 5 min in the first hour, hourly, last at T + 24 h, `FAILED`, no `staff_id`, the line; the same for the notice; `occurredAt` 3 days old is sent; a unit with `active: false` is sent |
| same | AC-06: empty list: `EXPANDED`, `recipients` 0, no second read; unknown unit: `UNKNOWN_UNIT`, waits, nothing sent; 503 once then the unit: nothing, then one email with both names |
| same | risk N-3: contact read or units read fails, then answers: exactly one email, no second copy |
| same | One worker (two due notices: the second read starts after the first ends); database accepted-but-not-saved is not sent again |
| same | AC-NFR-01: the mailer rejects with an error that holds the address, name and staff ID; every line is compared by exact keys and holds none of them |
| new `NS/src/config.spec.ts` | AC-10: fails without `CATALOG_NOTIFICATION_TOKEN`, without `CATALOG_SERVICE_URL`; the origin of `SERVICE_PORTAL_URL` |
| new `IS/src/api/access.spec.ts` | AC-07: the guard over the two new handlers (form of the `CS` spec): only the notification token. AC-02: if the design has a pure "may get it" rule, its table |
| `CS/src/api/access.spec.ts` | AC-07: the notification token opens `allUnits` only; the other callers as before |
| `CS/src/settings.spec.ts` | AC-10: six callers, 15 pairs, the message of spec 5.4 by exact text |
| new `AN/src/start.spec.ts` | AC-08: with `vi.mock` of `@msrp/service-kit/events` and `./app.ts`, the relay gets `queues: [NOTIFICATION_THRESHOLDS_QUEUE]`. The only proof: in the running stack `notification-service` declares the same queue |
| new `BK/adapters/restored-rows.spec.ts` | AC-09: a recording client: deliveries first, by the age of the notice, `staff_id = NULL`; then notices; `PENDING` only; `< R − 24 h`; returned number is the sum of all five statements; one transaction |
| new `BK/adapters/broker.spec.ts` | AC-09: `amqplib` mocked; the names asked are those of **every** `*_QUEUE` export of the contracts, with `.dlq` |
| `BK/domain/databases.spec.ts` | AC-09: `OWN_TABLES.notification` stays `['public.delivery']` |
| `scripts/env-file.spec.mjs` | AC-10: a file without the line gets exactly one, at least 32 characters, different from the five |
| `scripts/help.spec.mjs` | AC-11: both paragraphs by exact text, the old sentence gone, head unchanged; NOT-07 and ANL-05 equal spec 5.11; `README.md` holds the two texts of 5.12 (read from the files and from this spec) |

Time comes from a set `Clock`. No sleep, no `new Date()` in expectations.

### Contract

Order: `CON` first (queue, `internal.yaml`, `pnpm contracts:generate`), then consumers, then providers. `pnpm test:contract` gets the order from `turbo.json`.

1. `CON/events.spec.ts`: the ninth queue in the list; new assertion that it takes `threshold.exceeded.v1` only and its dead-letter name. The snapshot does **not** change.
2. Consumer, `NS`: `test/contract/identity.consumer.spec.ts` (list; contact 200; contact 410); new `catalog.consumer.spec.ts` (units of a city); `events.consumer.spec.ts` (new message pair, provider name `analytics-service-events`, the real receive handler).
3. Providers: `IS` notification verification with new states (list, contact, not a controller); `CS` `provider.spec.ts` gets `['notification-service', TOKENS.notification]`; `AN` `provider.spec.ts` gets a `MessageProviderPact` that builds the message with the real `addExceeded` and `outboxStore` over a recording client.
4. `turbo.json`: `notification-service#test:contract` before `catalog-service` and `analytics-service`.

The `IS` and `CS` provider tests run on their integration harness and a real database, as today. This is a contract run; no file under `test/integration` is run as a test.

## 3. Storybook

None. No screen, text of a screen or component changes.

## 4. API tests

### 4.1. Stack and fixtures

| File | Change |
|---|---|
| `tests/api/stack/env.ts` | `CATALOG_NOTIFICATION_TOKEN: 'api-tests-catalog-notification'` |
| `tests/api/playwright.config.ts` | Project `analytics-thresholds` takes `testMatch: ['analytics-thresholds.spec.ts', 'threshold-emails.spec.ts']`; the new file joins `testIgnore` of `api`. No new project, so no new serial step |
| new `API/fixtures/threshold-emails.ts` | `controller(root, cityId, locale)` = `approvedAccount` + `setFirstPassword` (no 2FA needed), remembers name and staff ID; `alertsTo`, `untilAlerts`; `publishAlert`; `notificationRows` |
| `API/fixtures/mail.ts` | `newestEmail` only: for an address of `newAddress('staff')` the search adds `!subject:"..."` for the two alert subjects |

**Counts stay exact.** An alert is selected by its two subject beginnings (`Перевищено поріг прострочення: `, `Overdue threshold exceeded: `) and counted by `untilAlerts` with `toBe`. `emailsTo` is not changed, so `expectNoEmailTo` and every resident count still see an alert that should not exist. Only staff addresses lose the two subjects from `newestEmail`, and only there. The search excludes them in the query, because the stub returns 50 emails a page.

**Why it is needed:** `email-links.spec.ts` counts 2 and 3 emails of a controller of city A, while `complaint-overdue.spec.ts` in the same project makes units of city A overdue.

**Publishing.** `publishAlert` sends to the default exchange with `routing_key: 'notification.thresholds'` and asserts `routed: true`. Not to `msrp.events`: a copy would reach `api-tests.threshold-events` and break `expectSent` of `th.spec`.

### 4.2. Presence before absence

"No email" is said only after one of these:

1. **Rows.** A notice is expanded and its deliveries written in one transaction. Poll `threshold_notice` for `EXPANDED`, then compare all `threshold_delivery` rows of the event. No timing is left.
2. **A later alert** of the same city has arrived (one sender, deliveries in the order of the events).
3. For a repeat: the copy is published **before** the next crossing, into the same queue, so it is consumed before the later event.

Polls of emails: 90 s, because `th.spec` AC-09 (b) stops every check for a time and may run beside. No fixed pause.

### 4.3. `em.spec` (serial, own cities only)

Data: city A, city B, city L ("lonely"), each closed in `afterAll`. In A the district is renamed to "Північний" / "North" (geo database) and the department of U to "Дороги" / "Roads" (admin route); the test waits until the units read shows both. People of A: C1 (`uk`), C2 (`en`), CB (password set, then blocked), CN (approved, no password), an executor of U and a portal admin (passwords set). One controller in B. The platform admin of the stack. Set up all people **before** the first crossing.

| Test | Steps and assertions |
|---|---|
| `AC-02` reads | With the notification credential: list of A `toEqual` `{staffIds}` holding exactly C1 and C2; contact of C1 and C2 200 with exactly `email`, `locale`; CB, CN, executor, portal admin, controller of B, platform admin, a resident ID, an unknown ID: 410; list of L `{"staffIds":[]}`; 400 for no UUID; `no-store` |
| `AC-01` `AC-02` `AC-03` | U: 4 complaints, 1 overdue (`UnitComplaints`, `apply`). C1 and C2 one alert each; subject by exact text; text holds the share line, "Поріг: 20%" / "Threshold: 20%" and the only link `url('servicePortal')/statistics`. Rows of the event: exactly 2, `SENT`. After a second unit S has crossed and arrived: CB, CN, executor, portal admin, controller of B have no alert |
| `AC-01` again | Second complaint of U overdue (no new row of U in `writtenFor`). Publish the event of U again (same `eventId`). U normal, then above again: C1 and C2 exactly 2 alerts about U; one notice per `eventId`, 2 deliveries each |
| `AC-06 (a)` | Publish E1 for city L: line `recipients` 0, notice `EXPANDED`, no delivery. Add a controller of L. Publish E2 (another unit): he gets exactly one alert, that of E2; E1 still has no delivery |
| `AC-06 (b)` `AC-08` `AC-05` | Publish an event with an unknown unit of A: deliveries `PENDING`, `UNKNOWN_UNIT`, the warn line. Then a resident of city A of the seed submits, an executor closes, `newestEmail(resident, n)` arrives, and a password-reset email arrives; the delivery still waits. Then hide the second district of A and publish an event for a unit there: C1 gets it (the units read lists an inactive unit) |
| `AC-NFR-01` | Rows of both tables as text hold no `@` and no name of staff, department or district; every delivery not `PENDING` has no `staff_id`. `notification-service.log` holds no "Дороги", "Північний", "Roads"; each "threshold email" line has only the keys of spec 4.5 |

### 4.4. `gw.spec`

| Test | Change |
|---|---|
| New: `AC-07` identity reads | Both paths: none, `guess`, gateway, complaint credential, `CATALOG_NOTIFICATION_TOKEN`, resident cookie, staff cookie: 401; own: 200. Through the gateway `/internal/...` and `/api/v1/internal/...`: 404 |
| New: `AC-07` catalog credential | Form of the structure test: units 200; structure, file limits, submission rules, public routes 401 |
| Present catalog admin test | Add the notification credential to the refused headers |
| Present "units open to two services" | Title three; the new token in the 200 list |
| Present "internal addresses are closed" | Add the two paths |

### 4.5. `log-scan.spec.ts`

`CATALOG_NOTIFICATION_TOKEN` in `serviceSecrets()`; `notification-service.log` joins `STAFFLESS`. Addresses and staff names are already searched in every log.

### 4.6. Time

Estimate, not measured: `em.spec` 60 to 90 s, in a second worker beside `th.spec` (about 60 s) and `catalog-sync`; the `gw.spec` additions a few seconds. So under a minute more. If it is more, reuse people and cities; do not drop a proof.

## 5. Present tests, pinned numbers and typed fixtures that change by design

| File | Change | In spec 5.13 |
|---|---|---|
| `th.spec` AC-02 (11e-2: "no queue is declared") | `receiversOf`, sorted, `toEqual` both queues; the comment "the service declares none yet" goes; title keeps its IDs and adds `stage2-threshold-email AC-08` | yes |
| `AN/src/start.ts` comment "Nobody receives its event yet" | Removed | no |
| `CON/events.spec.ts` queue list | Ninth queue | yes |
| `CS/src/settings.spec.ts` | 5 to 6 callers, 10 to 15 pairs, title "five different tokens" | yes |
| `CS/src/api/access.spec.ts`, `CS` `CatalogOptions` literals | Required `notification` token | yes |
| `CS/test/integration/harness.ts` `TOKENS` | New key. The contract test imports it, so it is **executed** | no |
| `scripts/env-file.spec.mjs`, `stage2-statistics-breakdown AC-07` | Set of five callers to six; present assertions stay | partly |
| `scripts/help.spec.mjs` AC-10 of `stage2-overdue-alert` | The new paragraph | yes |
| `scripts/help.spec.mjs` AC-11 of `stage2-overdue-threshold` | Still finds 6 rows; skips exactly the replaced one, names this slice | yes |
| `gw.spec`, `log-scan.spec.ts`, `env.ts` | Sections 4.1, 4.4, 4.5 | yes |
| `API/fixtures/mail.ts`, `playwright.config.ts` | Section 4.1 | no |
| `NS` integration harness | New required options; type check only, not run | yes |

**Must stay unchanged:** `ComplaintSender`, `Sender` and their unit tests; `delivery.spec.ts`, `backoff.spec.ts`, `templates.spec.ts`, `complaint-templates.spec.ts`; all present pact interactions and the event snapshot; `scripts/connections.spec.mjs`; `event-window.spec.ts`; every email count in `complaint-emails`, `complaint-events`, `resident`, `media`, `staff`, `separation`, `email-links`; the other tests of `th.spec` and `analytics-outage.spec.ts`; `apps/*`, `packages/ui`, `packages/service-kit`. Any other red test is a finding, not an edit.

## 6. May be claimed only in part

| AC | Claim only | Not shown |
|---|---|---|
| AC-01 | One instance, working broker, database and stub | Two instances; crash between send and save |
| AC-02 | The people made by the test | A change between check and send |
| AC-04 | The rule with fakes | A real role change between two attempts; row lock and transaction |
| AC-05 | Schedule with a test clock; hidden district through the real read | A real mail outage; switched-off city and deleted department against the real units read |
| AC-07 | The test stack | A real network or proxy |
| AC-08 | Declared queues; pools counted from the code | The queue kept by the broker while `notification-service` never ran; `connections.spec` counts no workers |
| AC-09 | The statements, their order and the queue list | That newer and finished rows stay, against a database; a real restore |
| AC-10 | Readers throw, env completion | A process refusing to start and printing it |
| AC-11 | Texts present | Ukrainian wording; the way to try it was not tried |
| AC-NFR-01 | The runs made | A refused recipient at a real mail server |

Also: migration on a database with data, look in mail programs, volume (risk R-7).

## 7. Deliberate breaks (P1)

Each made once by hand, seen red, reverted. No retries.

| AC | Break | Red in |
|---|---|---|
| AC-01 | A repeated `eventId` expands again (new ID per receipt) | `em.spec` "again" |
| AC-01 | Only the first recipient gets a delivery | `send.spec`; `em.spec` |
| AC-01 | A second event of the same unit is ignored (dedupe by unit) | `em.spec` "again" |
| AC-02 | Recipient query without the status, the password or the city condition (three breaks) | `em.spec` reads |
| AC-02 | Contact read by person only | `em.spec` reads (controller of B) |
| AC-04 | Contact read once at expansion; 404 or 503 treated as 410; names read before the contact | `send.spec` |
| AC-07 | The new routes marked for another caller; catalog credential admitted to `structure` | guard specs; `gw.spec` |

Once also: the new consumer not started (every email poll of `em.spec` turns red).

## 8. Narrow security pass (`risk.md`)

On the local stack only, after the gate: read and run, no new scanner.

| Point | Evidence |
|---|---|
| Both identity reads refuse every other caller; no gateway route | `gw.spec` |
| 410 cases, IDs only, `no-store`, two fields | `em.spec` reads; schemas with `additionalProperties: false` (contract) |
| Catalog credential opens the units only; equal values stop the start | `gw.spec`, `CS` specs |
| No address, ID, name, credential in logs or errors | `send.spec`, `log-scan`; review of every `log(` and `DeliveryError` in the new code, and of `describeError` for an SMTP rejection |
| No address in any table of `notification-service`; `staff_id` cleared on every end | `em.spec`, `send.spec`; once by hand: search every table of the test database for `@`; review of the SQL of the four ends |
| The email holds unit, figures, link only; names escaped | `text.spec` |

## 9. Data, regression scope and commands

Data and needs: the local test stack and mail stub; own cities with random IDs; no new external stub or flag; one new test credential. Direct SQL only on the test databases (reads of `notification_api`, one rename in `geo_api` of own districts). The test cities and accounts are removed by the next `prepare:stack`.

Regression scope: `notification`, `identity`, `catalog`, `analytics` services, `@msrp/contracts` and its importers, `backup`, `scripts/*.spec.mjs`, all pacts, the whole API suite (new mail to controllers of shared cities).

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped, `pnpm infra:up` once. Never two API runs at once.

Build loop, narrowest first:

```bash
pnpm contracts:generate
pnpm --filter @msrp/contracts test:unit
pnpm --filter notification-service test:unit
pnpm --filter identity-service --filter catalog-service --filter analytics-service --filter backup test:unit
node --test scripts/env-file.spec.mjs scripts/help.spec.mjs scripts/connections.spec.mjs
pnpm typecheck
pnpm test:contract
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-thresholds --no-deps root.setup analytics-thresholds threshold-emails
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=api --no-deps root.setup gateway-bypass email-links complaint-emails
```

Gate, once before acceptance and again only if code changed: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api`. `log-scan` counts only from the full run. A run with skipped tests is not a pass.

Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, `test:storybook` (no file of an application or `packages/ui` changes), CI.

## 10. Problems

No criterion is wholly untestable. The spec and criteria were not edited.

1. **Risk N-3 has only part of a criterion.** AC-08 covers complaint emails beside an unknown unit. No criterion says that account emails still arrive, or that with the contact or units read failing the alert arrives after recovery without a second copy (AC-06 (c) has one 503 of the units read). The plan tests both; a failed test there blocks nothing by the criteria.
2. **Risk N-2 is wider than AC-NFR-01:** "events", credentials in general and "any table" are in no criterion (AC-NFR-01 names two tables, AC-10 one credential). Covered by sections 4 and 8. **N-1 is covered** by AC-02, AC-04 and AC-07.
3. **AC-09 as written needs a database** ("newer rows and finished rows are not changed"). Unit shows the statements only.
4. **AC-02 and AC-01, "Observed by: unit":** the recipient rule is a query and the dedupe is a primary key. Only the API run proves them.
5. **AC-05, three kinds of unit:** the sender cannot tell them apart. What matters is that the units read lists them; only the hidden district is checked against the real read.
6. **AC-08, "both declare it":** the running stack cannot show the declaration of `analytics-service`; hence `AN/src/start.spec.ts`.
7. **Test condition "department Roads / Дороги":** the initial catalog has no such department ("Road service" / "Дорожня служба"). The API test renames one of its own city; unit tests use the literal.
8. **Spec 5.13 is incomplete** (the "no" and "partly" rows of section 5). Spec 5.14 suggests publishing to `msrp.events`, which would disturb `th.spec`.
9. **Mail stub limit, not verified:** Mailpit keeps 500 emails by default, shared with development. Alerts add many emails to controllers of city A when units there go overdue. If old counts fall in a full run, this is the first thing to check; raising the limit in the compose file is a change to agree, not a count to loosen.

## 11. Counts

- Primary layer per AC (12): unit 7 (AC-03, 04, 05, 06, 09, 10, 11), contract 1 (AC-08), api 4 (AC-01, 02, 07, NFR-01), storybook 0.
- Acceptance check: `ui` 0; `automated` 12.
- New tests: API 8 (6 in `em.spec`, 2 in `gw.spec`); about 30 unit tests (a `test.each` counts as one); pacts: 3 HTTP interactions for identity (or 2 more beside the present ones), 1 for catalog, 1 message; Storybook 0; integration 0.
- **E2E budget: 0.** Nothing for the Playwright agents.
