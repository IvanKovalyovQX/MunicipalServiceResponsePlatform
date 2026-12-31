# Acceptance criteria: stage2-rollback

Locked once the human approves. Section numbers refer to [spec.md](spec.md). "Older" is `e28fb1a`. Everything happens on the temporary system.

**AC-01** (P1) ← `TESTING.md` 9, NFR-06, NFR-07
- Given the data of spec 4.2 and a stopped platform
- When the platform folder is taken to the older version and `pnpm db:migrate` runs
- Then the databases and files are exactly as before, and the seven older services become ready on them
- And a signed-in resident and staff member stay signed in; a new resident registers and sends a complaint; an executor takes one, closes one with evidence and rejects one; each email arrives once
- And from the second folder `backup:create` and `backup:check` end with 0, with the statistics database in the backup.
- Observed by: trial.

**AC-02** (P1) ← `TESTING.md` 9, NFR-07, ANL-01, ADM-08, NOT-04
- Given the work of AC-01 on the older version
- When the platform folder returns to the current version
- Then `pnpm db:migrate` changes nothing and the eight services become ready
- And no complaint, log entry, file or setting is lost, and every difference is explained (spec 4.3)
- And the statistics hold what was sent, closed and rejected on the older version, equal to the complaints; the changed threshold is as set
- And the unit that was above its threshold all the time is not reported again by email.
- Observed by: trial.

**AC-03** (P1) ← NFR-07, NOT-04
- Given a checked backup of the current version, and changes made after it
- When it is restored into an empty system and the platform is started
- Then `backup:verify` says `Verified` and ends with 0; people, complaints, files, thresholds and statistics are those of the backup, and the changes after it are gone
- And no closed complaint is without evidence
- And the unit that was already reported in the backup is not reported again.
- Observed by: trial.

**AC-04** (P2) ← `TESTING.md` 9
- Given an older copy of the repository without `analytics-service`
- When `test:stack start --code` starts it
- Then the other seven services start and the missing one is named; a copy that lacks any other service is refused before anything is stopped.
- Observed by: unit; trial.

**AC-05** (P2) ← `TESTING.md` 9
- Given the finished trial
- When the operator reads `ROLLBACK.md` and `BACKUP.md`
- Then the command of `ROLLBACK.md` section 2 prints exactly the listed files; the page names what is missing while back and whom to tell; both pages have a record with date, versions, data, times, result and what was not run as written; "Passed" only if AC-01 to AC-03 passed.
- Observed by: the command run; code review.

**AC-NFR-01** (P1)
- Given the trial, finished or stopped early
- When the containers and volumes of the computer are compared with the list from before
- Then the development system is the same, with its containers never stopped, and nothing of the trial is left, its secrets included.
- Observed by: the two lists.
