# BA technical review: stage1-admin-settings (slice 8b-1, provisional)

Commit `b86b514`. By reading only: no test was run and no code changed. Statements about tests mean "the test exists", not "it passed today".
Short names: CAT = `services/catalog-service`, CS = `services/complaint-service`, MS = `services/media-service`, GW = `services/api-gateway`.

**Verdict: MINOR QUESTIONS.** The readers are already built and read the database on every request, so a changed value works at once without a restart. Missing are the admin write path, the range checks and the page. Seven decisions are open (section 7); none blocks the architecture.

## 1. Inputs reviewed

- `docs/app-core/`: SLICES (8b), REQUIREMENTS (CMP-03, CMP-10, LIF-05, LIF-09, SLA-01 to 05, STF-06, ANL-04, ADM-06 to 10), README (stages, A6, A10), ARCHITECTURE (settings, API list).
- `docs/PROJECT-SPECIFICATION.md`; specs of media, complaints, moderation, deadline (parts on settings), admin-routes (criteria, backlog).
- Code: CAT (all settings readers, writer, migrations, the three admin stores), CS (submission, closing, reopening), MS (upload, processing, scanner, containers), GW admin routes, the forms in `packages/ui`, `citizen-web`, `service-portal`, the admin panel, contracts, i18n, help, API test configuration.
- Identity code for STF-06.

**Not inspected:** production storage and proxies (none in the repository), MinIO's behaviour when an upload form expires during a transfer, load with larger limits, stage 2 analytics, `reviews/ba-business.*` (not read, by rule).

## 2. Requirement to implementation map

| Requirement | Today | Status |
|---|---|---|
| ADM-08: change numeric settings per city | Table `setting` (CAT `drizzle/0000_catalog.sql:67`), 7 keys, given once per city by `giveInitialData`. No write path, no admin read | NOT IMPLEMENTED |
| SLA-05: deadline configurable, new and reopened only | `submit.ts:87` and `transitions.ts` `reopen` use the setting of the moment and store `due_at`. Existing deadlines do not move | Effect IMPLEMENTED, change NOT |
| LIF-09: window fixed at closing | `transitions.ts` `close` stores `reopenUntil`. A closing without a stored end (made before slice 6b) follows the present setting | Effect IMPLEMENTED |
| CMP-10: complaints per day | `submissions.ts` checks twice, the second time under a lock | Effect IMPLEMENTED |
| CMP-03: counts | `media-rules.ts`, at submission **and at closing** (LIF-05) | Effect IMPLEMENTED |
| CMP-03: sizes | MS `uploads.ts`, at the request for an upload; ceiling 256 MiB | Effect IMPLEMENTED |
| ADM-10: audit | `catalog_audit_log` exists; its `CHECK` allows only `CATEGORY` and `DEPARTMENT` | PARTIAL, needs a migration |
| ADM-08: overdue threshold | No key, no reader | NOT IMPLEMENTED, stage 2 (C-3) |
| ADM-08: rejection reasons | Own table; read by CS and the portal; no write path | 8b-2 |
| STF-06 | Complete in code (section 3.4) | IMPLEMENTED |

### 2.1 Every setting, from the row to its effect

| Key (initial) | Read by | Takes effect | Under way |
|---|---|---|---|
| `resolution_hours` (336) | `submission-rules` to CS | Next submission or reopening | Rules are read once per request, so a request already running (at most 5 s) may save the old deadline. Existing complaints keep theirs, also after a transfer |
| `reopen_window_hours` (168) | `submission-rules` to CS | Next closing | Closed complaints keep the stored end and the date shown to the author. Exception: closings without a stored end |
| `complaints_per_day` (10) | `submission-rules`; public `limits` | Next submission | Lowered below today's count: refused until midnight. Raised: allowed at once. A repeat with the same key still returns the saved complaint |
| `max_photos` (5), `max_videos` (1) | `submission-rules`; public `limits` | Next submission or closing | Submitted complaints keep all files. A draft or evidence over a lowered count is refused with 422 `MEDIA_LIMIT_EXCEEDED`; nothing is lost |
| `max_photo_bytes` (10 MiB), `max_video_bytes` (100 MiB) | `file-limits` to MS; public `limits` | Next request for an upload | The limit is stored with the file (`limit_bytes`), so permitted uploads finish and stay usable |

**Caches.** No service caches settings; the gateway answers `no-store`. Both forms read `limits` with `staleTime: 0` when opened. A form that stays open keeps the old numbers. `citizen-web` reads again on window focus (library default); `service-portal` switches that off (`session.ts:19`).

### 2.2 Hard ceilings and fixed numbers

| Where | Value | Consequence |
|---|---|---|
| `FILE_CEILING_BYTES` (`contracts/src/internal.ts:40`) | 256 MiB per file | A higher value is silently cut. The media spec (OI-03) says "step 8 refuses it on entry" |
| ClamAV (`infra/clamav/clamd.conf`) | 300M stream and file | Above the ceiling, fine |
| Files per complaint or closing: CS `requests.ts:9`, MS `internal.controller.ts:18`, both contracts | 30 | Photos + videos above 30 break a full submission. The complaints spec assigned this bound to step 8 |
| Unattached files per account (MS `PLACES`) | 30, all cities together | A total near 30 leaves no room for failed or removed files, which keep their place for a while |
| Upload permission | 15 minutes | 256 MiB needs about 2.4 Mbit/s of upload, 100 MiB about 0.9 |
| Conversion | 60 s photo, 20 min video; 1 and 2 GiB of memory; output 1 GiB | Bound by the fixed rules (100 megapixels, 5 minutes, 4K), mostly not by file size |
| Gateway JSON body | 16 kB | Files go straight to storage. 30 IDs and 2000 characters fit |
| Links per call | 100 | CS splits larger lists (`file-links.ts`). No limit |

**Texts.** No interface text, email or help article names 14 days, 7 days, 10 complaints, 5 photos, 10 MB or 100 MB as a fixed number. `report.limits` fills in the city's values; the reopening texts show a date. "5 minutes" and "10 to 2000 characters" are fixed product rules. `megabytes()` in `files-field.tsx` rounds down, so a size that is not a whole MB would be shown too low.

## 3. Feasibility and boundaries

### 3.1 Smallest design that fits the existing patterns

1. **Contract.** `GET` and `PUT /admin/cities/{cityId}/settings`, platform admin only. The answer has the seven values in stored units (hours, bytes), like the existing `CityLimits`.
2. **Write.** One `PUT` for the whole form: `{ seen, wanted }`, each with all seven values. Any difference between `seen` and the current values gives 409 `VERSION_CONFLICT`; equal values save nothing and write no audit entry. This is the "seen value" pattern of routes.
3. **CAT.** `settings-admin.ts` (application), `postgres-settings-store.ts`, a controller and a pure `domain/settings.ts` with the ranges. Reuse `inCity` (city lock, 3 s), `writeAudit`, `CallerGuard`, `Checks`. Fill `updated_by` and `updated_at`, which exist and are unused.
4. **Migration `0003`.** Only widen the audit `CHECK` by one entity type, for example `SETTINGS`, with the city ID as `entity_id`. One entry per save, holding only the changed keys. No change to `setting`.
5. **GW.** Two lines in `CATALOG_ADMIN_ROUTES`.
6. **Panel.** Page `/cities/{cityId}/settings`, a fourth item in `CityLinks`, one form. Extend the pattern in `paths.ts`, otherwise sign-in does not return to the page. `TextField` already has `inputMode="numeric"`, so no new shared component.
7. **Texts and help.** `uk` and `en` texts, a new article `settings.md` in both languages.

**No range in the database.** Existing tests and locked criteria set 0 and 1,000,000,000 by SQL (`limits.spec.ts`, stage1-deadline, stage1-media). A stricter `CHECK` would break them. The range belongs to the admin write only; `Math.min` in the readers stays.

### 3.2 Boundaries

Nothing crosses a service boundary: CAT owns the data, CS and MS keep reading through the existing internal calls, and their contracts do not change. No event is needed, because nothing is cached. There is no enterprise split in this repository.

### 3.3 Does it fit one slice?

Yes: 2 services (CAT, GW), 1 application (`admin-panel`), about 10 or 11 criteria: access, page and reading, deadline, window, daily limit, counts, sizes with uploads under way, ranges, conflict, audit, accessibility with texts and help. With rejection reasons (their own list, texts, disabling and order) it would exceed 12. The split is right.

### 3.4 STF-06 check

| Part | Evidence | Status |
|---|---|---|
| Block and unblock by portal admin (own city) and platform admin | `staff-administration.ts` `block`, `unblock`; portal `staff-screen.tsx`; permission matrix | Exists |
| All sessions end | `revokeSessions`, `endChallenges`, `cancelLinks` in one transaction; the gateway has no session cache | Exists |
| Complaints return after a block, or a lost role, city or unit | `staff.access-changed.v1`, CS `receive-event.ts`; `tests/api/src/staff-access-change.spec.ts` | Exists |
| Portal admin returns any complaint in progress, with a comment | `return` in `transitions.ts`; matrix row `release` | Exists |

Nothing required is missing. Two remarks: the block dialog does not say that complaints return to the queue (known, only in the help), and blocking is in the staff portal, not in the admin panel. ADM-09 (all staff) is not a stage 1 slice.

## 4. Conflicts and gaps

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| C-1 | HIGH | **Zero is accepted by the database and does harm.** Both counts 0: no complaint can be submitted (CMP-02) and none can be closed (LIF-05), so work in progress cannot be finished. A size of 0 has the same effect for new files. Daily limit 0: everybody is refused, and the message promises "from midnight", which is false. Deadline 0: every new complaint becomes a priority at the next run of the job. Window 0: nobody can reopen | `media-rules.ts`, `submit.ts:41`, `form-problem.ts` `failureOf`, `transitions.ts` |
| C-2 | HIGH | **Values above the technical limits are accepted and then fail or are cut.** Photos + videos above 30 break full submissions and closings; sizes above 256 MiB are silently reduced. Both checks were promised to step 8 | Section 2.2; media spec OI-03; complaints spec, line 37 |
| C-3 | MEDIUM | **Overdue threshold.** ADM-08 names it as a setting of each city; ANL-04 sets it for each district and department. README puts it in stage 2, SLICES puts "all except email templates" in 8b. Nothing would read it now | REQUIREMENTS lines 188, 215; README stage 2 |
| C-4 | MEDIUM | **Wrong file blamed after a count is lowered.** With the form open and old limits, a refusal for too many photos names the video: `photos.length > limits.maxPhotos` is false for the old number, so the last video is chosen. The portal always names the last file. The resident may remove a valid video. The server stays correct. It was theoretical until now, because nobody could change limits | `packages/ui/src/complaints/form-problem.ts:78`, `apps/service-portal/src/complaints/action-form.ts:137` |
| C-5 | MEDIUM | **Counts and sizes also bind staff.** The same values limit evidence. A lowered count refuses a closing whose evidence is already uploaded. Correct by LIF-05, but the page must say so | `staff-actions.ts:145` |
| C-6 | MEDIUM | **Audit log refuses a third entity type.** A new value without migration `0003` makes every save fail | `0002_department_admin.sql` |
| C-7 | LOW | **Large files are only partly proved.** At 256 MiB the test covers a video that the scanner rejects, not a full conversion. Photos are tested up to 10 MiB | MS `scan.spec.ts` |
| C-8 | LOW | **No version on settings.** With "seen values", a change made and undone in between is not noticed. Harmless here: the admin saves over exactly what they saw | Same as B-02 of 8a-3 |
| C-9 | LOW | **A missing row** gives 503 to readers. The page would show an error, and the admin cannot repair it. Only possible by hand | `postgres-catalog-reader.ts`, `value` |

## 5. Spec and implementation drift

| Place | Says | Code | Rely on |
|---|---|---|---|
| PROJECT-SPECIFICATION 3.1 | "The reopening window is passed on, but nothing reopens" | Reopening works and the window is applied | Code |
| PROJECT-SPECIFICATION 1 | "Not built: moderation, reopening" and "blocking of staff in the admin panel (8b)" | 6b is built; blocking exists in the staff portal | Code. Whether the admin panel needs it too is Q-6 |
| ARCHITECTURE, line 349 | Later `/admin/settings` | Admin routes of a city are `/admin/cities/{cityId}/...` | Code pattern |
| SLICES, 8b | STF-06 `todo` | Built in slices 1 and 6 | Code |

The numbers in PROJECT-SPECIFICATION 3.1 (settings) match `INITIAL_SETTINGS`.

## 6. Regression risks and test impact

1. **Shared API test stack.** Changing settings of City A during the parallel `api` project would break submission, deadline and limit tests. The new file needs its own city and must be in `CHANGE_CATALOG` of `tests/api/playwright.config.ts`, like the other admin files.
2. **Lists that must grow:** permission matrix (2 operations) and the title mapping in `permissions.spec.ts`, `ADMIN_PATHS` in `gateway-bypass.spec.ts`, panel `session.spec.ts`, `scripts/help.spec.mjs`, `complaint-texts.spec.ts`.
3. **Must stay true:** `catalog.spec.ts` expects 404 for the public `/cities/{id}/settings`; the initial values keep `updated_by` empty; a synchronisation never overwrites a changed value.
4. **Contracts.** Additive only: panel to gateway and gateway to catalog. `CityLimits`, `FileLimits` and `SubmissionRules` stay as they are.
5. **Every admin page** gets a fourth link, which touches stories that check the link list, and the 360 px layout.
6. **Rollback.** The older version runs with the widened `CHECK`. The migration must run before the new version starts.

New tests by layer: unit (ranges, stale or same, day and MB conversion); CAT integration (save, conflict, race, audit failure, effect on the three existing reads); contract (two pacts); API (access, one change that reaches a real submission and an upload); stories. If the photo maximum is above 10 MB, one MS test with a photo of that size, and one full conversion of a 256 MiB video.

## 7. Open questions

**Q-1. Confirm the split.**
A: 8b-1 numeric settings, 8b-2 rejection reasons, STF-06 closed as built. B: everything in one slice.
**Recommended: A.** B exceeds 12 criteria.

**Q-2. Which ranges, and is zero allowed?** Technically safe values:

| Setting | Recommended | Hard technical limit |
|---|---|---|
| Resolution deadline | 1 to 365 days | None that matters |
| Reopening window | 1 to 90 days | None that matters |
| Complaints per day | 1 to 100 | None |
| Photos | 1 to 20 | Photos + videos at most 30 |
| Videos | 1 to 5 | See above |
| Photo size | 1 to 50 MB | 256 MB; tested up to 10 MB |
| Video size | 1 to 256 MB | 256 MB; full conversion at 256 MB not tested |

**Recommended: these ranges, no zero.** 20 + 5 stays below 30 without a rule across two fields and leaves room for failed files. If a city must be able to switch videos off, allow 0 for videos only: the servers handle it, but the hint "Video: up to 0, 100 MB" needs a second text in `packages/ui`.

**Q-3. Units on the page.** A: whole days and whole MB (1 MB = 1,048,576 bytes, as in CMP-03), stored as hours and bytes. B: hours and bytes.
**Recommended: A**, and the server accepts only whole days and whole MB. Then the rounding in the resident's form is always exact.

**Q-4. One form or one save per setting, and how are conflicts found?**
A: one form, one save, compared with the values the admin saw; no change to `setting`. B: a version per city, which needs a column. C: each setting separately, which gives seven dialogs.
**Recommended: A.** Two admins who change different settings at once get a conflict message, which is rare and loses nothing.

**Q-5. Overdue threshold.** A: move it to stage 2 with ANL-04 and correct ADM-08 and SLICES. B: store a city value now that nothing uses.
**Recommended: A.** B would show a setting without effect and contradict ANL-04. This changes a requirement text, so the human must agree.

**Q-6. STF-06.** A: accept it as built in the staff portal, trace it to the existing tests, build nothing. B: also a staff page in the admin panel.
**Recommended: A.** B belongs to ADM-09.

**Q-7. The wrong file named after a lowered count (C-4).** A: backlog, as a separate small fix. B: fix it in this slice: read the limits again after such a refusal, in both forms.
**Recommended: A**, because B adds two applications to the slice. Until it is fixed, a resident with an open form may be told to remove the wrong file; reopening the form shows the right numbers.

## 8. Lower-priority notes

- Closings without a stored end follow a changed window. Such rows exist only in databases older than slice 6b; no migration is recommended.
- A value set by hand outside the ranges is still used by the readers. The page should show it, and saving should ask for a valid value.
- The page should state when a change applies: deadline to new and reopened complaints, window to later closings, limits to the next submission, closing or upload.
- Larger limits raise storage and processing time. Production storage is still undecided (PROJECT-SPECIFICATION 11).
- A switched-off city has no admin page (404), as with the other admin pages.

## 9. Readiness verdict

**MINOR QUESTIONS.** Q-1, Q-2 and Q-5 need the human. For the others the recommended answers follow existing patterns. With them, the slice is feasible in 2 services and 1 application with one small migration.
