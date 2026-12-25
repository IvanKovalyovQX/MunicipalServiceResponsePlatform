# Tester B: validation and impact regression, stage1-media

Date: 2026-12-25 (copy clock). Verdict: **ACCEPTED**. Blockers: 0. Defects: 0. SPEC-ISSUE / usability concerns: 4.

## 1. Build and environment

- Uncommitted working tree against HEAD, acceptance copy `b` (gateway 4600, media 4606), its own databases, buckets and scanner.
- API driven through the gateway with kit clients; existing screens in headless Chromium.
- State at the end: media-service and the copy's scanner running again (readiness 200), no job container left. No database rows changed by hand. Test accounts and files created by the runs remain in copy `b`, including one blocked test executor.
- Tooling note: the first scripts (`gen.sh`, `lib.mjs`, `s1.mjs`, `charter.mjs`, `probe.sh`, `cols.mjs`) were written to the scratchpad folder with shell heredocs. The guard hook then refused a shell command that changed files, and the Write tool refused the scratchpad. Later scripts are in `reviews/acceptance-state/stage1-media/test-b/`.

## 2. Validation

| Journey | Role | Completed | Evidence and friction |
|---|---|---|---|
| Report with 3 photos (JPEG with GPS, tiled HEIC, WebP) and a video | Resident | Yes | All `READY` in 6 s, each with a preview. Removing one gave 204, then 404 |
| Sign out, come back, sign in | Resident | Yes, if the app kept the IDs | Status and new preview link returned. There is no way to list own files (U-1) |
| Connection lost between steps | Resident | Yes | Complete before sending: 409 "Nothing has been uploaded yet". Cut send: 400, same ticket then accepted. Complete twice: 200 both times, file `READY` |
| Wrong files, then recovery | Resident | Yes | Text, PDF, video as photo, photo as video: `FAILED UNSUPPORTED_FORMAT`. Half JPEG and half MP4: `DAMAGED`. Failed file can be removed. Too large: 422 on `size`; bad city or size: 400 naming the field |
| Reaching the cap | Resident | Yes | 31st file: 429 `RATE_LIMITED`, `Retry-After` 881 s; still 429 right after a removal, as OI-07 states |
| Evidence upload (photo, WebM) | Executor | Yes | Both `READY`. Controller, portal admin, platform admin: 403. `cityId` in the body: 400 |
| Attach, show, release | complaint-service stand-in | Yes | Attach with a failed file: 409 naming `mediaIds[2]`, nothing attached. Attach while the video was processing: 200. Links served `image/jpeg` and `video/mp4`. Release returned the files to the owner with a new expiry and a preview |
| Upload from a real browser on the web origin | Resident | Yes | Ticket, cross-origin form post to storage (204), complete, `READY`, preview shown in an image element (360x480) |

The answers let an application explain most situations: the status, a fixed reason code, the field in error and `Retry-After`. The gaps are U-1 and U-2.

## 3. Impact regression

| Workflow | Result |
|---|---|
| Registration, email confirmation, password reset, sign-in (citizen-web) | PASS. One confirmation email and one reset email |
| Account deletion (citizen-web) | PASS. "Account deleted", sign-in then refused; the uploaded file was removed, owner cleared, no result object |
| Staff access request, approval by portal admin, decision email, set password (portal) | PASS. One "approved" email; units offered (10); new account in the staff list; no page errors and no 5xx |
| Staff sign-in with 2FA | PASS for a seeded admin (recovery code). The new account's 2FA setup was confirmed through the API |
| Map and tiles | PASS. Kyiv districts drawn, tile requests answered 206 |
| Catalog reads (city and unit lists in the portal) | PASS |
| CSRF and gateway | PASS. No CSRF header or foreign origin: 403 `CSRF_REJECTED`; internal paths through the gateway, also with `%2e%2e`: 404; guest: 401 |
| media-service stopped | PASS. Media routes 502 `UPSTREAM_UNAVAILABLE`; city list, the whole staff journey above and account deletion worked. After start the file of the deleted account was removed in about 1 s |

The citizen-web run logged 9 console errors. The ones sampled are 401 responses of signed-out session checks; not compared with the previous release.

## 4. Exploratory charters

- **Charter 1, generated files only.** 16000x3000 panorama (result 4096x768), grayscale, CMYK, 16-bit PNG, progressive JPEG, videos with 90 and 180 degree rotation, variable frame rate WebM with odd size, 3GP, the GPS JPEG, the tiled HEIC and the HDR MOV: all `READY`. Previews viewed for rotation, HEIC and HDR were upright and whole. Results had no location, camera or orientation tag and no audio stream.
- **Charter 3.** Saved form sent again after removal, sign-out, blocking and account deletion: storage accepted it (204) and all four objects were gone from the upload bucket within about 20 s; records unchanged. Old preview links: refused (404) after removal and account deletion; still working after sign-out and blocking until they expire, as spec 4.6 states. A blocked executor got 401 on get and complete.
- **Charter 5, small scale.** 28 short 720p videos of one account. Another account's photo was `READY` in 1.6 s and its video in 2.1 s while 26 of the 28 were still processing. The copy's scanner was stopped for 20 s and started again: files stayed `PROCESSING`, attempts were given back, the waiting photo was `READY` 11 s after the start, and all 28 became `READY` with one attempt each. No out-of-memory kill of the scanner.

## 5. AC cross-check

"Partial" means that the observed part passed and the rest of the criterion was not exercised here.

| AC | Result | Observed |
|---|---|---|
| AC-01 | Partial | Upload to `READY`, expiry and preview; preview size not measured for every file |
| AC-04 | Partial | size 0, missing `cityId`, unknown city |
| AC-09 | Partial | Guest, resident, executor, controller, admins, CSRF, origin, blocked session |
| AC-10 | Partial | Another resident: 404 on get, complete, delete |
| AC-11 | Partial | Cap, `Retry-After`, removal keeps the place |
| AC-13 | Partial | Complete repeated in turn |
| AC-15 | Partial | All seven formats reached `READY` across the runs; colour values and playback by hand not checked |
| AC-16 | Partial | Four of the listed cases |
| AC-18, AC-20 | Partial | Tags and streams of JPEG and MP4 results; previews' metadata not dumped |
| AC-21 | PASS | HDR MOV upright 1080x1920, no rotation flag |
| AC-24 | Partial | Removed, deleted owner, signed out, blocked (not the `FAILED` or expired cases) |
| AC-36 | Partial | Scanner stopped (not paused) |
| AC-47 | Partial | Fairness seen with short videos |
| AC-49, AC-50, AC-51, AC-54 | Partial | Attach, attach with a failed file, other resolution number, links |
| AC-53 | Partial | Release, own preview available again, removal |
| AC-56 | Partial | Attached file: 409; unattached removal: 204 then 404 |
| AC-59, AC-60 | Partial | Deletion in citizen-web, also with media-service stopped |
| AC-NFR-04 | Partial | Copy `b` logs searched for signed-link parameters and the test camera name; media log for test email addresses and "eicar": nothing found |

## 6. Defects

None found.

## 7. SPEC-ISSUEs and usability concerns (not defects against the criteria)

- **U-1 (medium, decide before step 5/6).** There is no way to list one's own unattached files. An application that loses the IDs (closed tab, reinstall, lost upload-request response) cannot show or remove them, yet they hold places of the 30 for up to 24 hours. A resident at the cap then sees only "too many files" with nothing to remove.
- **U-2 (medium, step 5/6).** No public answer gives the city's size limits. The 422 names `size` but not the maximum, so a form cannot say "photos up to 10 MB" without hard-coding a value that ADM-08 makes a setting.
- **U-3 (low).** 429 does not say what occupies the places. `Retry-After` is the only hint, and removing a fresh file does not help for up to 15 minutes (OI-07, accepted). The help text and interface of step 5 need to explain it.
- **U-4 (low).** `TOO_LARGE` covers both bytes and pixel dimensions (DF-05). After the upload was accepted, a resident cannot be told which of the two to change.

## 8. NOT RUN

- Real iPhone and Android files, Motion or Live Photo from a device, playback of results in a current browser by a person: no device.
- RabbitMQ, PostgreSQL, MinIO and Docker outages, AC-62: shared containers must not be stopped; the simulated variants were left to keep within the time box.
- Signature reload of ClamAV under load (only a scanner restart was done); 30 large videos; memory limits.
- Kill of media-service during processing, second instance, cleanup and expiry with short intervals, size and pixel boundaries, EICAR and test signature: left to Tester A's criteria pass by focus.
- Google sign-in and rejection of a staff request: not walked.
- Upgrade and full test suites: out of scope for acceptance.
- AC not in section 5: not exercised.

## 9. Verdict

**ACCEPTED**, 0 blockers. The journeys of residents, executors and the complaint stand-in complete, and no regression was seen in the existing workflows walked. U-1 and U-2 should be decided before the upload screen is built.
