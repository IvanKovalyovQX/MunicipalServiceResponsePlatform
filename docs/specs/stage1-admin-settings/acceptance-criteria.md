# Acceptance criteria: stage1-admin-settings (slice 8b-1)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion. The approval also confirms D-02 to D-05.

## Test conditions

- As in the criteria of 8a-1: a local or disposable environment with `db:seed` and `SEED_SECOND_CITY=true`; City A "Test City" (`11111111-1111-4111-8111-111111111111`) with districts West and East, and City B, the second seeded city; panel `http://localhost:5175`, portal `http://localhost:5174`; the same people PL, PA-A, CTRL-A, EX-W, R1, R2; one browser profile per person; testers may stop or start a service and read any table; API calls by hand as described there.
- Each criterion starts from the initial settings of City A: `resolutionHours` 336, `reopenWindowHours` 168, `complaintsPerDay` 10, `maxPhotos` 5, `maxPhotoBytes` 10485760, `maxVideos` 1, `maxVideoBytes` 104857600, and from residents with no complaint submitted today unless it says otherwise. 1 MB = 1,048,576 bytes.
- Testers who share an environment change the settings of City A one at a time and restore them.
- Only for AC-02 may a tester change rows of `setting` by hand, and only for AC-06 the `closed_at` and `reopen_until` of one closed complaint.
- "Nothing changes" means: no row of `setting` or `catalog_audit_log` differs.

## Criteria

**AC-01** (P1) ← ADM-08, ROLE-01, ROLE-02, ROLE-04, D-06, D-07, D-14
- Given a guest, R1, EX-W, CTRL-A, PA-A and PL
- When each calls `GET` and `PUT /admin/cities/{A}/settings` (the `PUT` with the initial values as `seen` and `resolutionHours` 720 in `wanted`; PL only the `GET`), each staff member opens `/cities/{A}/settings` in the panel, PL sends that `PUT` without `x-msrp-csrf`, calls `GET` and `PUT` for the unknown city `00000000-0000-4000-8000-000000000000`, and calls `GET /cities/{A}/settings`
- Then the guest and R1 get 401 `UNAUTHENTICATED` and EX-W, CTRL-A and PA-A 403 `FORBIDDEN` on both; PL gets 200 with the initial values; EX-W, CTRL-A and PA-A see "No access"; a signed-out PL who opens the page address and signs in lands on it; the `PUT` without the header gets 403 `CSRF_REJECTED`; the unknown city gets 404 `NOT_FOUND`; the public address gets 404; nothing changes. By an automated test, a city that is not published answers 404 to both.

**AC-02** (P2) ← ADM-08, D-03, D-07, D-12, D-15
- Given PL on the categories of City A
- When PL follows "Settings", reloads, switches to `en` and back to `uk`, follows "Routes" and back, opens the settings of the unknown city, opens the page while `catalog-service` is stopped and chooses "Try again" after the start; then a tester sets `resolution_hours` to 36, `max_photo_bytes` to 1500000 and `complaints_per_day` to 500, and PL reloads, changes only the reopening window to 10 and saves
- Then the page shows the three groups with their sentences of 4.4 and 14, 7, 10, 5, 10, 1, 100 with units and range hints; the reload stays; the links lead to the pages of the same city; the unknown city shows "This city does not exist." and "All cities"; the stopped service gives an error with "Try again", which then shows the page. After the change by hand, the deadline field is empty with "Stored now: 36 hours, not a whole number of days. It stays until you enter a new value.", the photo size field is empty with the same kind of text for 1500000 bytes, and the daily limit shows 500; the save succeeds, `reopen_window_hours` is 240, the three other values are still 36, 1500000 and 500, and the audit row names only `reopenWindowHours`.

**AC-03** (P1) ← ADM-08, D-02, D-08, D-09, D-11
- Given PL on the settings of City A
- When PL enters 365, 90, 100, 20, 50, 5, 256 (deadline, window, daily limit, photos, photo MB, videos, video MB) and saves; reloads; then enters 1 in all seven fields and saves; then saves again without a change
- Then each save shows "Saved" of 4.4 with the name of the city in the language of the page; after the first the API gives 8760, 2160, 100, 20, 52428800, 5, 268435456 and the reload shows the entered numbers; after the second 24, 24, 1, 1, 1048576, 1, 1048576; the third changes nothing; City B keeps its values.

**AC-04** (P1) ← ADM-08, D-02, D-08, D-09, D-16
- Given PL and City A
- When PL sends, each time with the right `seen` and together with the valid change `complaintsPerDay` 20 (for the daily limit itself: together with `maxPhotos` 6): `resolutionHours` 0, 8784 and 25; `reopenWindowHours` 0 and 2184; `complaintsPerDay` 0 and 101; `maxPhotos` 0 and 21; `maxPhotoBytes` 0, 53477376 and 1572864; `maxVideos` 0 and 6; `maxVideoBytes` 0 and 269484032; then `maxPhotos` as `-1`, `2.5`, `"3"` and `null`; a `wanted` without `maxVideos`; a `seen` that is absent; an extra field; and on the page types 366 as deadline, `7,5` as window, leaves the daily limit empty and enters 20 photos, and saves
- Then every call gets 400 `VALIDATION_FAILED`; `errors` names `wanted.<that field>` with `INVALID`, for the missing field `wanted.maxVideos` `REQUIRED`, for the absent `seen` `REQUIRED`, and none for the extra field; a request with `maxPhotos` 21 and `maxVideos` 6 names both. The page shows "Enter a whole number from 1 to 365." and "Enter a whole number from 1 to 90." at their fields and "Fill in this field." at the daily limit, focuses the first, keeps what was typed. In every case nothing changes, the valid values included.

**AC-05** (P1) ← SLA-05, SLA-01, SLA-04, D-13, D-17
- Given in City A an `OPEN` complaint W1 and a `CLOSED` complaint W2 of R1, both made with the 14-day deadline, W2 still within its window
- When PL sets the deadline to 30 days, R2 submits N, PA-A transfers W1 to another category, and R1 reopens W2
- Then the deadline of N is 720 hours after its submission, that of W2 720 hours after its reopening, and that of W1 is still 336 hours after its submission.

**AC-06** (P2) ← LIF-09, D-13, D-17
- Given in City A a complaint C1 of R1 closed with the 7-day window, and a complaint C0 of R1 changed by hand to `closed_at` 10 days ago and `reopen_until` empty (as closed before 6b)
- When R1 tries to reopen C0; PL sets the window to 30 days; EX-W closes C2 of R1; R1 tries to reopen C0 again
- Then the first try gets 409 `REOPEN_WINDOW_EXPIRED`; R1 sees for C2 an end 720 hours after its closing, and for C1 still the one 168 hours after its closing; the second try on C0 reopens it.

**AC-07** (P2) ← CMP-10, CMP-03, LIF-05, D-03, D-13, D-17
- Given in City A an `OPEN` complaint S with 3 photos; R1 with 2 complaints submitted today; EX-W with a complaint Z in progress and 3 ready evidence photos uploaded
- When PL sets the daily limit to 2 and R1 submits; PL sets it to 3 and R1 submits; PL sets photos to 2 and videos to 2; R2 submits with 3 photos, then with 2 photos and 2 videos; EX-W closes Z with 3 photos, then with 2
- Then R1 gets 429 `DAILY_LIMIT_REACHED`, then succeeds; the submission and the closing with 3 photos get 422 `MEDIA_LIMIT_EXCEEDED` and save nothing, the files stay usable; those with 2 photos succeed, the 2 videos included; S keeps its 3 photos; a newly opened form shows 2 photos and 2 videos.

**AC-08** (P2) ← CMP-03, LIF-05, D-13, D-17
- Given R2 and EX-W in City A, and R2 with an upload permitted for a photo of 3,000,000 bytes, not yet completed
- When PL sets the photo size to 1 MB and the video size to 2 MB; R2 and EX-W each ask to upload a photo of 1,048,577 bytes, a photo of 1,048,576 bytes and a video of 2,097,153 bytes; R2 then completes the earlier upload and submits a complaint with that file; PL sets the photo size to 20 MB and R2 asks for a photo of 15,000,000 bytes
- Then the files over the limit get 422 `MEDIA_LIMIT_EXCEEDED` with `size` `INVALID`, those of 1,048,576 bytes are permitted; the earlier file becomes `READY` and is accepted in the complaint; a newly opened form shows 1 MB and 2 MB; the last request is permitted.

**AC-09** (P2) ← ADM-08, D-10
- Given two admin windows A and B on the settings of City A
- When A sets the deadline to 30 days and saves; B, which has typed 20 as daily limit, leaves the window, returns to it and saves; B then enters 20 again and saves; by an automated test, two different changes with the same `seen` are sent at once
- Then B's first save gets 409 `VERSION_CONFLICT`, "The settings have changed in the meantime. Nothing of yours was saved. Check the current values.", nothing changes and B shows 30 days and daily limit 10; B's second save succeeds and the deadline stays 30 days; of the two simultaneous changes one gets 200 and one 409, and only the values of the one that got 200 are stored.

**AC-10** (P2) ← ADM-10, D-11, invariant 7
- Given PL and City A
- When PL saves the deadline 30 days and the photo size 20 MB in one save, saves once more unchanged, sends a refused change (0 photos) and a stale one
- Then `catalog_audit_log` has exactly one new row: `entity_type` `SETTINGS`, `entity_id` and `city_id` City A, `action` `changed`, PL's staff ID, the time, `old_value` `{"resolutionHours": 336, "maxPhotoBytes": 10485760}`, `new_value` `{"resolutionHours": 720, "maxPhotoBytes": 20971520}`. By an automated test, when the record cannot be written, no setting changes.

## Non-functional

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03, DOC-05, D-15
- Given City A, the panel in `uk` and in `en`, a window 360 px wide (360 x 640 for a failed save), keyboard only
- When PL goes from the categories to "Settings", saves a change, saves two wrong values, gets a conflict and a general failure, and opens the help files
- Then every new text is in the chosen language and equals 4.4; nothing needs horizontal scrolling, with the four city links included; every control works by keyboard; each field is named with its setting and unit, its range hint and error are announced with it, and each group sentence with its group; messages are announced; after a save or a 409 the focus is on the screen heading and the message is in the window; after a wrong value on the first wrong field; after a general failure the focused button is in the window; when the pressed button has gone (a reading that fails after a save, a city found unknown, a successful "Try again") the focus is on the screen heading; new stories have no axe A or AA violation; `settings.md` exists in `uk` and `en` with the content of 5.7.

**AC-NFR-02** (P2) ← CMP-03, D-02, D-18
- Given City A on the local stack with 20 photos of 50 MB and 5 videos of 256 MB set through the page, and the standard time and memory limits of processing; the two large files have their size from picture data, not from added bytes (at most 5% padding)
- When R1 uploads a JPEG photo of 50,000,000 to 52,428,800 bytes and 90 to 100 megapixels, and a 4K video of 290 to 300 seconds of 250,000,000 to 268,435,456 bytes; then submits one complaint with 20 photos and 5 short videos
- Then both large files become `READY`, and the complaint with 25 files is accepted and R1's own page of it shows them.
