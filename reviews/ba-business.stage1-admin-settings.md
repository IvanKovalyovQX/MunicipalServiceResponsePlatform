# Business analysis: stage1-admin-settings (slice 8b-1, provisional)

Lens: business and requirements. Base: commit `b86b514`. Statements about the code come from reading it; nothing was run.

**Verdict: MINOR QUESTIONS.** Five decisions are needed (section 6.1), each with a recommended answer. With those answers 8b-1 fits one slice, about 11 criteria.

**The main point.** The rules already read these seven values from the catalog, so what is missing is the screen, the write, the permitted ranges and the record. The risk is in the ranges: today the database accepts 0 and any large number, and 0 can stop every submission and every closing in a city.

## 1. Inputs reviewed

- Task: slice 8b of `docs/app-core/SLICES.md` and the provisional split.
- `REQUIREMENTS.md`, `README.md` (stages, A1 to A10, points to clarify); passages of `ARCHITECTURE.md` and `TESTING.md` about settings, deadline and limits.
- `docs/PROJECT-SPECIFICATION.md` header, 1, 3.1 to 3.11, 5, 6, 8, 9, 11, 12.
- Accepted decisions: spec of 8a-3; passages about settings in the specs of the catalog, media, complaints, moderation, deadline, 8a-1 and 8a-2; criteria about STF-06.
- Code: catalog reader, initial data and schema; `submit.ts`, `media-rules.ts`, `transitions.ts`, `submissions.ts`, `reopening.ts`, `staff-actions.ts`; `uploads.ts` and `limits.ts` of `media-service`; the complaint form, evidence field and reopening block; `uk` and `en` texts of the form; English help articles; the block action in `identity-service` and the portal.

**Not inspected:** the `ba-technical` report; reconciliation files (blocked for this agent); locking and API design; Ukrainian help in full; email templates beyond a search for fixed numbers; performance.

## 2. Requirement quality

| Requirement | Assessment |
|---|---|
| ADM-08, "resolution deadline, reopening window, file and complaint limits", per city | **Incomplete.** Names the settings, but no unit, range, meaning of zero, or effect on work under way (G-1, G-2) |
| ADM-08, "overdue threshold" | **Conflicts** with ANL-04 on its scope (C-1); belongs to stage 2 |
| ADM-08, "rejection reasons" | **Untestable as written:** add, rename, disable or delete is not said, and LIF-07 lists four fixed ones (C-2). Slice 8b-2 |
| SLA-05 | **Clear and testable.** New and reopened complaints only |
| CMP-03, counts and sizes are settings | **Clear** on what is configurable; no range |
| CMP-10, daily limit configurable | **Clear** on counting; silent on a change during the day (G-3) |
| LIF-09, a later change does not move the end | **Clear and testable** |
| LIF-05, evidence has the same limits as CMP-03 | **Clear**, but easy to overlook: the change also hits executors (G-4) |
| ADM-10, record with old and new values | **Clear.** The screen for it is stage 3, as in 8a |
| STF-06 | **Clear, and met** (section 5.3) |

## 3. Gaps

| ID | Severity | Gap and evidence |
|---|---|---|
| G-1 | High | **No ranges, and zero is harmful.** `setting.value` only has `CHECK (value >= 0)`; the catalog spec (DF-06) left "product ranges" to step 8. With both file counts at 0 no complaint can be submitted (a file is required) and none can be closed (evidence is required, and `assertMediaCount` refuses it). With 0 complaints a day everybody is refused with "You can submit the next one from {{time}}", which is untrue. A deadline of 0 makes a complaint overdue at once. A window of 0 takes away the right in LIF-09. See Q-2 |
| G-2 | Medium | **Units.** Stored: hours and bytes. Requirements speak of days and MB. Showing 336 or 10485760 invites mistakes. See Q-3 |
| G-3 | Medium | **Whom a change affects is not stated in one place.** The code gives a definite answer for each case (section 5.1), and the admin must be told, because an admin who extends the deadline may expect waiting complaints to follow |
| G-4 | Medium | **File limits also apply to evidence.** `staff-actions.ts` checks evidence against the same counts, and uploads by executors against the same sizes. An executor who has already attached 5 photos is refused after the limit drops to 3. Nothing would warn the admin |
| G-5 | Medium | **An open form can name the wrong file after a limit is lowered.** After `MEDIA_LIMIT_EXCEEDED` the resident form re-reads nothing (`report-dialog.tsx` re-reads only categories, for `CATEGORY_DISABLED`), and `refusedFields` picks the file with the old limits. Example: limit lowered from 5 to 3, form holds 4 photos and 1 video: the video is named, though the photos are too many. In the portal `action-form.ts` always names the last file. The hint keeps the old number until limits are read again. Rare until now, because only SQL could change a limit. See Q-5 |
| G-6 | Medium | **Two admins at once.** Settings have no version. Without a rule the last save wins silently, unlike categories, departments and routes. Default D-4 |
| G-7 | Low | **Values outside the new ranges, or not whole days or MB, can already be stored** (earlier tests and testers changed them by SQL). The page must show the true value and must not round it silently on a save of another field. Default D-6 |
| G-8 | Low | **Large files against the 15-minute upload permission.** 256 MB in 15 minutes needs about 2.4 Mbit/s without a break; 100 MB needs about 0.9. A high limit can therefore be allowed and still fail on a slow phone. A sentence in the help is enough |

## 4. Conflicts

| ID | Severity | Conflict |
|---|---|---|
| C-1 | Medium | **Overdue threshold.** ADM-08 sets it "for each city"; ANL-04 "for each district and department", initially 20%. It is the share of overdue complaints above which the dashboard warns and controllers get an email (ANL-05, NOT-04). `README.md` puts it in stage 2, and the accepted catalog spec says "Overdue threshold: Stage 2". No setting key exists and nothing reads it. `SLICES.md` still includes it in 8b ("all except email templates"). It does **not** belong here: a field without any effect would mislead. ANL-04 already carries it in the stage 2 list |
| C-2 | Medium | **Rejection reasons.** `SLICES.md` has them in stage 1. The stage 1 text of `README.md` names only "categories, routing, resolution deadline and limits". LIF-07 gives a fixed list; ADM-08 makes it configurable. See Q-1 |
| C-3 | Low | **"Blocks a staff member" in the admin panel.** `SLICES.md` and section 1 of the project specification list it as unbuilt work of 8b. It exists in the staff portal, for platform admins too. No requirement says it must be in the admin panel; managing all staff there is ADM-09, stage 3 |

## 5. Task against specification and implementation

### 5.1. What exists

| Item | Status | Evidence |
|---|---|---|
| Seven values per city, with initial values | IMPLEMENTED | `initial-data.ts`, `0000_catalog.sql` |
| Deadline applied at submission and reopening only | IMPLEMENTED | `submit.ts`, `transitions.ts` (`reopen`) |
| End of the reopening window fixed at closing | IMPLEMENTED | `transitions.ts` (`close`) |
| Daily limit, counts and sizes read for each request | IMPLEMENTED | `submissions.ts`, `uploads.ts` |
| Limits shown in both forms from the setting | IMPLEMENTED | `files-field.tsx`; no fixed "7 days", "14 days" or "10 complaints" found in texts or help |
| Admin sees and changes the values | NOT IMPLEMENTED | No admin route or page |
| Record of a change | NOT IMPLEMENTED | `catalog_audit_log` accepts only `CATEGORY` and `DEPARTMENT` |
| Ranges | NOT IMPLEMENTED | G-1 |

**Effect of a change, as the code works now.** I recommend confirming this as the expected behavior, not changing it.

| Setting | New value applies to | Does not change |
|---|---|---|
| Resolution deadline | Complaints submitted or reopened afterwards | Waiting and in-progress complaints, also overdue or transferred ones |
| Reopening window | Complaints closed afterwards | Complaints already closed. Exception: closings made before 6b have no stored end and follow the present value |
| Complaints per day | The next submission, counting those already sent today | Saved complaints. Lowered below today's count: no more until midnight in the city. Raised: more at once |
| Number of files | The next submission and the next closing, also with files uploaded earlier | Submitted complaints and existing evidence |
| Size of a file | The next upload request | Uploads already permitted (up to 15 minutes) and uploaded files, which can still be sent |

A request that has already read the old value may still be saved with it for up to about 5 seconds, as accepted for categories and routes.

### 5.2. Drift in the project specification

The code is right in each case.

- 3.1 says "The reopening window is passed on, but nothing reopens" and 3.4 "reopening exists only in the model". Reopening was built in 6b. The header admits that 6b is still to be described.
- Section 1 lists blocking of staff as not built in 8b, while 5.3 describes it as built (C-3).

This slice must describe the reopening window, so the update after acceptance has to correct at least these statements.

### 5.3. STF-06: is anything missing?

| Part of STF-06 | State |
|---|---|
| Blocking ends all sessions | Built: stage1-sign-in AC-54 to AC-56, `staff-administration.ts` |
| Complaints in progress return on a block, or on loss of role, city or unit | Built: stage1-queue AC-38 to AC-44, AC-47 |
| A portal admin returns any complaint in progress, with a comment | Built: `return` in the domain, comment required |
| A platform admin can block people of every city | Built: `/staff` in the portal |

**Nothing required is missing.** One accepted weakness remains: the block window says "will lose access at once and all open sessions will end", but not that the complaints return to the queue. The help says it. This is a small text change for the backlog, not part of this slice.

## 6. Decisions

### 6.1. For the human

**Q-1. Is the split right?**
- A (recommended): 8b-1 is the seven numeric settings; 8b-2 the rejection reasons, still in stage 1; STF-06 is closed by tracing it to the accepted criteria; the threshold moves to stage 2 with ANL-04. `SLICES.md` is corrected.
- B: as A, but the rejection reasons move to stage 3. This matches `README.md` and finishes stage 1 sooner; the four reasons stay fixed until then.
- C: everything in one slice. More than 12 criteria.
- Consequence of A: 8b-2 needs its own analysis, because the reason code and name are stored on complaints and sent in emails. The scope of the threshold (C-1) is decided in stage 2.

**Q-2. Which values are allowed?** Recommended: whole numbers, zero never allowed.

| Setting | Now | Recommended range | Reason |
|---|---|---|---|
| Resolution deadline | 14 days | 1 to 365 days | Catches typing errors, leaves room for a legal deadline |
| Reopening window | 7 days | 1 to 90 days | LIF-09 gives a right to reopen |
| Complaints per day | 10 | 1 to 100 | 0 would close the city with a wrong message |
| Photos | 5 | 1 to 20 | With videos stays under the technical 30 files per request |
| Size of a photo | 10 MB | 1 to 256 MB | 256 is the accepted ceiling, refused above it on entry (media OI-03) |
| Videos | 1 | 1 to 5 | As above |
| Size of a video | 100 MB | 1 to 256 MB | As above |

- A (recommended): the table. The limits other than 256 are my proposals, not derived from a requirement. They go into ADM-08.
- B: as A, but 0 videos means "no videos". Needs new texts in both forms ("Video: up to 0, 100 MB, 5 minutes" today) and also forbids video evidence.
- C: 0 also means "submissions closed" for the daily limit. A new feature with its own message; not recommended.

**Q-3. In which units does the admin type?**
- A (recommended): whole days, and whole MB of 1,048,576 bytes, as in the requirements. The page says that a day is 24 hours.
- B: hours for the two times. Allows 36 hours, but 336 is hard to read.

**Q-4. How is the admin warned?**
- A (recommended): a permanent sentence at each group saying whom a change affects (5.1), including that file limits also apply to evidence. No separate confirmation, because every change can be set back and the ranges stop the harmful ones.
- B: also a confirmation with old and new values before saving. Safer against slips, one more step each time.
- Consequence of A: a mistyped deadline (4 instead of 14) stays on the complaints submitted until it is corrected, since nothing recalculates them.

**Q-5. Should open forms react correctly to a lowered limit (G-5)?**
- A (recommended): yes, in this slice. After a refusal for too many files both forms read the limits again, show the new number and name a file of the kind that is too many. Nothing typed or uploaded is lost. This touches `citizen-web`, `service-portal` and the shared form.
- B: leave it for the backlog. The slice stays in the admin panel, but a resident may remove the wrong file.

### 6.2. Defaults, applied unless the human objects

| ID | Default |
|---|---|
| D-1 | Platform admin only, published cities only; others get 401, 403 and "No access", as in 8a. No public read of the deadline and window; the public limits stay as they are |
| D-2 | A page "Settings" for each city, linked with "Categories", "Departments" and "Routes", opened again after sign-in |
| D-3 | One form with all seven values and one "Save". All are saved or none; a wrong value is reported at its field with the allowed range, and the other fields keep what was typed |
| D-4 | Two admins: if any setting changed since the page was read, the save is refused with "changed in the meantime", nothing is overwritten and the current values are shown. Of two simultaneous saves one succeeds |
| D-5 | Saving without a change succeeds and records nothing. Each saved change is recorded in the append-only log with who, when, city, and old and new value of each changed setting. No history on the page (ADM-10, stage 3) |
| D-6 | A stored value outside the range or not a whole day or MB is shown exactly and stays unless the admin changes that field |
| D-7 | Existing complaints are never recalculated, and residents get no message about a changed setting |
| D-8 | A city that is switched off cannot be changed; its staff keep closing complaints with the stored values |
| D-9 | Texts in `uk` and `en`; a new help article "Settings" for the platform admin in both languages, with the table of 5.1, the evidence rule and G-8. The other articles name no numbers and need no change |

### 6.3. Requirement texts to approve

- **ADM-08:** add the units and ranges of Q-2, and "The overdue threshold is set as in ANL-04 (stage 2)".
- **SLA-01, LIF-09, CMP-03, CMP-10:** say that 14 days, 7 days, 5 photos, 1 video, the sizes and 10 complaints are initial values. The numbers do not change.
- **`SLICES.md`:** the split of 8b as answered in Q-1.

## 7. Lower-priority notes

- After the deadline is shortened, a newer complaint can become a priority before an older one. This follows from SLA-05; one sentence in the help.
- `README.md` leaves open whether the law sets a mandatory response deadline. The range should not be read as an answer to that.
- Residents do not see the deadline, so changing it is invisible to them. The end of the reopening window is shown to the author.
- A limit of 1 MB for photos would refuse many phone photos. The range allows it; the help can advise against it.
- Test procedures of 7b set the deadline to 0 by SQL to get an overdue complaint. The panel will refuse 0, so testers keep needing SQL for that.

## 8. Readiness

**MINOR QUESTIONS.** Q-1 and Q-2 must be answered before the criteria are written; Q-3 to Q-5 have safe recommendations. No requirement blocks the slice.
