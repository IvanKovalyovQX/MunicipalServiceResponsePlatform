# Specification: stage2-city-statistics (slice 11b)

Stage 2, third slice: statistics of one city in the staff portal. Base: commit `d71fb7e`. Sources: `reviews/reconcile.stage2-city-statistics.md` (D-1 to D-6, "Agreed", "Differences"), `docs/app-core/SLICES.md` "Stage 2" (S2-1 to S2-5), `REQUIREMENTS.md` 3, 8 and 11, both BA reports, [risk.md](risk.md) (N-1 to N-3). Criteria: [acceptance-criteria.md](acceptance-criteria.md). Data: [the reference dataset](../stage2-facts/reference-dataset.md), used as it is.

## 1. Goal and user value

Controllers, portal admins and the platform admin see how their city handles complaints: seven metrics for a month, quarter or year, compared with the period before, with the time up to which the figures are known to be complete. They no longer count complaints by hand, and they can tell figures that are fresh from figures that are late or partial.

## 2. Scope

**In scope:** ANL-01 (city), ANL-02, ANL-03, ANL-08, LIF-11, ROLE-01, ROLE-02. One read address in `analytics-service` and `api-gateway`; a page and menu entry in `service-portal`; contracts, texts, one icon; two small additions to `EventConsumer` in `service-kit`; a settable clock for tests.

**Out of scope:** district and department (11c), threshold (11d), alerts (11e), exports (11f, 11g), help article, pictures of the new page and the speed run (11h, D-5), charts, a total of all cities, reading by a timer, any change of the analytics database schema, of `geo-service` code, of events, of permission rules, of `admin-panel` or `citizen-web`.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-1 | human, 2026-12-30 | Update time is the moment up to which all events are known, measured as the last moment the queue was connected and empty. Warning when older than 5 minutes or unknown. No figures until the first reading of history has ended; after that figures, with a note when events were refused. Neither hides figures for ever. Average time in days and hours |
| D-2 | human | Present and earlier periods, present month first; no future ones |
| D-3 | human | A table: this period, the one before, difference. No charts. Shares with one decimal, differences in percentage points, no good or bad colours |
| D-4 | human | An open page does not refresh by itself |
| D-5 | human | Help article, pictures of the page and speed run in 11h; a one-sentence explanation of each metric on the page now. An exception to the definition of done |
| D-6 | human | `REQUIREMENTS.md` ANL-02 aligned with S2-3 (already done) |
| S2-1, S2-2 | `SLICES.md` | Threshold per unit (11d); which department counts (11c). City figures: every complaint of the city once |
| S2-3 | `SLICES.md` | Calendar month, quarter and year; an unfinished one is compared with the same number of days at the start of the period before |
| S2-4, S2-5 | `SLICES.md` | `analytics-service`; export libraries later |
| A-1 | agreed | Seven metrics of dataset 5.1. "Overdue now" is a present value, without period or comparison |
| A-2 | agreed | `service-portal` only. Controller and portal admin: own city, a `cityId` from them is 400. Platform admin chooses one city. Executor 403 and no menu entry. Guest and resident 401 |
| A-3 | agreed | Time zone from the public city list of `geo-service`, kept in memory. Never UTC |
| A-4 | agreed | Empty denominator: a dash |
| A-5 | agreed | Read on opening, on return to the window and on "Refresh" |
| A-6 | agreed | Words of the portal for states: "Resolved" / "Вирішено" |
| A-7 | agreed | A closing known only from its `reopened` event is left out of all closing metrics |
| A-8 | agreed | Pool stays 5. No migration, no index. SQL proven by API tests with the dataset sent into the queue, and a settable clock in `main.test.ts` |

**Choices made in this specification** (from the analyses, not separate rows of the reconciliation; approval of the criteria approves them): a wrong or future value in the page address shows the default (BA Q-5); the period list goes back to the period of the city's first complaint (BA Q-5); average time is rounded to the nearest hour, "less than an hour" below one (BA Q-4); differences are taken from the rounded values (BA Q-4); read time target of AC-NFR-01 (risk N-3).

## 4. Functional behavior

### 4.1. Who may read

| Caller | Answer |
|---|---|
| Guest, resident | 401 |
| Executor | 403, whatever the parameters |
| Controller, portal admin | Own city, from the assertion. Any `cityId`, also the own one, is 400. An account without a city: 403 |
| Platform admin | `cityId` required (400 without, 400 not a UUID, 404 unknown); upper case is accepted |

### 4.2. Periods

- `period` is one of `YYYY-MM`, `YYYY-Qn` (n 1 to 4), `YYYY`, years 2000 to 2099. Without it: the present month of the city.
- A period starts at 00:00 of its first day in the city's time zone and ends before 00:00 of the day after its last day.
- A period whose first day is after today (of the city) is refused. A period before the first complaint is valid: zeros and dashes.
- **Unfinished** (today is inside it): it ends now. `N` is the number of its days up to today, today included. It is compared with the first `N` days of the period of the same kind before it, each a whole day; if that period has fewer than `N` days, all of it.
- A finished period is compared with the whole period of the same kind before it.

### 4.3. Metrics (city)

For a range `[start, end)`; all from one SQL statement, so from one moment.

| Field | Rule |
|---|---|
| `submitted` | complaints of the city with `submitted_at` in the range |
| `closed` | complete closings (`sla_started_at` and `due_at` present) with `closed_at` in the range |
| `rejected` | complaints with `rejected_at` in the range |
| `onTime` | those closings with `closed_at < due_at` |
| `reopened` | those closings with `reopened_at` present, at any later time |
| `resolutionSeconds` | sum of `closed_at - sla_started_at` of those closings, rounded once to whole seconds |
| `overdueNow.active` | complaints of the city now `OPEN` or `IN_PROGRESS`; no range |
| `overdueNow.overdue` | of those, the ones with `is_overdue` |

Shares: rejected = `rejected / (closed + rejected)`; on time = `onTime / closed`; reopened = `reopened / closed`; overdue = `overdue / active`. Average = `resolutionSeconds / closed`.

### 4.4. Rounding and formats

One function for portal and later exports, in `@msrp/contracts/statistics`. All rounding is half up, computed on whole numbers.

| Value | `en` | `uk` |
|---|---|---|
| Count | `3` | `3` |
| Share, one decimal, with its numbers | `33.3% (1 of 3)` | `33,3% (1 з 3)` |
| Average, to the nearest hour, 24 h a day | `25 d 16 h`; `4 d`; `5 h` | `25 дн 16 год`; `4 дн`; `5 год` |
| Average below 3,600 s (before rounding) | `less than an hour` | `менше години` |
| Zero denominator | `—`, read by a screen reader as `no data` | `—`, `немає даних` |
| Difference of counts | `+2`, `−1` (U+2212), `0` | the same |
| Difference of shares, from the rounded shares | `+8.3 pp`, `−66.7 pp`, `0.0 pp` | `+8,3 в. п.`, `−66,7 в. п.`, `0,0 в. п.` |
| Difference of averages, from the rounded hours ("less than an hour" counts as 0) | `+20 d 4 h`, `−1 d`, `0 h` | `+20 дн 4 год`, `−1 дн`, `0 год` |
| Either side `—` | `—` | `—` |

### 4.5. Update time (N-1)

- `upToDateAt` is the moment taken just before a check that found all of: the queue is being consumed (connected), no message is being applied or waiting for a retry, and the broker reports no ready message. The in-work condition is read after the broker's answer, on the consuming channel.
- A queue's message count leaves out unacknowledged messages, so the consumer's own "in work or waiting for a retry" state is part of the check.
- Checked when consuming starts and then every 30 s or less. Kept in memory: after a start it is `null` until the first successful check.
- `isLate` = `upToDateAt` is `null`, or the answer is made more than 300 s after it. The server decides, not the browser's clock.
- Not seen: events that `complaint-service` saved but has not sent while the broker works; messages in the dead-letter queue (4.6); the overdue job can add up to 240 s for "Overdue now".

### 4.6. History (N-2)

| `history` | When | Figures |
|---|---|---|
| `PREPARING` | `last_read_at` empty: after installation, restore or during `facts:rebuild` | none (`current`, `previous`, `overdueNow`, `firstDay` are `null`) |
| `INCOMPLETE` | a reading has ended and `completed_at` is empty, **or** an event was refused since this start of the process | shown, with a note |
| `COMPLETE` | otherwise | shown |

`completed_at` stays set once set, so a later refusal cannot be seen in the stored state. Therefore the running service keeps a flag in memory: set when a message from the queue is refused (it goes to the dead-letter queue) or an event of a history reading is refused; never cleared while the process runs. After a restart it is decided again by the history reading of that start. Checked in the code: the history is every `complaint.*` row of the `outbox` of `complaint-service`, sent or not (`HistoryPage`), rows are never deleted, and both paths validate with `toComplaintEvent`, so an event that `complaint-service` sent and was refused is refused again. Limits: see section 7, Q-2.

### 4.7. City time zone

- Remembered per city. A remembered value younger than 5 minutes is used without asking.
- Otherwise `GET /api/v1/cities` of `geo-service` is read (all pages, 2 s limit in total). A city found is remembered.
- If `geo-service` does not answer, or the city is no longer in the list, the last known value is used. It is never deleted.
- Nothing known: platform admin and the list answered without that city: 404 `NOT_FOUND`; otherwise (own city, or no answer): 503 `SERVICE_UNAVAILABLE`. Never UTC, never figures.

### 4.8. Page

**Menu and address.** `Statistics` / `Статистика`, path `/statistics`, for controller, portal admin and platform admin, directly before `Help`. An executor at the address sees "No access". The page has no help link (D-5). Address: `?period=2026-Q1`, for a platform admin also `&cityId=…`; a new sign-in keeps both (`toPortalPath`). A malformed `period` or `cityId`, a `cityId` of another role, a future period (400) or an unknown city (404) is removed from the address and the default is shown.

**Choice.** `Period` / `Період`: `Month`, `Quarter`, `Year` / `Місяць`, `Квартал`, `Рік`. A second field lists the periods of that kind, newest first, from the present one back to the one of `firstDay` (only the present one if `firstDay` is `null`; a chosen older one is listed too): months as `March 2026` / `березень 2026 р.`, quarters `Q1 2026` / `1 квартал 2026`, years `2026`. Changing the kind chooses the present period of that kind. A platform admin first chooses `City` / `Місто` from the public city list; until then only `Choose a city to see its statistics.` / `Оберіть місто, щоб побачити статистику.` and no request.

**Content**, in this order:

1. Update line: `Data as of {time}` / `Дані станом на {time}`, `{time}` formatted with `formatTime` in the city's zone (`30 March 2026 at 15:00`; `30 березня 2026 р. о 15:00`). Absent when `upToDateAt` is `null`.
2. Warnings (4.9).
3. Ranges: `{from} – {to}, compared with {from} – {to}` / `{from} – {to} порівняно з {from} – {to}`, days formatted with `formatDay`.
4. Table (cards in a narrow window, `DataList`) named `Figures` / `Показники`, columns `Metric`, `Selected period`, `Period before`, `Difference` / `Показник`, `Вибраний період`, `Попередній період`, `Різниця`.
5. Separate section `Overdue now` / `Прострочені зараз` with the share and its numbers, or a dash. It has no comparison.
6. Button `Refresh` / `Оновити`.

| Metric `en` / `uk` | Explanation `en` | Explanation `uk` |
|---|---|---|
| Submitted / Подано | Complaints submitted in the period, including those rejected later. | Звернення, подані за період, разом із відхиленими пізніше. |
| Resolved / Вирішено | Each resolution in the period; a complaint resolved again counts again. | Кожне вирішення за період; повторно вирішене звернення рахується знову. |
| Rejected, % / Відхилено, % | Rejections out of all resolutions and rejections in the period. | Відхилення серед усіх вирішень і відхилень за період. |
| Average resolution time / Середній час вирішення | Average time from the start of the deadline to resolution. | Середній час від початку відліку строку до вирішення. |
| Resolved on time, % / Вирішено вчасно, % | Share of resolutions made before the deadline. | Частка вирішень, зроблених до настання строку. |
| Reopened, % / Повторно відкрито, % | Resolutions of the period reopened at any later time; this figure can still grow. | Вирішення за період, повторно відкриті будь-коли пізніше; показник ще може зрости. |
| Overdue now / Прострочені зараз | Active complaints past their deadline now; it does not depend on the period. | Активні звернення, строк яких минув; не залежить від періоду. |

### 4.9. States

| State | The page shows |
|---|---|
| Loading | `common.loading`; no figures of another city or period |
| `PREPARING` | `Statistics are being prepared. Try again later.` / `Статистика готується. Спробуйте пізніше.`, the update line and warnings, `Refresh`; no table |
| `INCOMPLETE` | Figures and the note `Some data are missing. The figures may be incomplete.` / `Частини даних бракує. Показники можуть бути неповними.` |
| Late, time known | Figures, the update line and `The figures may be out of date.` / `Дані можуть бути застарілими.` |
| Time unknown | Figures and `Update time is unknown. The figures may be out of date.` / `Час оновлення невідомий. Дані можуть бути застарілими.` |
| Service, database or time zone unavailable (502, 503), no answer | The existing general text for the error (`problem.temporary`, `problem.network`) with `Try again` / `Спробувати ще раз`; no table |
| Refresh fails with figures on screen | The figures of the last answer stay, with their update line, and an alert with the error text |
| City without complaints | No special state: zeros and dashes, `Overdue now` a dash |

`PREPARING` or a failure is never drawn as zeros. The page reads on opening, on a change of city or period, when the person returns to the window and on `Refresh`; never by a timer.

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `analytics-service/src/domain` | `periods` (4.2; the date-change method of `complaint-service/src/domain/local-day.ts`, written again here), freshness rule (4.5), history state (4.6). No framework, time through `Clock` |
| `analytics-service/src/application`, `infrastructure`, `api` | Summary read (one statement, one connection), city time zones with a `geo-service` client, access guard (refuses a route without a mark; health stays open), controller `GET /staff/analytics/summary`, refusal flag |
| `analytics-service` start | Settings `ANALYTICS_GATEWAY_TOKEN`, `ASSERTION_PUBLIC_KEY`, `GEO_SERVICE_URL` in `readSettings` only (`facts:rebuild` must not need them). `main.test.ts` with a settable clock on `ANALYTICS_TEST_CLOCK_PORT` (stack: 4018), script `start:test`; `main.ts` uses the system clock. Assertions are always verified with the system clock, so that moving the statistics clock does not expire them |
| `packages/service-kit` `EventConsumer` | Optional additions: a "drained" question (4.5) and a notice of a refused message. No change for other users |
| `api-gateway` | Settings `ANALYTICS_SERVICE_URL`, `ANALYTICS_GATEWAY_TOKEN`; exactly this one route; assertion for audience `analytics-service`; sixth optional argument of `createGatewayApp`. The query passes unchanged |
| `packages/contracts` | `api.yaml`, generated types, `./statistics` (4.4) |
| `packages/i18n`, `packages/ui` | Texts of 4.8 and 4.9 in `uk` and `en`; one menu icon |
| `service-portal` | Route, `PORTAL_PATHS`, `canOpen`, `helpFor` returns nothing for `/statistics`, `toPortalPath` keeps its query. Query key holds account, city and period; no data of an earlier key shown as placeholder |

No change of the schema, so `tools/backup` code and table lists stay. No change of `geo-service` or `identity-service` code. Boundaries stay: `analytics-service` reads only its own database; the call to `geo-service` uses its public API.

### 5.2. API

`GET /api/v1/staff/analytics/summary?period={period}&cityId={uuid}`, security `staffSession`, `Cache-Control: no-store`. `analytics-service` serves it with the gateway credential and the assertion.

200 (`AnalyticsSummary`, no other field):

```json
{
  "cityId": "a0000000-0000-4000-8000-00000000000a",
  "timezone": "Europe/Kyiv",
  "today": "2026-03-30",
  "firstDay": "2024-02-29",
  "period": { "id": "2026-03", "from": "2026-03-01", "to": "2026-03-30", "isUnfinished": true },
  "previousPeriod": { "id": "2026-02", "from": "2026-02-01", "to": "2026-02-28" },
  "current": { "submitted": 8, "closed": 1, "rejected": 0, "onTime": 0, "reopened": 1, "resolutionSeconds": 4320000 },
  "previous": { "submitted": 3, "closed": 1, "rejected": 1, "onTime": 1, "reopened": 0, "resolutionSeconds": 216001 },
  "overdueNow": { "active": 10, "overdue": 3 },
  "upToDateAt": "2026-03-30T12:00:00.000Z",
  "isLate": false,
  "history": "COMPLETE"
}
```

`from` and `to` are days of the city, both included. `firstDay` is the city day of the earliest `submitted_at`, `null` without one. With `PREPARING`: `firstDay`, `current`, `previous`, `overdueNow` are `null`.

Errors (`application/problem+json`), checked in this order:

| Status, `code` | Case |
|---|---|
| 401 `UNAUTHENTICATED` | no staff session; at the service also a wrong credential, or an assertion missing, expired, of a resident or for another audience |
| 403 `FORBIDDEN` | executor; a controller or portal admin account without a city |
| 400 `VALIDATION_FAILED` | unknown or repeated parameter; `cityId` from a controller or portal admin; platform admin without `cityId` or with one that is no UUID; `period` of another form or empty |
| 404 `NOT_FOUND` | platform admin, city unknown (4.7) |
| 503 `SERVICE_UNAVAILABLE` | time zone unknown (4.7) |
| 400 `VALIDATION_FAILED` | `period` in the future (needs the city's day) |
| 503 `SERVICE_UNAVAILABLE` | database unavailable |
| 502 `UPSTREAM_UNAVAILABLE` | at the gateway: `analytics-service` does not answer |

### 5.3. Compatibility and upgrade

Additive contract. `pnpm env:start` adds the new lines to `.env`. `api-gateway` requires its two new settings at start, so an installation without them loses the whole API; `pnpm dev` alone does not add them. This goes into the upgrade note of `README.md`. Going back to the previous commit needs nothing for data.

### 5.4. Tests and documents that change

| Level | What |
|---|---|
| Unit | periods (every border of dataset 5.2), formats, parameters and access, freshness with a stand-in consumer and set clock, `EventConsumer` additions with a stand-in channel, history state, time zones, settings; `services/analytics-service/test/fixtures/reference-dataset.ts` also reads section 5 |
| Contract | portal to gateway; gateway to `analytics-service` (its first provider test); `analytics-service` to `geo-service` (new pact, `geo-service` provider test, `turbo.json` order) |
| API | dataset published into the queue `analytics.complaints` (not the exchange), cities A and B replaced by own cities with Kyiv and London time; test clock; its own project that nothing runs beside while the clock is moved, before `analytics-outage.spec.ts`; read time (AC-NFR-01) with rows it inserts and deletes |
| Storybook | the statistics page: data, dashes, preparing, incomplete, late, unknown, error, loading, platform admin without a city; 360 px; `uk` and `en`; accessibility check |
| Existing files | `tests/api`: `permissions/matrix.ts`, `permissions.spec.ts` (platform admin sends `cityId`), `gateway-bypass.spec.ts`, `log-scan.spec.ts`, `stack/env.ts`, `stack/services.ts`, `playwright.config.ts`, `fixtures/analytics.ts`, `fixtures/own-city.ts`. `tests/perf/speed`: `reads.ts` and `mix.spec.ts` (36 reads become 37; the true measurement is 11h). `apps/service-portal`: `access.spec.ts`, `header.stories.tsx`, `frame.stories.tsx`, `help-pages.stories.tsx`. `analytics-service/src/settings.spec.ts`, `scripts/env-file.spec.mjs`, `scripts/check-upgrade.mjs` if it lists settings, `tools/backup/test/support/system-env.ts`, `.env.example`, `turbo.json`. Test helpers that start the services: `analytics-service/test/integration/harness.ts` and `tools/backup/test/support/statistics.ts` get the new settings too. Existing look pictures that the menu changes are taken again in 11h with the new one (approved at GATE 2); until then `pnpm test:look` shows them as different |
| Documents | `ARCHITECTURE.md` (diagram and call to `geo-service`; `analytics-service`; the address with its parameters; freshness), `TESTING.md` 5 (dashboard states: data, no data, stale data; "threshold exceeded" is 11e), `README.md` (upgrade), `SLICES.md` status. `docs/PROJECT-SPECIFICATION.md` after acceptance. No help article (D-5) |

No integration test and no browser journey is run at any stage; `schema.spec.ts` does not matter, since no schema changes.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Performance (NFR-04) | 100,000 complaints, a year: 95% of reads under 500 ms. The speed run stays in 11h | AC-NFR-01 |
| Accessibility | Named table, labelled fields, warnings announced, dashes read as words, keyboard, 360 px without sideways scrolling, no meaning by colour | AC-NFR-02 |
| Freshness (ANL-08) | At most 5 minutes behind, and visibly late otherwise | AC-06 |
| Security, privacy | Server checks role and city; the answer holds totals only (ANL-07); no token in logs | AC-03 |
| Reliability (NFR-06) | A stopped `analytics-service` fails only this address | AC-04 |

## 7. Open items

Both accepted by the human on 2026-12-30, with the choices of section 3.

**Q-1. A city that is no longer in the public list, after a restart.** Without a change of `geo-service`, the time zone of an unpublished or switched-off city is known only if `analytics-service` has read it since its last start. Otherwise its staff, who keep working, get the "temporarily unavailable" error, and a platform admin cannot choose it (it is not in the city list at all). The reconciliation allows "or the page shows an error". **Proposed: accept**; a lasting fix needs a third service or a stored column.

**Q-2. "Some data are missing" has limits without a schema change (risk N-2).** (a) After a restart the note appears again only when the reading of that start reaches the refused event; while `complaint-service` does not answer, it is absent. (b) A refused message that is not in the history of `complaint-service` is forgotten at a restart. (c) After a successful `facts:rebuild` beside a running service the note stays until that service is restarted. (d) Events that were never sent, or that wait for a temporary failure, do not show this note (the update time covers the waiting ones). **Proposed: accept these limits**; remembering refusals needs a new column and changes to backup.

## 8. As built

Built on 2026-12-31 as specified. What is worth knowing:

- The queue is checked every 15 seconds. A message in work counts before and after the answer of the broker, and the update time is the moment before the question.
- One answer of `geo-service` refreshes the time zones of all its cities, and requests that wait at the same time share one question.
- A period in the future is refused before the database is read, so it gives 400 also while the database is down (section 5.2, corrected).
- Measured on a laptop on battery, one city with 100,000 complaints and 80,000 closings: the 95th of 100 reads of a year 83 ms, the statement itself 27 ms.
- The test plan did not list `apps/service-portal/src/screens/home.stories.tsx`. Its exact menus got the new entry too.

Known issues: while `geo-service` hangs, a read waits up to 2 seconds once the time zone is older than 5 minutes. The reads share the 5 database connections with the events, without a limit. Right after a retry a message may for a moment be invisible to the check of the queue (not tried against a broker).

Not proven: integration tests were neither run nor added; three of their helpers and the history stand-in got the new settings and were only type-checked and read. See `traceability.md`.
