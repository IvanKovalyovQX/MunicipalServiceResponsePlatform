# Risk triage: stage2-city-statistics (11b)

2026-12-30. **Tier: Standard, confirmed.** No migration, no change of a permission rule (the role table already has "View and export statistics"), no personal data, additive contract. The security pass is mandatory: this is the first guard and the first business route of `analytics-service`. Raise to Critical if the build changes `identity-service`, the role table, the schema or a published event.

No test was run. Findings come from reading code and the reports.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | `analytics-service` has only health routes and no guard (`start.ts`); the city comes from the assertion or, for a platform admin, from the request |
| `pii` | no | Facts hold no resident, staff member or text (ANL-07, `0000` migration); the answer is city totals. The new service token is covered under security |
| `money` | no | Nothing of the kind |
| `data-integrity` | yes | Figures and the update time can be silently wrong (R-1 to R-3); `EventConsumer` in `service-kit`, shared with other services, changes (D-1). No schema change |
| `external-input` | yes | New query parameters `cityId` and period (D-2) |
| `perf` | yes | Aggregates over all facts of a city for a year and the year before; pool of 5 shared with the queue and the history reading (`database.ts`) |
| `ui` | yes | New page and menu entry in `service-portal` (D-3) |
| `public-contract` | yes | New `GET /staff/analytics/summary`; new required settings of the gateway and `analytics-service` |

## 2. Specialist passes

No pass runs integration tests, browser journeys or browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | See below |
| performance | yes, narrow | perf | See below. No speed run: that stays in 11h (D-5) |
| accessibility | yes | ui | Code and Storybook only: table headers and period names; difference and dash as read by a screen reader; warnings and loading announced; no meaning by colour; city and period controls by keyboard; focus after "Refresh"; 360 px; `uk` and `en` |

**Security focus**

- A route without an access mark is refused; health stays open.
- Direct calls to `analytics-service`: no token, the history token, an assertion for `complaint-service`, a resident assertion, an expired one. `identity-service` signs any audience, so the audience check is the only barrier.
- `ANALYTICS_GATEWAY_TOKEN` is separate from the token `analytics-service` sends to `complaint-service`; neither is logged.
- City: a controller with `cityId` (also repeated or upper-case) gets 400; a staff account without a city gets 403.
- The gateway opens exactly this one path.
- Period: malformed, repeated, future and extreme years give 400, never 500 or 502.
- The page's query key holds account, city and period, so no figures of another account or city are shown after sign-out or a quick switch.

**Performance focus**

- Time the real statement and the API answer with about 100,000 facts, year against year, several requests at once.
- One connection and one statement (one snapshot) per request.
- `geo-service` is not asked on every request.
- The queue check every 30 s or less does not slow consumption.
- The analyst's 12 ms and 39 ms were single warm runs on invented narrow rows, not the final query.

## 3. Top risks and what can prove them

| ID | Risk | Allowed proof | Stays unproven |
|---|---|---|---|
| R-1 | **Wrong figures from SQL**: half-open borders, deadline equality, closings known only from `reopened`, mixed cities, `sum` returned as text | API: the whole reference dataset through the queue, every figure of cities A and B, with a settable clock. Unit: shares, rounding, dash, difference | Data shapes outside the dataset; large volumes |
| R-2 | **False update time.** A queue's `messageCount` counts only ready messages. With prefetch 1, a message being applied or waiting for a retry (the pause in `EventConsumer.handle` comes before the `nack`) is not counted, so "empty" can be true while an event keeps failing | Unit: the rule with a fake channel and a set clock. API: time stands still while the service or queue is held, if the stack can do it | A real broker dropping the connection or a failing database mid-message. Events that `complaint-service` has saved but not sent stay invisible (accepted limit of D-1) |
| R-3 | **"Some data are missing" does not appear.** `finishReading` keeps `completed_at` once set (`COALESCE`), so a later reading with refused events leaves "complete". An event refused from the queue goes to the dead-letter queue and changes no stored state. Without a schema change, D-1 cannot be fully met | Unit: state to warning. API: one refused queued event | A refusal before a restart, which cannot be remembered today. Needs a stated limit or a change (gap N-2) |
| R-4 | **Another city's figures** or a wrong role let in | Unit: who sees which city. API: matrix, direct calls to port 4008, a second city | None material |
| R-5 | **Wrong period borders**: 23 and 25 hour days, leap year, shorter previous month, London against Kyiv, first day of a period | Unit for every border of dataset 5.2; API shows the SQL uses them | Time zone data of another Node version |
| R-6 | **Time zone lookup.** The public list holds published cities only. A cache like `HttpGeoDirectory.city` deletes a city that left the list, and after a restart nothing is cached. UTC must never be the fallback | Unit with a fake `geo-service`; contract (new pact); API for two zones | `geo-service` down against a cold cache in a running system, unless the API stack stops it |
| R-7 | **Upgrade.** Without the two new settings the gateway does not start and the whole API is lost. `facts:rebuild` must not require the new ones | Unit: settings. API: stack starts | An existing installation upgraded by hand |
| R-8 | **Shared consumer change** breaks consumption elsewhere | Unit in `service-kit` and each user of `EventConsumer`; API stack flows | Reconnect behaviour against a real broker |
| R-9 | **Failure shown as data**: a database or service error rendered as zeros and dashes, or old figures left under a newly chosen period | API: 502 while the service is stopped. Storybook: error and period switch | Database lost in the middle of a request |

Contract tests prove shapes and parameters only, not any figure. Storybook proves page states with stand-in data, not sign-in return, return to the window or the address surviving a reload. `toPortalPath` drops the query of this path unless changed; a unit test can prove that.

## 4. NFR criteria needed

The orchestrator should check that the AC have these three.

- **N-1. Update time is never newer than the truth (ANL-08).** It does not advance while any event is ready, in work or waiting for a retry, or while the queue is not connected. After a restart it is unknown until first established. Unknown or older than 5 minutes shows the warning.
- **N-2. Incomplete data (D-1).** Name which refusals show "Some data are missing": the first building of facts, later startup readings, queued events. State for how long. What cannot be remembered without a schema change must be written as a limit and accepted by the human.
- **N-3. Read time and failure (NFR-04).** With 100,000 complaints, 95% of summary reads for a year finish under 500 ms. When figures or the time zone cannot be read, the answer is an error with "Try again", never zeros, dashes or UTC figures.

## 5. Exploratory charters

For the human, by hand on the local stack.

1. Explore the update time with `analytics-service` or the broker stopped and started while complaints are closed, to discover a page that looks fresh while figures lag.
2. Explore a month, quarter and year with complaints closed, reopened and rejected today, with the staff complaint lists beside the page, to discover figures or explanations a controller would read differently (especially "Overdue now" and "Reopened").
3. Explore the page as platform admin with two cities, switching city and period quickly, using back, reload and a sign-in after session expiry, to discover figures under the wrong heading or a lost choice.
4. Explore an installation upgraded from the previous commit, with and without the new settings, and then restored from a backup, to discover a gateway that does not start or figures shown as complete while being built.
5. Explore the page at 360 px in Ukrainian with a screen reader and 200% zoom, with dashes, large numbers and both warnings, to discover text that loses which period a value belongs to.
