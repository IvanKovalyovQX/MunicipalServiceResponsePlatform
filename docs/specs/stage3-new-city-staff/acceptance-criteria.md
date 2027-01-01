# Acceptance criteria: stage3-new-city-staff (slice 12b-2c)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" (D-01 to D-07 are D-1 to D-7 of the reconciliation), "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run.

## What replaces earlier criteria

The locked files of earlier slices are not edited. These parts no longer hold:

**12b-2b (`stage3-new-city-catalog`)**

- **AC-01:** the identity token is no longer among those that get 401 on `GET /internal/prepared-cities`; it gets 200.
- **AC-04:** the internal `units` of city P read by `identity-service` answers 200, so eight of the nine reads stay 404; "the role is refused as before this slice" holds only for the public request form and for anyone but a platform admin.
- **AC-10:** the texts `pageNotice`, `openText`, `opened` and `addedNotOpen` are those of `spec.md` 4.10. The behaviour stays.
- **AC-11:** the same four texts; in the article "Adding a city" the last sentence of "Check the city" and the sections "Open the city" and "After the opening", the new-city sentence of `panel-first-steps`, and the added sentences of `departments` and `map-update` are those of `spec.md` 4.11.

Its `spec.md` is replaced in the same way where it says that only `catalog-service` calls the route (D-01, 5.2), that all five internal reads answer 404 (D-03, 4.3) and that staff wait (D-02).

**12b-2a (`stage3-new-city`)**

- **AC-11** and the dialog and success texts of **AC-09**, as already replaced by 12b-2b, are replaced again as above. Its known limit that lists show a city that is not open as "(disabled)" ends.

**12a-2 (`stage3-disabled-city`)**

- **AC-07:** a platform admin is offered, besides the enabled cities (and the disabled city as the present value), every city that has a map and is not open. The rest stays, also every refusal for a disabled city.

## Test conditions

**City W** is a city added through the API by the test whose first map it has published, not opened, read by the catalog (within 2 minutes), with two districts. **City N** is the same without a map. **City O** is open. **City D** was opened and then disabled. **PL** is a platform admin; **PA-W**, **PA-O** portal admins; **EX** an executor; **CT** a controller. Texts named by a key are those of `spec.md` 4.10, in `uk` and `en`.

## Criteria

**AC-01** (P1) ← D-01, D-02, D-03, STF-02, STF-03, ADM-01
- Given three pending requests made for city O, for `EXECUTOR`, `CONTROLLER` and `PORTAL_ADMIN`
- When PL approves each with `cityId` of W (the executor with one unit of W), and each person sets a password and signs in with 2FA
- Then each approval is 200 with the role and city W, the unit named and `ACTIVE`; the usual approval email, audit row and events exist; each person signs in, and none could before the approval.
- Observed by: API.

**AC-02** (P1) ← D-02, STF-03, ROLE-02
- Given EX, CT and PA-W with roles in W
- When PA-W changes the role of CT to `EXECUTOR` with a unit of W and the units of EX; PA-W lists staff, blocks, unblocks and resets 2FA of EX; PA-O and CT try a role change of EX; and, after W is opened, PA-W changes the units of EX
- Then both changes of PA-W before the opening are 403 `FORBIDDEN` with no change, audit row or event (O-1); the list holds the executors and controllers of W only, and block, unblock and reset are 200; PA-O and CT get 403; after the opening the change is 200.
- Observed by: API (permission cases); unit (approver against city state, also an approval by PA-W).

**AC-03** (P1) ← D-01, STF-01, ADM-01
- Given city W and an anonymous caller
- When `POST /staff/access-requests` is sent for each of the four roles with W (an executor with a real unit ID of W) and the same with an ID of no city
- Then each pair has the same status 400, code `VALIDATION_FAILED` and field errors (`cityId` `INVALID`); no request is stored and no email sent; W is not in the public city list, and its public districts, `units`, `categories`, `limits` and `rejection-reasons` answer 404.
- Observed by: API; unit (the public path never asks for waiting cities).

**AC-04** (P1) ← D-04, D-05
- Given cities W and D
- When `GET /internal/prepared-cities` and the five internal reads of the catalog are called with each service token
- Then the waiting list answers 200 to the catalog and identity tokens and 401 to every other or none; `units` of W answers identity 200 with every unit of an active district `active: true`, and complaint and notification 404; `structure`, `filters`, `file-limits` and `submission-rules` of W answer their callers 404; every read of D answers as before this slice.
- Observed by: API; contract (identity to geo and to catalog); unit (audience and `active`).

**AC-05** (P2) ← D-03, D-05, D-07, STF-03, STF-06
- Given EX of city O with a complaint in progress, and CT of city O
- When PL changes EX to `EXECUTOR` in W; tries roles in N and in D; tries an executor of W with a unit of O; and saves a controller, a portal admin and an executor of W while the catalog does not yet know W
- Then the move is 200 and the complaint of EX returns to the queue of O; N and D give 400 `cityId` `INVALID`; the unit of O gives 400 `unitIds` `INVALID`; without units the controller and portal admin are saved and the executor is refused with 400 `unitIds` `INVALID`; a refusal changes nothing.
- Observed by: API; unit (the catalog without the city).

**AC-06** (P2) ← D-04, ADM-01
- Given a role change and an approval for W, with stand-ins for `geo-service` and `catalog-service`
- When the waiting list is unreachable, times out, redirects, answers 401, 404 or a wrong shape; or the public list or, for an executor, the units cannot be read
- Then the answer is 502 `UPSTREAM_UNAVAILABLE` within 4 seconds of all readings together, nothing is saved, audited, mailed or published and the request stays pending; with the waiting list failing, a save for city O succeeds and the public form answers as before; the portal shows `problem.temporary` and keeps the form.
- Observed by: unit; Storybook (the message).

**AC-07** (P2) ← D-03, D-05, ADM-04, ADM-06
- Given EX and CT in W, EX with units in both districts
- When a second map is published that replaces one district with a new one and the catalog has read it; then W is opened while the catalog's row of it is held, PL saves a unit of the new district for EX, the row is released, and a resident sends a complaint that routes to that unit
- Then the unit of the vanished district is `INACTIVE`, EX keeps it and giving it to another person is 400; the new unit can be given before the opening, during the hold (200) and after; the opening changed no role or unit; the complaint is assigned to the unit of EX, who can take it.
- Observed by: API; unit.

**AC-08** (P2) ← D-04, D-05
- Given EX, CT and PA-W in W, signed in, and a staff member of D
- When each of W reads `GET /staff/me`, the complaint lists, the filter lists and a complaint of city O, CT and PA-W the statistics, and PL the staff accounts
- Then a complaint of city O answers each of them as one that does not exist; the city of W has `enabled: false` and `awaitsOpening: true` and that of D `enabled: false` without `awaitsOpening`; lists are 200 and empty; the filters are 200 with empty units, categories and districts; statistics are 200 with zero figures and `breakdown` null; unit names of W are given; when the waiting list cannot be read for a screen the answer is still 200, without the field.
- Observed by: API; unit; contract.

**AC-09** (P1) ← D-01, D-02, D-03, D-04, STF-03
- Given the staff portal in `uk` and `en` with mocked answers: an open, a disabled, a waiting city with a map and one without
- When PL and PA-W open "Change role" and the review of a request, and the header, cards, filters and statistics city field are shown
- Then PL is offered the open cities and the waiting one with a map, as `awaitsOpening`, not the one without a map; its units are named "{department}, {district}", without those of hidden districts; while the catalog answers 404, `unitsNotReady` with "Try again" and an executor cannot be saved; while the admin city list fails, `waitingCitiesUnknown` with "Try again"; PA-W sees `noRoleWaiting`, cannot save or approve, and can reject and block, and with the city on the public list can save; the waiting city is never "(disabled)", the disabled one still is; the request access page offers the public cities only.
- Observed by: Storybook.

**AC-10** (P3) ← D-06, D-07, DOC-05, NFR-01
- Given the interface texts and the help in `uk` and `en`
- When they are read and the opening dialog is shown
- Then the texts of `spec.md` 4.10 and the help changes of 4.11 are in both languages word for word, the names in bold are interface texts, and the dialog shows `openText` with no counts and asks for nothing new from any service.
- Observed by: unit (text and help checks); Storybook (the dialog).

## Non-functional

**AC-NFR-01** (P2) ← NFR-02, NFR-03
- Given the header, cards, requests, both role forms with a waiting city (name of 80 characters), their "not ready", load-failure and portal admin states, and the panel texts, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no A or AA violation without an opt-out; nothing needs sideways scrolling; "Try again" and the unavailable buttons are reached by keyboard and the reason is tied to them; no state is told by colour alone.
- Observed by: Storybook.
