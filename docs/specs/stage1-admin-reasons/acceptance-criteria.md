# Acceptance criteria: stage1-admin-reasons (slice 8b-2)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- A local or disposable environment with `db:seed` and `SEED_SECOND_CITY=true`. City A "Test City" (`11111111-1111-4111-8111-111111111111`) and City B, the second seeded city. Panel `http://localhost:5175`, portal `http://localhost:5174`.
- PL platform admin, PA-A portal admin, CTRL-A controller, EX-W executor, residents R1 (author) and R2 (follower); one browser profile per person. Two admins at once: two profiles, both PL.
- City A starts with four enabled reasons: "Spam" / "Спам" (`SPAM`), "Not a municipal problem" (`NOT_MUNICIPAL`), "Duplicate" / "Дублікат" (`DUPLICATE`), "Insufficient information" (`INSUFFICIENT_INFORMATION`). Reasons cannot be deleted, so a criterion that counts them starts from a fresh seed. Testers who share an environment change the reasons of City A one at a time and restore names and states.
- PL uses the panel in `en` unless a criterion says otherwise.
- Testers may stop or start a service and read any table. Only for AC-07 may a tester change rows of `rejection_reason` by hand.
- Admin API calls by hand go to the gateway with a signed-in staff cookie, `Origin: http://localhost:5175` and `x-msrp-csrf: 1`.
- "Nothing changes" means: no row of `rejection_reason` or `catalog_audit_log` differs.

## Criteria

**AC-01** (P1) ← ADM-08, ROLE-01, ROLE-02, ROLE-04, D-11
- Given a guest, R1, EX-W, CTRL-A, PA-A and PL, and the reason "Duplicate" of City A with its `id` and `version`
- When each calls `GET` and `POST /admin/cities/{A}/rejection-reasons` and `PUT /admin/rejection-reasons/{id}` with otherwise valid data (PL only the `GET`); each staff member opens `/cities/{A}/rejection-reasons` in the panel; a signed-out PL opens that address and signs in; PL sends the `POST` without `x-msrp-csrf`, calls `GET` for the unknown city `00000000-0000-4000-8000-000000000000` and `PUT` for the unknown reason of the same ID; and anybody calls the public `GET /cities/{A}/rejection-reasons`
- Then the guest and R1 get 401 `UNAUTHENTICATED` and EX-W, CTRL-A and PA-A 403 `FORBIDDEN` on all three; PL gets 200 with the four reasons, each with `id`, `name`, `enabled`, `version` and no code; EX-W, CTRL-A and PA-A see "No access"; PL lands on the page after sign-in; the `POST` without the header gets 403 `CSRF_REJECTED`; the unknown city and reason get 404 `NOT_FOUND`; the public list gives only `code` and `name` of the enabled reasons; nothing changes. By an automated test, for a city switched off after it was published the three admin operations answer 404 and the public list still answers.

**AC-02** (P2) ← ADM-08, D-01, D-03, D-12
- Given PL on the categories of City A, with "Duplicate" disabled
- When PL follows "Rejection reasons", reloads, switches to `en` and back to `uk`, follows "Settings" and back, opens the page of the unknown city, and opens the page while `catalog-service` is stopped and chooses "Try again" after the start
- Then the page shows the title "Rejection reasons: Test City", the five links with "Rejection reasons" marked as current (each of the five pages of the city shows the same links in this order, with itself marked), notes 1 and 2 of 4.3, "Add reason", and the four reasons in their order with "Enabled" or "Disabled" ("Увімкнена" / "Вимкнена") as text; "Duplicate" offers "Edit" and "Enable", the others "Edit" and "Disable"; no card offers deletion or a change of order or shows a code; the reload stays; the unknown city shows "This city does not exist." and "All cities"; the stopped service gives an error with "Try again", which then shows the page. The loading and empty states are proved by stories.

**AC-03** (P1) ← ADM-08, LIF-07, NOT-03, HIS-06, HIS-07, D-07
- Given an `OPEN` complaint C of R1 in City A, made visible by moderation and followed by R2, who uses `en`; R1 uses `uk`
- When PL adds the reason "Приватна територія" / "Private property", and PA-A or EX-W opens the rejection form of C, chooses it, enters a comment and confirms
- Then PL sees "Reason added: Private property." and the reason stands last and enabled; the form offers it after the four; C is `REJECTED`; within 2 minutes R1 gets the rejection email with "Причина: Приватна територія" and R2 the follower's email with "Reason: Private property", both without the comment; R1's page, R2's followed view and the staff card show the name. An automated test proves that the code of the added reason matches `^[A-Z0-9_]{1,64}$` and that its `complaint.rejected.v1` passes the event check.

**AC-04** (P2) ← ADM-08, D-06
- Given City A with "Duplicate" disabled
- When PL adds, in turn: an empty English name; a name of 1 character; of 81 characters; the names `  СПАМ ` / "Other"; "Інше" / "duplicate"; and then names of exactly 2 and exactly 80 characters; then adds `  Приватна   ділянка  ` / `  Private   plot  `; and renames "Spam" with the English name "not a MUNICIPAL problem"
- Then each wrong attempt is refused at its field with "Fill in this field.", "The name is too short: use at least 2 characters.", "The name is too long: use at most 80 characters." or "A reason with this name already exists. If it is disabled, enable it." (API: 400 `VALIDATION_FAILED` with `name.en` `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, or 409 `CONFLICT` with `name.uk` or `name.en` `REUSED`), everything typed stays and nothing changes; the two exact-limit additions succeed; the names with extra spaces are stored as `Приватна ділянка` / `Private plot`. The names of 2 and of 80 characters added in City A are accepted in City B as well.

**AC-05** (P2) ← LIF-07, HIS-06, HIS-07, D-04, D-08
- Given in City A a complaint C1 of R1, followed by R2, and an `OPEN` complaint C2 of R1; `notification-service` stopped; EX-W or PA-A has rejected C1 with "Duplicate" and has the rejection form of C2 open with "Duplicate" chosen
- When PL opens "Edit" of "Duplicate", saves "Повтор" / "Repeated report", the open form of C2 is then sent, and `notification-service` is started
- Then the edit dialog showed the rename note of 4.3 and PL sees "Changes saved: Repeated report."; C1 keeps "Дублікат" / "Duplicate" on R1's page, in R2's followed view, on the staff card and its history, and in its two emails sent after the start; C2 is rejected with "Повтор" / "Repeated report" on R1's page, on the staff card and its history, and in R1's email; a newly opened form offers the new name; no email or notice is caused by the rename itself.

**AC-06** (P2) ← ADM-08, LIF-07, D-03, D-09
- Given in City A a complaint C0 already rejected with "Spam", and EX-W or PA-A with the rejection form of an `OPEN` complaint C open, "Spam" chosen and the comment "реклама" typed
- When PL chooses "Disable" on "Spam" and cancels; chooses it again and confirms; the form of C is then sent without choosing again; and later PL chooses "Enable"
- Then the dialog is titled "Disable the reason?" with the text of 4.3 and the name, and "Cancel" changes nothing; after confirming, PL sees "Reason disabled: Spam.", the card says "Disabled", the public list and new forms no longer offer it; the sending is refused with "This reason is no longer available. Choose another one.", the comment stays, C is unchanged, and a rejection through the API with code `SPAM` gets 400 `VALIDATION_FAILED` for `reason`; C0 still shows "Spam" on its author's page and on the staff card; "Enable" needs no confirmation, shows "Reason enabled: Spam.", and the reason is offered again in its old place.

**AC-07** (P1) ← ADM-08, LIF-07, D-02, D-10
- Given City A where PL has disabled three reasons, so that only "Spam" is enabled
- When PL confirms "Disable" on "Spam"; then enables "Duplicate" so that two are enabled; by an automated test, two requests disable "Spam" and "Duplicate" at the same time; and afterwards a tester disables all reasons of City A by hand and PL reloads and enables one
- Then the first try shows in the open dialog "This is the last enabled reason, so it cannot be disabled: without a reason no complaint can be rejected. Enable or add another one first." (API: 409 `CONFLICT`, `errors` `enabled` `INVALID`), nothing changes and staff can still reject with "Spam"; of the two simultaneous requests one gets 200 and the other that 409, and one reason stays enabled; after the change by hand the page opens with four "Disabled" reasons and the enabling succeeds.

**AC-08** (P2) ← ADM-08, D-10
- Given two admin windows A and B on the reasons of City A, and B with the edit dialog of "Spam" open
- When A renames "Spam" to "Unsolicited advertising", B's page reads the list again after the connection returns, and then B, in the dialog opened before, saves the name "Junk"; B opens the reason again, saves without a change, then starts another save while `catalog-service` is stopped; by an automated test, two `POST` requests with the same names are sent at once
- Then B's first save gets 409 `VERSION_CONFLICT`, its dialog closes and it shows "The reason has changed in the meantime. Nothing was saved this time. Check the current data." above the list with "Unsolicited advertising"; "Junk" is not stored; the save without a change shows "Changes saved: Unsolicited advertising." and nothing changes, `version` included; when the next save starts that message disappears, and the dialog stays open with everything typed and the general problem text; of the two simultaneous additions one gets 201 and one 409 `CONFLICT`.

**AC-09** (P1) ← ADM-08, LIF-07, NOT-03, D-01, D-07, D-11
- Given, by automated tests, a catalog of the previous version with the initial reasons of two cities, one reason of one city disabled by hand
- When migration `0004` runs; the synchronisation runs; PL then renames one reason, disables another and adds a third, and the synchronisation runs again; the insert of the previous version (without `id` and `version`) is executed for a city that has no reasons; and a row with the code `added-1` is inserted by hand
- Then after the migration every reason keeps code, name, position and state and has a unique `id` and `version` 1; the runs overwrite, add and revive no reason of these cities; the insert of the previous version succeeds and its four reasons get IDs and can be managed; after the migration the public list and `submission-rules` answer as before it; the row `added-1` is refused; running the migration again changes nothing.

**AC-10** (P2) ← ADM-10, D-10, invariant 7
- Given PL and City A
- When PL adds a reason, renames it, disables it, enables it, saves it once unchanged, has an addition refused as a duplicate and a change refused as stale
- Then `catalog_audit_log` has exactly four new rows for this reason, `created`, `updated`, `disabled`, `enabled`, each with `entity_type` `REJECTION_REASON`, `entity_id` the reason, `city_id` City A, PL's staff ID, the time, and `name` and `enabled` as old and new values (no old value for `created`); refused and unchanged requests add no row. By an automated test, when the record cannot be written, the reason does not change, and an `UPDATE` or `DELETE` of these rows is refused.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-05, D-12, D-13
- Given City A, the panel in `uk` and in `en`, a window 360 px wide, keyboard only, and a reason name of 80 characters without a space
- When PL goes to the page, adds with a field error, edits, disables, tries to disable the last enabled reason, enables, and gets a conflict
- Then every new text is in the chosen language and equals 4.3; nothing needs horizontal scrolling, with the five city links and the long name included; every control works by keyboard, a dialog takes the focus and gives it back, or, when the used button has gone, puts it on the heading of the screen; errors, refusals and results are announced; card buttons name their reason ("Edit: Spam"). By automated tests: the stories of the page have no axe A or AA violation, and `rejection-reasons.md` exists in `uk` and `en` with the headings and content of 5.8.
