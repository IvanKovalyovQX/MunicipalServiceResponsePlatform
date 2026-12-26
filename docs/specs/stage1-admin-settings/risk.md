# Risk triage: stage1-admin-settings (slice 8b-1)

Date: 2026-12-26, code at `b86b514`. By reading only: nothing was run. Inputs: REQUIREMENTS (CMP-03, CMP-10, SLA-01 to 05, LIF-05, LIF-09, ADM-08, ADM-10), `reviews/reconcile.stage1-admin-settings.md`, both BA reports, the media-stage performance report, targeted code reads. `spec.md` was not read. Q-2 to Q-5 are unconfirmed proposals; this triage assumes them. `CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `MS` is `services/media-service`, `AP` is `apps/admin-panel`.

## 1. Tier: Standard

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. Platform admin, guard, CSRF and service credentials stay. The daily limit and file limits are quotas; their enforcement does not change, only who sets the numbers |
| Migrates existing data | No. `0003` widens the `CHECK` of `catalog_audit_log.entity_type`; no row is written or changed |
| Breaks a contract a deployed consumer uses | No. Two new admin operations; `limits`, `file-limits` and `submission-rules` keep their shape |
| The human asks | No |

It becomes Critical if the design rewrites rows of `setting` or of the audit log, changes `access.ts`, gateway session or CSRF code, or changes an internal contract.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New admin read and write for any city by ID (ADM-08) |
| `pii` | no | Seven numbers; the audit row holds an actor ID, a city ID and values |
| `money` | yes, quotas only | Complaints per day and file limits bound what one resident can upload (CMP-03, CMP-10) |
| `data-integrity` | yes | All-or-nothing write of seven rows, concurrent saves, one audit migration |
| `external-input` | yes, low | Numbers typed by an admin; no free text |
| `perf` | yes | New maxima: 20 photos of 50 MB and 5 videos of 256 MB per complaint, 100 complaints per resident per city per day |
| `ui` | yes | New page in `AP` and a fourth city link |
| `public-contract` | yes, internal | Admin API additions |

## 3. Risks and how to test them

"Crit." says whether an acceptance criterion is needed.

| ID | Level | Risk | How to test | Crit. |
|---|---|---|---|---|
| R-1 | high | **A wrong value stops a city.** Zero, a value above the ceiling, or a slip of units reaches submission and closing at once. The database accepts any value from 0, so the admin write is the only guard | Unit and API: each of seven at both bounds and one step outside, plus 0, negative, fraction, empty, text, not a whole day or MB. One bad field saves nothing. The panel never turns an empty or `7,5` input into a number that is sent | **yes** |
| R-2 | high | **The upper limits were never run.** The full pipeline was measured with a video of 100 MB (186 s at 300 s 4K). A 256 MB one must get a scan verdict within 120 s (`infra/clamav/clamd.conf`) and convert in 20 minutes and 2 GiB; else every large video the panel allows ends as `PROCESSING_FAILED` | Performance pass, section 4 | **yes** |
| R-3 | high | **Silent overwrite, or an unsaved odd value rewritten.** The panel reads again on focus and sends new "seen" values with old input; or it rounds 36 hours or a non-whole MB and writes it back while another field is saved (D-6) | Story: values change under unsaved input, then Save. Integration: stale and two simultaneous saves, audit failure rolls back. An out-of-range, non-whole value set by SQL survives the save of another field. BT section 8 ("ask for a valid value") contradicts D-6: the spec must pick one | **yes** |
| R-4 | medium | **A lowered limit under work.** Open forms keep old numbers (the portal does not re-read on focus); a count refusal can name the video (Q-4, later fix); executors with attached evidence are refused too | API: upload permitted, limit lowered, `complete` and submission of that file succeed; a lowered count refuses submission and closing, nothing lost, then succeeds after removing files. Fixed sentence names executors | **yes** (effect on work under way) |
| R-5 | medium | **A complaint at the maxima does not get through the form.** `MS` allows 30 unattached files per account and a removed or retried file holds its place for 15 minutes, so 20 + 5 leaves 5 spare. All permissions are requested at once (`packages/ui/src/complaints/draft-files.ts`); queued uploads may start after their 15 minutes (inferred, not run) | Charter 1. Accept; backlog. Tell the human at Q-2 | no |
| R-6 | medium | **Capacity at the maxima.** One video converts at a time per instance, about 460 a day at the measured worst time; one resident at the limits may send 500, and 228 GB of uploads. A file still `PROCESSING` 24 hours after upload fails, also in a submitted complaint (`MS/src/infrastructure/postgres-job-store.ts`, `failOverdue`). Stored results have no retention limit | No load test. Record as a known limit for the human; the help says to raise video limits with care. Per-account fairness stays | no |
| R-7 | medium | **Values inside the range that still nearly stop a city.** A photo size of 1 MB refuses most phone photos for residents and executors; a daily limit of 1 is close to closed | Help and field hint. A higher minimum is a choice for Q-2 | no |
| R-8 | low | **Audit migration.** Without `0003`, or with the wrong type name, every save fails. The old version runs with the wider `CHECK` | Integration: upgrade a database that holds category and department rows; they stay; a save writes one row with changed keys only; no change writes none | inside the audit AC |
| R-9 | medium | **Tests and testers disturb each other.** A changed setting of City A breaks limit, deadline and upload tests; `tester-a` and `tester-b` share one stack | New API file in `CHANGE_CATALOG`, uses `ownCity()`. Each tester and `nfr-tester` changes a different city that nobody else reads; restore the values afterwards | no (test plan, preflight) |
| R-10 | low | **Accepted steps** | A request in flight may save the old value (about 5 s). New gateway lines, permission matrix, `gateway-bypass.spec.ts`, `AP/src/paths.ts` | access AC |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | `auth`, `money` (quotas), `external-input` present, nothing new in the mechanism | See below |
| performance | **yes**, narrow | `perf` | Only the new maxima, local stack, values set through the page on an own city. (1) A 256 MB video, 300 s 4K HDR, at a high bit rate: reaches `READY`; record scan time against 120 s, conversion against 20 minutes, peak memory, work folder. (2) A 50 MB photo near 100 megapixels, JPEG or HEIC: `READY`, within 60 s and 1 GiB. (3) One complaint with 20 photos and 5 videos (videos may be short): submit answers inside the gateway timeout, the card and public page open. No load test, no admin page timing |
| accessibility | **yes**, narrow | `ui` | Only the settings page and its link: labels carry the unit and range; each error tied to its field and focus moved to the first; the effect sentences are read with their group; conflict and success announced; keyboard only; 360 px in `uk` and `en`, with four city links, no horizontal scroll. Not sign-in or other pages; no repeat of 8a backlog items unless worse here |

**Security: why not.** Guard, CSRF, origins and assertion are those of 8a. Tests and code review cover both operations as guest, resident, the three other staff roles, without the CSRF header, at `CAT` without the gateway token, and for an unknown or unpublished city. Run the pass if the diff touches `access.ts`, session or CSRF code, `identity-service`, `CS` or `MS`.

## 5. NFR criteria needed

Access (401 to guests and residents, 403 to other staff, nothing changes) and the ranges are ordinary criteria of the slice and are not counted here.

1. **All or nothing.** The changed values and one audit row with old and new values are saved together or not at all; a save whose seen values are not current is refused; of two simultaneous saves one succeeds; an unchanged stored value is never rewritten.
2. **The maxima work.** On the local stack a 256 MB video and a 50 MB photo, both inside the fixed rules, become `READY`, and a complaint with 20 photos and 5 videos is submitted.
3. **Page.** Keyboard only and 360 px in `uk` and `en` without horizontal scroll; the automated check reports no violations.

If criterion 2 fails, lower the allowed maximum (Q-2); do not change conversion or scanner in this slice.

## 6. Exploratory charters

1. Explore the resident and closing forms with the limits at 20 photos and 5 videos, large files and a slow connection, with removals and retries, to discover expired permissions, "no free place" refusals and lost work.
2. Explore lowering counts and sizes while a resident and an executor hold open forms with uploaded files, to discover wrong file blamed, stale hints, or an executor who cannot close and cannot tell why.
3. Explore two admins and two tabs, with unsaved input left over a tab switch and a repeated Save after a lost answer, to discover silent overwrites or a conflict message for one's own save.
4. Explore typing and pasting values on a phone in both languages (comma, spaces, leading zero, hours or bytes by mistake), to discover a value saved that differs from what the admin meant.
5. Explore shortening and then restoring the deadline and reopening window around waiting, closed and reopened complaints, to discover expectations the page sentences and help do not prepare the admin for.
