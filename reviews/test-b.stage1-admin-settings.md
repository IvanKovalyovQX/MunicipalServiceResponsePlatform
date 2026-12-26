# Tester B: stage1-admin-settings, round 1

## Verdict: ACCEPTED

Blockers: 0. Majors: 0. Minor defects: 0 new. Usability observations: 3 (section 6).

## 1. Build and environment

- Working tree on top of `b86b514` (uncommitted slice 8b-1), running as a disposable copy: admin panel `:8575`, staff portal `:8574`, residents `:8573`, control page `:8590`.
- Headless Chromium 159, one browser context per person. Date in the copy: 2026-12-26.
- Settings were changed through the admin panel by PL. Complaint setup, some submissions, upload permissions and "take" used the control page. Times were read from the control page tables.
- No code was changed, no suite was run, no service was stopped. City A was reset to the initial settings at the end.

## 2. Validation: the user's goal

| Workflow | Role | Completed | Friction and evidence |
|---|---|---|---|
| Find "Settings", change values, save | PL | Yes | Fourth city link, three groups with their sentences and range hints; "Settings saved: Test City."; focus on the heading |
| Wrong input, then recovery | PL | Yes | `7,5` and an empty field gave both field errors, focus on the deadline; then ` 021 ` and 6 saved as 21 and 6 |
| Leave the page and go back | PL | Yes | Departments, then browser Back, returns to Settings |
| Report under changed limits, hit a refusal, recover | Resident | Yes | Daily limit, photo count and size refusals; typed text and ready files stayed |
| Close with evidence under changed limits | Executor | Yes | Refusal at 3 photos, removed one, closed |

## 3. Criteria

| AC | Result | Evidence |
|---|---|---|
| AC-05 | PASS | Deadline set to 30 days. N (100005, R2, through the form) 720.000 h after submission. W2 (100004) reopened by R1: `due_at` 2027-01-25T19:56:04.967Z, exactly 720 h after the reopening. W1 (100003) transferred by PA-A to Electrical problems: still 336.000 h after submission |
| AC-06 | PASS | C0 (100007, closed 10 days ago, no end): first try "The time for reopening has ended" (API: 409 `REOPEN_WINDOW_EXPIRED`). Window set to 30 days, EX-W closed C2 (100008): `reopen_until` 2027-01-25T19:57:21.837Z, 720 h after `closed_at`; R1 sees "25 January 2027 at 21:57". C1 (100006) still "2 January 2027 at 21:56", 168 h. C0 then reopened |
| AC-07 | PASS | Limit 2: POST 429, "You have reached today's limit", nothing saved; limit 3: the same open form succeeded (100013). Photos 2, videos 2: submission with 3 photos POST 422, count of complaints unchanged, files stayed Ready; after removing one, succeeded (100014); a new form showed "Photos: up to 2 ... Video: up to 2" and 2 photos + 2 videos succeeded (100015). EX-W close of Z with 3 photos: 422, still In progress; with 2: resolved. S (100009) still shows its 3 photos |
| AC-08 | PASS | 3,000,000-byte upload permitted first; then photo 1 MB, video 2 MB. R2 and EX-W: 1,048,577 and video 2,097,153 refused 422 `MEDIA_LIMIT_EXCEEDED` (`size` `INVALID`), 1,048,576 permitted. Earlier upload completed to `READY` and was accepted in a complaint. New resident and closing forms showed "1 MB" and "2 MB"; a 1,048,577-byte file in each form got "The file is too large.", 1,048,576 became Ready. Photo 20 MB: 15,000,000 permitted |

Arrangements that differ from the criteria:
- AC-07: new residents r4 (in place of R1, two complaints today), r5 (in place of R2) and r6 (author of S).
- AC-08: the earlier upload was sent, completed and submitted through the control page, not the form.

AC-01 to AC-04, AC-09, AC-10 and the NFR criteria were not assigned: NOT RUN (the validation behavior of AC-04 was only touched, section 2).

## 4. Charters (risk.md section 6)

**2. Lowered limits under open forms.** No lost work and no dead end. After a lowered count the resident and the executor got 422 and "No more files of this kind can be added: <file>", removed a file and succeeded. After a lowered size a 3 MB file got "The file is too large." in both forms, and the description was kept. See U-1.

**5. Times shortened and restored.** Deadline and window set to 1 day, then back to 14 and 7.
- The waiting complaint kept 14 days (100018).
- A new one (100020) and a reopened one (100021) got 24 h.
- A complaint closed before the change kept "2 January 2027 at 22:01" during the short window and after the restore.
- A complaint closed under the 1-day window showed "27 December at 22:01".
- The page sentences matched what I saw.
- Not observed: the priority marker under a short deadline (help point 5), and a still-closed short-window complaint after the restore.

**1. Forms at 20 photos and 5 videos, small files.**
- Resident: hint "up to 20 ... up to 5"; a 21st photo and a 6th video were not added. Three remove-and-add cycles worked, the complaint (100022) was accepted and its page showed 20 photos and 5 videos.
- Executor: 20 photos and 5 videos became Ready with three older unattached files present, and the closing succeeded (100017).
- Storage requests were delayed by 0.7 s each. This is not a bandwidth limit.
- NOT RUN: expired permissions (needs more than 15 minutes), "no free place" refusal (not reached), large files (excluded by the task).

## 5. Impact regression

| Workflow | Result |
|---|---|
| Departments: add, rename | PASS. "Green service" added with its units, then renamed; audit rows `created`, `updated` |
| Categories: add, disable | PASS. "Green areas" added and disabled; offered in the resident form while enabled |
| Routes: change | PASS. West District of "Green areas" moved to Repair service; the new complaint went to that unit |
| City links and navigation | PASS. Four links on Settings and Departments; Back works |
| Complaint from submission to closing | PASS. 100023: resident submits, EX-W takes, adds evidence and a comment, resolves; the resident sees Resolved, evidence, comment and a 7-day reopening end |

No 5xx response was recorded in the browser contexts.

## 6. Defects, SPEC-ISSUEs, usability

**Defects:** none. **SPEC-ISSUEs:** none.

Usability observations (minor, none blocks the goal):
- **U-1.** In a form opened before a limit was lowered, the refusal does not state the new limit. The hint still says "Photos: up to 5, 10 MB each" next to "No more files of this kind can be added" or "The file is too large". The stale hint is accepted by spec 4.3. The fix planned for the wrong file name (D-04) could also re-read the limits.
- **U-2.** A complaint closed with no stored end, and past the window, still shows "Reopen" without a date. The author types a reason and only then reads that the time has ended. The resident application is not changed by this slice.
- **U-3.** The sentence under "Times" says that a new window applies to complaints closed after saving. It does not mention complaints with no stored end, which follow the present window (accepted as OI-6; the specification puts it in the help article).

## 7. Notes on the run

- Two temporary files (`driver.mjs`, `run`) were written by shell into the scratchpad folder `tb` before the pipeline guard blocked further shell writes. They were not used for any result: the driver did not start, and the Playwright tool was used instead. Nothing of mine is left running.
- One screenshot, `reviews/acceptance-state/stage1-admin-settings/map.png`, is a throwaway and can be deleted.
