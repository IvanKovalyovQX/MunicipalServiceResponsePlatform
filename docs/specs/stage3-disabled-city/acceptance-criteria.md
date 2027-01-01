# Acceptance criteria: stage3-disabled-city (slice 12a-2)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "E-", "O-", "G-" and section numbers refer to `spec.md` and `risk.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, look or speed run.

## What replaces earlier criteria

- `stage2-city-statistics` AC-05: "the public list" becomes the internal list of all cities. A city that is only missing from the public list answers 200, also after a start (spec 5.6).
- `stage3-cities` AC-06 and AC-11: the sentence on access requests in the disable text and in the help is that of spec 4.7.

Everything else of them stays valid.

## Test conditions

**City D** and **City O** are cities made by the test (`ownCity()`), zone `Europe/Kyiv`, two districts each. D is named `uk` "Бета", `en` "Beta" (with a run marker in the test) and is then disabled; O stays enabled. D has categories K1 (enabled) and K2 (disabled), units in both districts, and one open complaint. EX-D, CT-D, PA-D are an executor of one unit, a controller and a portal admin of D; PA-O is the portal admin of O; PL is a platform admin.

## Criteria

**AC-01** (P1) ← ANL-01, ADM-01, E-07, E-08
- Given City D with its complaint, disabled, and `analytics-service` then restarted
- When CT-D, PA-D, PL with `cityId` of D, EX-D and PL with `00000000-0000-4000-8000-000000000000` read `GET /api/v1/staff/analytics/summary`; and CT-D exports the figures in `en`
- Then CT-D, PA-D and PL get 200 with `timezone` `Europe/Kyiv`, the figures and a `breakdown` with the district and department names; EX-D gets 403 `FORBIDDEN`; the unknown city 404 `NOT_FOUND`. The exported file names the city "Beta", without "(disabled)".
- Observed by: API; contract (`analytics-service` to `geo-service`); unit (zones with an empty memory); Storybook (export).

**AC-02** (P2) ← ANL-01, E-02, G-8
- Given PL in `en` on statistics and on the complaint list, with cities "Alpha" (enabled) and "Beta" (disabled) in `GET /admin/cities`, answered in two pages
- When each city field is opened; "Beta" is chosen; the page is opened with `?cityId=` of "Beta"; and reading the list fails
- Then both fields offer "Alpha" and "Beta (disabled)", ordered by name, from `GET /admin/cities` with all pages; the choice and the saved address are kept and show "Beta (disabled)"; a failure shows the error with "Try again". The list is held under a key other than the public `['cities']`, which the transfer and access request forms keep, and the request counts as session activity. No role other than PL asks for it.
- Observed by: Storybook; unit (`usesSession`, keys); contract (`service-portal` to `api-gateway`).

**AC-03** (P1) ← ADM-01, E-01, O-1, O-2, G-1, G-3
- Given City D with EX-D and CT-D and a pending access request, and an enabled city E without a map release
- When D is disabled; PL sends a role change for EX-D in D and approves the request for D; CT-D reads `GET /api/v1/staff/me` and PL the staff accounts and access requests; a freshly started `identity-service` that has read nothing answers the same; and `GET /internal/cities` is read
- Then the role change and the approval get 400 `VALIDATION_FAILED` with `cityId` `INVALID`; the three reads still give D's `city` with its name, `enabled: false` and `timezone` `Europe/Kyiv`, also after the refusals and also from the fresh service; a decision never accepts the remembered display entry. The internal list gives D `enabled: false, published: false`, O `true, true` and E `enabled: true, published: false`, and a `CityRef` of E has `enabled: true`.
- Observed by: API; unit (two readers, fresh instance, set clock); contract (`identity-service` to `geo-service`).

**AC-04** (P2) ← ADM-01, E-01, G-1, G-7
- Given the signed-in answer, staff accounts and access requests with city "Beta" (`enabled: false`, `timezone` `Asia/Tokyo`), then with an enabled city without a map (`enabled: true`), in `uk` and `en`, with the browser in another zone
- When the header, the first page, the staff cards and the access requests are shown
- Then the disabled city reads "Beta (disabled)" / "Бета (вимкнене)" in each place and the enabled one has no mark; the time of a request is the time in `Asia/Tokyo`. No text of these pages says that a change takes effect immediately.
- Observed by: Storybook.

**AC-05** (P2) ← ADM-01, E-03, O-4, O-5, G-5
- Given City D and City O, EX-D, CT-D, PA-D, PA-O and PL
- When each reads `GET /api/v1/staff/complaints/units` (PL with `cityId` of D), PA-O also with `cityId` of D; in the portal the filters of "Complaints" and "Unrouted" are opened for D and for O; and the read fails with 502
- Then EX-D, CT-D, PA-D and PL get 200 with categories K1 (`enabled: true`) and K2 (`enabled: false`), both districts of D, and units as before (EX-D only their own); an inactive district is not listed; PA-O without `cityId` gets only City O's lists and with `cityId` of D 400 `VALIDATION_FAILED`. In D and in O alike, the category, district and unit fields offer these values and the rows show the district names. On 502 the error with "Try again" is shown, the chosen values are kept and shown as "Name not available", and the list of complaints stays.
- Observed by: API; contract (`complaint-service` to `catalog-service`, portal to gateway); unit; Storybook.

**AC-06** (P1) ← ADM-01, ANL-03, E-05, G-2
- Given City D with its complaint, disabled, its author, and the sync of `complaint-service`
- When PL changes D's zone to one whose date now differs from Kyiv's (`Pacific/Kiritimati` or `Pacific/Pago_Pago`); a sync runs; CT-D filters the list by the complaint's day in the new zone and by its day in Kyiv; a guest opens the public reads of D's complaints; and D is enabled again
- Then within 1 minute the filter finds the complaint by its day in the new zone and not by its Kyiv day; while D is disabled its public complaint reads answer 404, a new complaint is refused with 404, and the author still reads theirs; after enabling they answer again. A city that the internal list does not hold becomes unpublished, as before.
- Observed by: API; unit (sync and store rule); contract (`complaint-service` to `geo-service`).

**AC-07** (P2) ← STF-03, ADM-01, E-04, E-06, O-3, G-6
- Given requests and accounts of City D and of City O, in `uk` and `en`
- When a guest opens the access request form; PA-D opens an approval and a role form of D; PL opens them for a request or account of D, then chooses O; PL opens a form of O; and a transfer form of a complaint of D is opened
- Then the guest is offered no disabled city; PA-D only "Beta (disabled)"; PL, for D, the enabled cities plus "Beta (disabled)" as the present value, and for O enabled cities only. While D is chosen with a role that has a city, "No role can be saved while the city is disabled." is shown, "Approve" / "Save role" is unavailable and described by it, and no unit list, loading error or "Try again" appears; after PL chooses O, saving is possible. "Reject", "Block", "Unblock" and "Reset two-step verification" stay. The transfer form offers no transfer and says so as before.
- Observed by: Storybook.

**AC-08** (P3) ← DOC-03, DOC-05, E-01, E-06
- Given the help articles and the admin panel text in `uk` and `en`
- When they are read
- Then `statistics`, `complaints-view`, `complaints-executor`, `complaints-portal-admin`, `staff-management` and "First steps" hold the sentences of spec 4.7; no English sentence of these articles calls a city "switched off"; the disable confirmation of a city says "Access requests for this city can only be rejected or approved for another city."; the article list of every role is unchanged.
- Observed by: unit (help checks); Storybook (confirmation).

## Non-functional

**AC-NFR-01** (P1) ← ROLE-02, ADM-01, E-09
- Given City D disabled, a guest, a resident, and the tokens of `analytics-service`, `identity-service`, `complaint-service` and the gateway
- When `GET /internal/cities` is called on `geo-service` with each of them, with none and with a wrong one, and through `api-gateway`; the admin routes of `geo-service` with the three service tokens; `GET /internal/cities/{D}/filters` of `catalog-service` with each caller's token; guest and resident use the public reads, the staff filter read, an access request for D and a new complaint for D; and the logs are scanned
- Then only the three service tokens get 200 from the city list, every other direct call 401 and the gateway 404; the admin routes refuse the service tokens with 401; the filter route answers `complaint-service` only; `GET /api/v1/cities` lacks D, its districts, categories and units answer 404, the staff read 401 `UNAUTHENTICATED`, the access request and the complaint are refused and nothing is saved; no token is in a log. Each service refuses to start without its token or with a token equal to another of its tokens.
- Observed by: API (also bypass test and log scan); unit (guard, settings).

**AC-NFR-02** (P1) ← ADM-01, E-07, G-4
- Given each of `analytics-service`, `identity-service` and `complaint-service` that has read City D, and each freshly started
- When the internal city list answers 404, 500, an invalid body, or does not answer
- Then a service that knows D keeps its name, `enabled`, zone and `published` value, and `complaint-service` writes nothing; with nothing known, statistics answer 503 `SERVICE_UNAVAILABLE` (never 404), `identity-service` gives the city ID with the name "—" and no mark (never `city: null`), and decisions behave as now.
- Observed by: unit (each caller with a stand-in and a set clock).

**AC-NFR-03** (P2) ← NFR-01, NFR-02, NFR-03
- Given the header, first page, staff cards, requests, both city fields, the filters and the two forms with a disabled city whose name is 80 characters without spaces, in `uk` and `en`
- When they are shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then the accessibility check of Storybook reports no violation, without an opt-out; nothing needs sideways scrolling; the mark is text inside the accessible name of options and headings; every control works by keyboard with visible focus; the reason of an unavailable "Approve" or "Save role" is its accessible description.
- Observed by: Storybook.
