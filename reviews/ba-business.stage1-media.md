# Business analysis: stage1-media

**Verdict: MINOR QUESTIONS** (3 decisions). **Tier: critical, confirmed**: personal data in photos and video, irreversible deletion, new service and database, public contract, untrusted files.

## 1. Inputs reviewed

- `REQUIREMENTS.md`, `README.md`, `app.md`; `ARCHITECTURE.md` sections 3 and 5 to 13; `TESTING.md` sections 2 to 4.
- `docs/PROJECT-SPECIFICATION.md` (overview, limits, drift), `docs/specs/stage1-catalog/spec.md` (targeted), its human review.
- Code: `services/complaint-service/src/domain`, `packages/contracts` (events, internal API), gateway session and routes, catalog controller and schema, Compose file, account deletion texts, bucket setup in `tools/osm-import/src/tiles.ts`.

Not inspected: ClamAV and FFmpeg behaviour in practice, real phone files, CI, production storage, and the technical BA's report. No tests were run.

**State now:** there is no media service, private bucket, scanner, converter, media API or media event schema. MinIO runs. The complaint domain already has a `MediaFile` type and rules for counts, ownership and evidence. The catalog stores the limits, but no service can read them.

## 2. Border of step 4

| Step 4 delivers | Later |
|---|---|
| Resident and executor upload; confirm; status with a failure reason; remove an own unattached file | Form, texts, retry button (5); closing screen (6) |
| Checks of size, real format, length and safety; cleaned copy, preview, MP4 | Count per complaint: domain rule, applied in 5 and 6 |
| Preview of an own unattached file for its uploader | Who sees a complaint's file, moderation and hiding: `complaint-service` (5, 6) |
| For services: read file facts, attach files, get short-lived links | Calling these |
| `media.ready.v1`, `media.failed.v1`; reaction to `citizen.deleted.v1` | Consumer of the media events (5) |
| Service read of size limits from the catalog | Changing limits (8) |
| Cleanup of unattached files | Email with the evidence link (7) |

**Users see nothing new.** No screen or help article is needed now (DOC-05 applies in steps 5 and 6). Everything is checked through the API, storage and events.

## 3. Requirement quality

| Requirement | Assessment |
|---|---|
| CMP-02 | Clear, but silent on files that fail after submission (G-1) |
| CMP-03 | Sizes and formats are clear and testable. No video length; the city whose limits apply is not named (Q-3, DF-03) |
| CMP-04 | Clear. Step 4 must keep files independent; the form is step 5 |
| HIS-04, PRV-02, PRV-06 | Conflict for evidence on an unmoderated complaint (C-2) |
| PRV-03, PRV-04 | Clear; staff access to a hidden file is only implied (DF-08) |
| PRV-05 | Clear, but contradicts keeping originals (C-1); silent on sound and faces (Q-2) |
| PRV-07 | Clear for complaints; silent on files (G-3) |
| LIF-05, LIF-06 | Clear and in the domain; reuse of a file is not covered (G-2) |
| LIF-09 | Clear: attached evidence is never cleaned up |
| NFR-04 | Testable for status and link reads. No target for processing time (DF-06) |
| NFR-06 | Does not mention scanner or storage failure (DF-06) |
| NFR-07 | Backups keep deleted files; no period is given (section 8) |

## 4. Conflicts

| ID | Severity | Conflict | Evidence | Proposal |
|---|---|---|---|---|
| C-1 | High | Metadata is removed from **all** files, yet the model stores `original_key`. An original keeps its location data | PRV-05; ARCHITECTURE 5 | Q-1 |
| C-2 | Medium | Before moderation "media are hidden", but evidence "is published immediately" | PRV-02; PRV-06, HIS-04 | PRV-02 covers the resident's files, PRV-06 the evidence. Clarify the wording |
| C-3 | Medium | "`media-service` checks the limits" at the upload request, but the number of files belongs to a complaint that does not exist yet. The code already counts at submission and closing | ARCHITECTURE 7; `media-rules.ts` | Size and format at upload, counts at submission and closing |
| C-4 | Medium | The API lists upload only for residents and has no status, removal, viewing or attaching. Evidence and the 24-hour cleanup cannot work without them | ARCHITECTURE 7, 8 | Add them to the contract |

## 5. Gaps

| ID | Severity | Gap | Evidence | Proposal |
|---|---|---|---|---|
| G-1 | High | A complaint can end up with no usable file. The domain does not check file status at submission, so even `FAILED` files are accepted. ARCHITECTURE promises a new upload after submission, but no requirement, endpoint or domain action exists | `submit.ts`; ARCHITECTURE 7 | Step 5 decides. Step 4 supplies status, reason and event |
| G-2 | High | One file can serve several complaints or closures. Old evidence could close a reopened complaint, which weakens LIF-06 | `transitions.ts` checks owner, status and count only | DF-07 |
| G-3 | High | `media.owner_id` links files to a deleted resident, but only the complaint service is listed as consumer of the deletion event, and no queue keeps it today | PRV-07; ARCHITECTURE 5, 9; `events.ts` | DF-09 |
| G-4 | Medium | Limits cannot be read: the catalog offers other services only units | `catalog.controller.ts`; catalog spec 5.2 | Add an internal read; no fallback constants (invariant 9) |
| G-5 | Medium | No cap on unattached uploads. The daily complaint limit does not cover them | CMP-10 | DF-04 |
| G-6 | Medium | No failure reasons are defined, so steps 5 and 6 could not say what to do | ARCHITECTURE 8, 9 | DF-05 |

## 6. Task against the project specification and code

- `PROJECT-SPECIFICATION.md` lists media as not built. That is correct. Its catalog passages are old, as announced.
- Its rules for evidence and submission match the domain code. The domain also allows closing with one `READY` file beside a `PROCESSING` one (tested). This fits LIF-05 "at least one"; unfinished files must not be shown.
- It says the **complaint** step must declare a queue for deleted accounts. `media-service` needs its own queue before it accepts uploads.
- No duplication: MinIO, sessions, outbox and event contracts are reused. The only existing bucket is public (map tiles); complaint files need a private one.
- The deletion dialog says "your data will be permanently erased", but complaints and their photos stay (PRV-07). Correct the text in step 5, when this becomes true.

## 7. Decisions for the human

**Q-1. Is the original deleted once the cleaned copy is ready?**
Recommended: **yes, immediately; for a failed file, at the moment of failure.** PRV-05 says all files, and a kept original is a store of home locations. Consequence: irreversible. A file cannot be converted again in better quality, and the capture time and place cannot be used as proof. Alternative: keep originals privately for a fixed period, which needs a change to PRV-05.

**Q-2. Is sound removed from videos?**
Recommended: **yes, for residents and staff.** A voice can identify the author, whom PRV-01 never shows, and evidence is published without moderation. The description carries the words. Consequence: a noise problem cannot be heard. Alternative: keep sound and rely on the moderator, who can only hide the whole video.
Faces and number plates are **not** blurred in either case; the moderator hides the file, and steps 5 and 6 show a hint not to film people.

**Q-3. Is there a maximum video length?**
Recommended: **5 minutes**, a fixed rule added to CMP-03. Size alone does not bound conversion: a strongly compressed 100 MB file can last hours and hold up everyone's files. Typical phone video reaches 100 MB well before 5 minutes. Alternative: no length rule, only a processing time limit; the person then gets a less clear refusal.

## 8. Recommended defaults (no answer needed unless you disagree)

| ID | Default |
|---|---|
| DF-01 | Only signed-in residents and **executors** upload. Guests, controllers and admins cannot (role table: only an executor closes) |
| DF-02 | Real content decides the format, not the name. HEIC and MOV from phones are accepted, including HEVC video. Results: JPEG photo, MP4 video, a still preview. Rotation is applied before metadata is removed. Only the still image of a Live Photo or animated picture is kept |
| DF-03 | Size is checked on the uploaded file, both as declared and as received; exactly 10 MB or 100 MB passes. The resident's request names the complaint's city; an executor's city comes from the account. Step 5 refuses a file uploaded for another city. A later limit change does not affect uploaded files. Catalog unavailable: the upload is refused with "try again" |
| DF-04 | At most 30 unattached files per account at a time, then `RATE_LIMITED`. This is a technical guard, not an ADM-08 setting |
| DF-05 | Reasons: too large, unsupported format, too long, damaged, unsafe, could not be processed. "Unsafe" gives no virus name; the file is deleted, the account is not punished, no email is sent. Logs hold IDs and reasons, no file names |
| DF-06 | A file is never `READY` without a completed scan of the **whole** file. Scanner or converter down: it stays `PROCESSING` and is retried, and complaints can still be submitted. After 24 hours it fails as "could not be processed". Targets on the local stack: photo 10 s, video 2 min |
| DF-07 | A file is attached once, to one complaint and one closure. Repeating the same request changes nothing |
| DF-08 | Before attachment only the uploader sees the file. Afterwards `complaint-service` decides: the author, the unit's executors, and the city's controllers and admins also see unmoderated and hidden files; the public and subscribers do not. Links last at most 10 minutes, so hiding takes full effect within that time |
| DF-09 | Account deleted: unattached files are deleted; attached files stay, and the link to the person is erased |
| DF-10 | Unattached files are deleted 24 hours after the upload request, including unfinished and failed ones; the hourly cleanup may add up to an hour. A deleted file cannot be attached. Attached files are never cleaned up |

**Before launch, not for this step:** retention of attached files, including those of rejected complaints; a way to erase illegal content or answer an erasure request (hiding does not delete); how long backups keep deleted files; consent text; HEIC and HEVC licensing. Until then attached files are kept without a time limit.

**For step 5:** what a resident can do when all files fail after submission (G-1). Recommended: refuse `UPLOADING` and `FAILED` files at submission; if all files fail later, let the author add new ones while the complaint is active.

## 9. Lower-priority notes

- Antivirus tools often have size limits of their own. Test that a virus near the end of a 100 MB file is found.
- API-18 should cover every photo and video format, and the preview, not one JPEG.
- API-02 can be tested only in part now: file states here, the refusal to close in step 6.
- A paused video can outlive its link; the player in steps 5 and 6 must request a new one.
- ARCHITECTURE needs updates to sections 5, 7, 8 and 9; the permission matrix needs the new endpoints.

## 10. Readiness

**MINOR QUESTIONS.** After Q-1 to Q-3 the specification can be written. C-1 is settled by Q-1; the other conflicts have a proposed reading that the human confirms with the specification. Q-2 and Q-3, and the wording for C-2, change `REQUIREMENTS.md`, so they need explicit approval.
