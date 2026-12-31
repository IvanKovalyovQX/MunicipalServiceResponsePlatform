# Acceptance criteria: stage2-threshold-email (slice 11e-3)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "E-", "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

D-01 to D-12 are the recommendations E-1 to E-12. The human has not seen them. **Approving these criteria accepts them.** By name: **E-1 and E-2 change access, E-6 changes requirements, E-10 changes locked criteria.** O-1 and O-2 are confirmed by name too.

## What replaces earlier criteria

The locked files are not edited. Everything else in them stays.

- `stage2-threshold-state` AC-08 (D-10): "the relay declares no queue" becomes "the relay declares `notification.thresholds`".
- `stage2-overdue-threshold` AC-11 (D-10): the sentence "Alerts are not sent yet." / "Сповіщення поки що не надсилаються." is replaced by the text of spec 5.10. The sentence of `stage2-overdue-alert` that keeps it ("so does `stage2-overdue-threshold` AC-11") and its help paragraph are replaced in the same way.
- `stage2-overdue-alert` AC-10 (O-2): "the paragraph of the two sentences of spec 4.5" becomes the paragraph of spec 5.10 of this slice.
- `stage1-catalog` AC-NFR-02 (O-2): the units read is opened by the credentials of `identity-service`, `complaint-service` and `notification-service`.

## Test conditions

**City A** is a city made by the test. **U** is its unit of the department that the test names "Roads" / "Дороги" in the district "North" / "Північний". The threshold is 20. **Above** is 1 overdue of 4 active. **Event** is `threshold.exceeded.v1`. **C1** (`uk`) and **C2** (`en`) are controllers of city A who are active and have set a password. **Alert email** is an email with a subject of spec 4.4; other emails to the same address are not counted. API tests use `ANALYTICS_THRESHOLD_SECONDS=5`, set up the people before they cause a crossing, and say "no email" only after a later email or log line of the same city.

## Criteria

**AC-01** (P1) ← ANL-05, NOT-04, NOT-07, D-03, API-21
- Given C1, C2 and unit U that is not above
- When U goes above; then a second complaint of U becomes overdue; then the same event is delivered again with its `eventId`; then U becomes normal and goes above again
- Then after the first crossing C1 and C2 each have exactly one alert email; the second overdue complaint and the repeated event add none; after the second crossing each has exactly two.
- Observed by: API; unit.

**AC-02** (P1) ← NOT-04, D-01, D-04
- Given in city A: C1; CB, a blocked controller; CN, an approved controller who has not set a password; an executor of U; a portal admin; and also a controller of another city and the platform admin
- When U goes above, and `notification-service` asks `identity-service` for the controllers of city A and for the contact of each of these people with city A
- Then only C1 gets an alert email; the list is 200 with `staffIds` holding C1 only; the contact of C1 is 200 with exactly `email` and `locale`; every other contact, and that of an unknown ID, is 410; a city without a controller answers 200 with `{"staffIds":[]}`.
- Observed by: API; unit.

**AC-03** (P2) ← NOT-08, NOT-06, D-07, O-1
- Given C1 (`uk`), C2 (`en`) and unit U above at 1 of 4
- When the alert emails are read
- Then C1 has the subject "Перевищено поріг прострочення: Дороги, Північний" and C2 "Overdue threshold exceeded: Roads, North"; each has, in text and HTML, exactly the parts of spec 4.4 in that order, with "Прострочено серед активних: 25,0% (1 з 4)" / "Overdue among active: 25.0% (1 of 4)" and "Поріг: 20%" / "Threshold: 20%"; the only link is the origin of `SERVICE_PORTAL_URL` with the path `/statistics`, without query or fragment; no complaint, number, person, address of another recipient or ID is in it. A line break in a name becomes a space and `<` is escaped in HTML.
- Observed by: API; unit.

**AC-04** (P1) ← D-01, NOT-07, NOT-08
- Given a waiting delivery for C1 whose first attempt failed at the mail server
- When before the next attempt, in separate cases: `identity-service` answers 410 (C1 blocked, no longer a controller, or in another city); C1 changed the language to `en` and the address; `identity-service` answers 404 or 503; 410 comes while `catalog-service` is down
- Then in the first case no email is sent, the delivery is `CANCELLED` without `staff_id`, and the line "threshold email no longer needed, not sent" is written; in the second the email goes to the new address in English; in the third nothing is sent and the delivery waits; in the fourth it is cancelled. The contact is asked before every attempt.
- Observed by: unit.

**AC-05** (P2) ← NOT-07, D-08, D-12
- Given C1 and C2, an event received by `notification-service` at time T, and a test clock
- When the mail server refuses C2 only; and, in other cases, every attempt fails until T + 24 h; an event whose `occurredAt` is 3 days old arrives; the unit of the event is of a switched-off city, a hidden district or a deleted department
- Then C1 gets the email once, at once, and it is not repeated; C2 is retried after 30 s, with doubling delays up to 5 minutes in the first hour and then hourly, the last attempt at T + 24 h, then `FAILED` without `staff_id` and the line "threshold email not sent within the retry limit"; the old event and the three kinds of unit are sent like any other.
- Observed by: unit.

**AC-06** (P2) ← D-02, D-05, D-11
- Given (a) an event of a city with no controller of D-04; (b) an event of city A with a unit ID that `catalog-service` does not list; (c) a unit list that answers 503 once and then the unit
- When `notification-service` handles each
- Then (a) no email, one line "threshold email given to its recipients" with `recipients` 0, and no further attempt, also after a controller is added; (b) no email, the delivery waits, a line "threshold email not sent, will retry" with code `UNKNOWN_UNIT`; (c) no email at the first attempt and one with both names at the next. With two controllers the line of the first kind has `recipients` 2 and is written once. No email ever has an ID in place of a name.
- Observed by: API (a, b); unit.

**AC-07** (P1) ← D-01, D-02, ROLE rules of invariant 4
- Given the two reads of `identity-service` and the routes of `catalog-service`
- When each read is called with no credential, the gateway's, that of another service and a resident's or staff session; through `api-gateway` as `/internal/...` and `/api/v1/internal/...`; and `CATALOG_NOTIFICATION_TOKEN` is used on every route of `catalog-service`
- Then the reads of `identity-service` answer 200 only to `IDENTITY_NOTIFICATION_TOKEN` and 401 otherwise, with `Cache-Control: no-store`; through the gateway every answer is 4xx without data; `CATALOG_NOTIFICATION_TOKEN` gets 200 on `/internal/cities/{A}/units` and 401 on every other route of `catalog-service`, `structure` included; `identity-service` and `complaint-service` still get 200 on the units.
- Observed by: API; unit; contract.

**AC-08** (P2) ← NOT-07, NFR-06, D-09, D-10
- Given the contracts, the queue definitions and the connection pools
- When they are tested; and an alert delivery fails at every attempt (an event with an unknown unit) while a resident's complaint is received and closed
- Then `notification.thresholds` with `notification.thresholds.dlq` takes `threshold.exceeded.v1` only, and the relay of `analytics-service` and the consumer of `notification-service` both declare it; the pacts of spec 5.7 are made and verified; the complaint closes, its emails and an account email arrive; `scripts/connections.spec.mjs` passes with two pools of 10 in `notification-service` and the sum 120.
- Observed by: contract; unit; API.

**AC-09** (P2) ← NOT-07, NFR-07, D-06
- Given the backup tool
- When `cancelOldEmails` runs with a restore time R, and the queue list is read
- Then waiting threshold deliveries whose notice was received before R − 24 h are set to `CANCELLED` without `staff_id`, then such waiting notices, and both are in the returned number; the statements name neither newer rows nor finished rows; the queue list holds `notification.thresholds` and `notification.thresholds.dlq`; a `notification` database without the new tables is not called damaged.
- Observed by: unit.

**AC-10** (P2) ← D-02, D-09
- Given an `.env` of the release before without `CATALOG_NOTIFICATION_TOKEN`
- When `pnpm env:start` completes it, and `catalog-service` and `notification-service` read their settings
- Then only that line is added, with a value of at least 32 characters that differs from the other five catalog credentials; `catalog-service` does not start without it or with it equal to another one and prints the message of spec 5.4; `notification-service` does not start without it or without `CATALOG_SERVICE_URL`; no log holds the value.
- Observed by: unit; API (the log scan).

**AC-11** (P3) ← DOC-03, DOC-05, D-06, D-11
- Given the help articles `overdue-thresholds`, `REQUIREMENTS.md` and the root `README.md`
- When they are read
- Then both languages of the article hold the texts of spec 5.10 and not "Alerts are not sent yet." / "Сповіщення поки що не надсилаються.", with the same title, roles and place; NOT-07 and ANL-05 hold the texts of spec 5.11; `README.md` says that the email is sent and holds the way to try it of spec 5.12.
- Observed by: unit (`help.spec.mjs` for the help; a test that reads the two files).

## Non-functional

**AC-NFR-01** (P2) ← invariant 8, ANL-07
- Given the runs of AC-01 to AC-06
- When the logs of `notification-service` and the rows of `threshold_notice` and `threshold_delivery` are searched
- Then no log holds an email address, a name of staff, of a department or of a district, or a staff ID; no row holds an address or a name; every delivery that is not `PENDING` has no `staff_id`.
- Observed by: API (log scan, database query); unit.
