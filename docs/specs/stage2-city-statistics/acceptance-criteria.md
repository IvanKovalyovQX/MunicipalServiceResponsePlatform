# Acceptance criteria: stage2-city-statistics (slice 11b)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "A-" and section numbers refer to `spec.md`; "dataset" is [the reference dataset](../stage2-facts/reference-dataset.md). Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

## Test conditions

- **Summary** means `GET /api/v1/staff/analytics/summary` through `api-gateway`.
- **City A** (`Europe/Kyiv`) and **city B** (`Europe/London`): two published cities of the API stack made for the run, holding the dataset's events of its cities A and B, published to the queue `analytics.complaints`.
- **Fixed now:** `2026-03-30T12:00:00Z` (15:00 in Kyiv), set on the test clock. Unit and Storybook tests set their own.
- Figures are written `{submitted, closed, rejected, onTime, reopened, resolutionSeconds}`.

## Criteria

**AC-01** (P1) ← ANL-01, ANL-02, ANL-03, LIF-11, A-1, A-7, A-8
- Given the dataset in cities A and B, the fixed now, and a platform admin
- When the summary is read for the periods below
- Then for city A the figures of the period and of the one before are: `2026-01` `{3,3,1,1,0,6652829}` and `{3,3,1,3,2,1425599}`; `2025-Q4` `{6,5,2,5,2,2505599}` and `{1,1,0,0,1,4881599}`; `2025` `{10,9,3,7,3,10317597}` and `{2,1,0,1,0,345600}`; `2026-03` `{8,1,0,0,1,4320000}` and `{3,1,1,1,0,216001}`; `2026-Q1` `{14,5,2,2,1,11188830}` and `{6,4,2,4,1,1512000}`; `2026` `{14,5,2,2,1,11188830}` and `{3,2,1,1,0,2113199}`. `overdueNow` is `{active: 10, overdue: 3}` with every period. For city B, `2025-12` is `{1,0,0,0,0,0}` and `2026-01` is `{0,1,0,1,0,126000}`, with `overdueNow` `{0,0}`.
- And when a third city holds only a `complaint.reopened.v1` event of one complaint dated in January 2026, its `2026-01` figures are `{0,0,0,0,0,0}`.
- Observed by: API.

**AC-02** (P1) ← ANL-02, ANL-03, D-2, S2-3
- Given `Europe/Kyiv` unless said otherwise
- When the ranges of a period and of the period before are worked out
- Then they are, in UTC, start included and end excluded:
  - `2026-01`: 2025-12-31T22:00 to 2026-01-31T22:00; `2024-02`: 2024-01-31T22:00 to 2024-02-29T22:00; `2025-03`: 2025-02-28T22:00 to 2025-03-31T21:00; `2025-10`: 2025-09-30T21:00 to 2025-10-31T22:00; `2026-01` of London: 2026-01-01T00:00 to 2026-02-01T00:00;
  - at the fixed now: `2026-03` ends now and is compared with all of February (2026-01-31T22:00 to 2026-02-28T22:00); `2026-Q1` with 2025-09-30T21:00 to 2025-12-28T22:00 (89 days); `2026` with 2024-12-31T22:00 to 2025-03-30T21:00;
  - at `2026-02-10T12:00Z`: `2026-02` is compared with 2025-12-31T22:00 to 2026-01-10T22:00; at `2026-02-28T22:00Z` (00:00 on 1 March): the present month is `2026-03`, compared with 1 February only.
- And the summary without `period` at the fixed now gives `period` `{id: "2026-03", from: "2026-03-01", to: "2026-03-30", isUnfinished: true}`, `previousPeriod` `{id: "2026-02", from: "2026-02-01", to: "2026-02-28"}`, `today` `2026-03-30` and `firstDay` `2024-02-29`.
- Observed by: unit (ranges); API (the answer).

**AC-03** (P1) ← ROLE-01, ROLE-02, ANL-07, invariant 4, A-2
- Given a controller, a portal admin and an executor of city A, a platform admin, a resident and a guest
- When each reads the summary
- Then guest and resident get 401; the executor 403, also with `cityId`; controller and portal admin 200 for their own city without `cityId`, and 400 with `cityId` of city A or city B; the platform admin 200 with `cityId` of city A or city B and 400 without. A direct call to `analytics-service` without the gateway credential, with the credential it uses towards `complaint-service`, or with an assertion for `complaint-service`, gets 401. A 200 answer has only the fields of spec 5.2, no ID of a complaint or person; neither credential appears in a log.
- Observed by: API (also the permission matrix and `gateway-bypass`); unit.

**AC-04** (P2) ← D-2, ROLE-02, NFR-06
- Given a platform admin at the fixed now
- When the summary is read with `cityId` of city A and `period` `2026-13`, `2026-Q5`, `26-03`, an empty value, `period` twice, or `from=2026-01-01`; with `period=2026-04` or `2027`; with `cityId=abc`; with an unknown UUID as `cityId`; with `period=2000-01`; and while `analytics-service` is stopped
- Then: the first six and the future periods get 400 `VALIDATION_FAILED`; `abc` 400; the unknown city 404 `NOT_FOUND`; `2000-01` 200 with all figures 0; with the service stopped 502 `UPSTREAM_UNAVAILABLE`. A failure of the database gives 503 `SERVICE_UNAVAILABLE`, never figures.
- Observed by: API; unit with a failing stand-in store (503).

**AC-05** (P2) ← ANL-03, A-3
- Given `analytics-service` with a stand-in for `geo-service`
- When (a) a city was read once, then leaves the public list or `geo-service` stops answering, and more than 5 minutes pass; (b) after a start, a controller of a city reads and `geo-service` does not answer, or the list has no such city
- Then (a) the summary still answers 200 with the last known time zone; (b) it answers 503 `SERVICE_UNAVAILABLE` with no figures; in no case are the borders of UTC used. And city B of AC-01 gets London borders, city A Kyiv borders, in one running service.
- Observed by: unit; contract (`analytics-service` to `geo-service`); API (two zones).

**AC-06** (P1) ← ANL-08, D-1, risk N-1
- Given `analytics-service`
- When a resident submits a complaint in the seeded test city of the API stack and an executor takes and closes it, on the system clock
- Then within 5 minutes the present month of that city has `submitted` and `closed` each at least 1 higher than before, `upToDateAt` is later than the closing and `isLate` is `false`.
- And: `upToDateAt` is `null` after a start until the first check finds the queue consumed and empty; it does not advance while the queue is not connected, a message is ready, a message is being applied or one waits for a retry (also when the broker reports 0 ready messages); the check runs at least every 30 s; `isLate` is `false` 300 s after `upToDateAt`, `true` 301 s after it and when it is `null`.
- Observed by: API (first part); unit with a stand-in channel and a set clock (second part).

**AC-07** (P2) ← D-1, risk N-2
- Given the history state of `analytics-service`
- When the summary is read (a) before any reading of the history has ended, also after `facts:rebuild` has emptied the facts; (b) after a reading that refused an event; (c) after a complete reading, then a message refused from the queue; (d) after a restart of (c) or with a history reading of the new start that refuses an event, although history was once complete
- Then (a) `history` is `PREPARING` and `current`, `previous`, `overdueNow`, `firstDay` are `null`; (b) `INCOMPLETE` with figures; (c) `INCOMPLETE` at once; (d) after the restart of (c), where the refused message is not in the history, `COMPLETE`; where the reading of the new start refuses an event, `INCOMPLETE`.
- Observed by: unit (all); API (c).

**AC-08** (P1) ← ANL-02, D-1, D-3, D-5, A-4, A-6
- Given the page of a controller with the dataset's figures of city A, `2026-01` with its previous period, `upToDateAt` `2026-03-30T12:00:00Z`, not late, `COMPLETE`
- When it is shown in `en` and in `uk`
- Then in `en` it shows `Data as of 30 March 2026 at 15:00`, `1 January 2026 – 31 January 2026, compared with 1 December 2025 – 31 December 2025`, the columns of spec 4.8 and these rows (selected, before, difference): Submitted `3, 3, 0`; Resolved `3, 3, 0`; Rejected `25.0% (1 of 4), 25.0% (1 of 4), 0.0 pp`; Average resolution time `25 d 16 h, 5 d 12 h, +20 d 4 h`; Resolved on time `33.3% (1 of 3), 100.0% (3 of 3), −66.7 pp`; Reopened `0.0% (0 of 3), 66.7% (2 of 3), −66.7 pp`; and Overdue now `30.0% (3 of 10)` without a comparison. In `uk` the same values are `25,0% (1 з 4)`, `25 дн 16 год`, `+20 дн 4 год`, `−66,7 в. п.`, with the names and texts of spec 4.8. Every metric has its explanation of spec 4.8; there is no chart, no good or bad colour and no help link.
- And for `2025-Q3` (the period before is empty): Submitted `1, 0, +1`; Resolved on time `0.0% (0 of 1), —, —`; Average `56 d 12 h, —, —`, the dash read as `no data`. An average of 3,599 s shows `less than an hour`, of 3,600 s `1 h`.
- Observed by: Storybook; unit (formats and rounding).

**AC-09** (P2) ← D-2, A-2
- Given a controller, a platform admin and an executor in the portal, now `2026-03-30` in the city and `firstDay` `2024-02-29`
- When they use the menu, the choices and the address
- Then controller, portal admin and platform admin have `Statistics` directly before `Help`, the executor has no such entry and gets "No access" at `/statistics`. The page opens with the present month. Months run from March 2026 back to February 2024, quarters from Q1 2026 to Q1 2024, years from 2026 to 2024, newest first; choosing a kind chooses its present period. The choice is in the address and survives a new sign-in. `period=2026-13` or `period=2026-05` in the address shows the present month and leaves the address without it. The platform admin sees `Choose a city to see its statistics.` and no request is sent until a city is chosen; a controller has no city field.
- Observed by: Storybook; unit (access, `toPortalPath`).

**AC-10** (P2) ← D-1, D-4, A-5
- Given the statistics page
- When the answer is in each state of spec 4.9, the person presses `Refresh`, returns to the window, changes the period, or leaves the page open for 10 minutes
- Then each state shows exactly the texts and parts of spec 4.9: `PREPARING` and every error show no table and no zeros; late and unknown show their warning above the figures; `INCOMPLETE` shows its note; an error has `Try again`, which reads again; a failed `Refresh` keeps the last figures with an alert. `Refresh` and return to the window each send one request; a change of period shows loading and never the earlier figures under the new choice; an open page sends no request by itself.
- Observed by: Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-04, risk N-3
- Given in the API stack one city with 100,000 complaint facts and 80,000 closings spread over 2025 and 2026, made and afterwards removed by the test
- When a platform admin reads the summary of year `2026` 100 times, 5 at a time, through the gateway
- Then every answer is 200 and at least 95 of them arrive in under 500 ms.
- Observed by: API.

**AC-NFR-02** (P2) ← D-3, D-5
- Given the page with data, with both warnings and the note, preparing, in error, and for a platform admin without a city, in `uk` and `en`, at 360 px and at a wide width
- When it is checked for accessibility and used with the keyboard
- Then the accessibility check of Storybook reports no violation; the table (cards at 360 px) is named `Figures` / `Показники` and every value stays with the name of its metric and of its period; the fields have the labels of spec 4.8; city, period and `Refresh` work by keyboard with visible focus, and after `Try again` the focus stays at the result; warnings and states are announced; there is no sideways scrolling at 360 px; no meaning is given by colour alone.
- Observed by: Storybook.
