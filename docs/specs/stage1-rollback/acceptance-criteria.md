# Acceptance criteria: stage1-rollback (slice 9b-2)

Terms are those of `spec.md`: current `0a346df`, older `176750b`, one disposable system whose names start with `msrp-bktest-`, never a `msrp-*-1` container. No criterion starts before the checks of spec 4.1 have passed.

**Data "T"** (made on the current version, spec 4.2): the restored story system; reason "Rollback trial" (uk "Проба відкату") added, "Duplicate" renamed to "Duplicate (trial)", "Spam" disabled; **C-O** rejected with "Duplicate" before the rename; **C-A** rejected with the added reason, its email delivered; **C-W** rejected with the added reason while `notification-service` was stopped, its email not sent. All reason journeys of spec 4.2 step 5 passed. Then every service was stopped and snapshot S1 taken.

## AC-01 The older version works on the current database (P1) ← TESTING 9, NFR-07, LIF-07, NOT-07, invariant 1, D-01, D-03, D-06, D-07, D-08

- **Given** T
- **When** the platform folder is taken to `176750b` by steps B1 to B4 of spec 4.3, without `infra:up`
- **Then** `pnpm db:migrate` exits 0, the databases and buckets equal S1 exactly, and all seven services answer ready
- **And** it is really the older version: every process that `start` has written down is alive and runs from the platform folder, which is at `176750b`; before the start no service or application port of the trial answered; `GET /api/v1/admin/cities/{cityId}/rejection-reasons` of a signed-in platform admin answers 404
- **And** the author of C-W receives exactly one rejection email, which names "Проба відкату"; the resident cookie of before answers 200 on `/me`; the staff cookie, used within 30 minutes of its last use, answers 200 on `/staff/me`; the executor and the platform admin sign in with password and authenticator code
- **And** by API: the public reason list is, in order, "Not a municipal problem", "Duplicate (trial)", "Insufficient information", "Rollback trial"; C-O still says "Duplicate"; a guest reads the map file, searches an object and reads a public complaint; a new resident registers, submits a complaint with a photo, receives the "received" email, follows a public complaint and deletes the account; a portal admin approves a complaint and decides an access request; the executor takes and closes a complaint with one evidence photo (`CLOSED`, the closing email arrives), rejects one with "Rollback trial" and one with "Duplicate (trial)" (`REJECTED`, each email names that reason), and a rejection with the code of "Spam" answers 400 `VALIDATION_FAILED`; the platform admin renames the category "Road surfacing" to "Road surfacing (trial)" and changes the reopening window from 168 to 192 hours (7 to 8 days)
- **And** from the second folder, while the older services run, `pnpm backup:create` and `pnpm backup:check` exit 0, and no proof fails or says `NOTHING TO CHECK`

## AC-02 The older portal and admin panel work with the newer data (P2, UI) ← D-03, D-08, P-8

- **Given** the running older version of AC-01 in Chromium; the sessions of the executor in the portal and of the platform admin in the panel, made on the current version less than 30 minutes ago; a complaint of the trial that the executor has taken; interface language English
- **When** the older `service-portal` and `admin-panel` run, both pages are reloaded with these sessions, and afterwards an independent tester signs in to both
- **Then** the reloaded pages show the signed-in person without a new sign-in (shown by the trial)
- **And** (seen by the tester) the rejection dialog offers "Rollback trial" and "Duplicate (trial)" and not "Spam"; rejecting with "Rollback trial" and a comment shows the complaint as rejected with that reason; the page of C-O shows "Duplicate"
- **And** the panel has no rejection reasons page and neither application has Help; in the panel the platform admin changes "Reopening window, days" from 8 back to 7, and 7 is still shown after a reload

## AC-03 The way forward keeps everything (P1) ← TESTING 9, NFR-07, LIF-07, D-01, D-07

- **Given** snapshot S3, taken after AC-01 and AC-02 with all services stopped
- **When** the platform folder returns to `0a346df` by steps F1 and F2 of spec 4.3
- **Then** `pnpm db:migrate` exits 0, the databases and buckets equal S3 exactly, and all seven services answer ready; the processes run from the platform folder at `0a346df`, no process of the older version is left, and the address of the reasons that gave 404 answers 200
- **And** every reason has the ID, version, name and state that it had in S1; C-O says "Duplicate", C-A and C-W "Rollback trial"; the complaint closed and those rejected on the older version have the same status, evidence and reason; the changed category name and the window of 168 hours are in effect; no email from before the switch arrives a second time
- **And** the platform admin renames "Rollback trial" to "Rollback trial 2", which keeps its ID, gets the next version and is in the public list under the new name; the catalog audit log holds its earlier entries unchanged plus this one
- **And** the comparisons S1 to S3 and S3 to S5 of spec 4.4 show no unexplained difference, and every `msrp-*-1` container has the ID, start time and state that it had before the trial, and no volume outside the names of the trial was added, removed or recreated

## AC-04 The instruction and the record (P2) ← TESTING 9, D-02, D-04, D-05, D-09, D-10

- **Given** the finished trial and a reader with only a checkout of the current version with these documents
- **When** the reader opens `docs/app-core/BACKUP.md` section 5 and follows its link
- **Then** `docs/app-core/ROLLBACK.md` holds the nine parts of spec section 5: when to go back and when to restore; when the steps apply; the commands back and forward with real names, none of them `infra:up`, `infra:down` or `env:start`; backups while back; how to see that it worked; what is missing and who is told; the limits, naming the steps back over 8a-1, 8a-2 and 8b-1 as not tried; and the record
- **And** the record has one row with date, both commits, last migration, data, the result of each journey back and forward, the comparison result, the duration of each switch and the defects found; below it every step of spec 4.6 that was not run as written; it says "passed" only if AC-01 to AC-03 passed
- **And** the "Before launch" list of `SLICES.md` says that every release with a migration repeats this trial; no file of `apps/`, `services/` or `packages/` has changed
