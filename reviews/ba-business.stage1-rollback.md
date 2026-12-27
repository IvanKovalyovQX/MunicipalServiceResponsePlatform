# Business analysis: stage1-rollback (slice 9b-2)

Date: 2026-12-27. Lens: business and requirements. Everything below comes from reading documents and code; nothing was run.

**Verdict: MINOR QUESTIONS.** Three questions (section 6), each with a recommended answer. No blocking conflict.

Names used here: **current version** is `0a346df`, **older version** is `176750b`, **trial** is the run back and forward on a disposable copy.

## 1. Inputs reviewed

- `docs/app-core/`: SLICES (9b-2), TESTING section 9, BACKUP, REQUIREMENTS (NFR-07, PRV-07, NOT-07, ADM-08, LIF-07, DOC-01 to DOC-05).
- `docs/PROJECT-SPECIFICATION.md`: sections 10 to 12.
- Rollback sections of the specs for emails (7a), deadline (7b), categories (8a-1), settings (8b-1), reasons (8b-2) and restore (9b-1), and the acceptance records of 7a and 7b.
- `git diff 176750b HEAD` for services, infrastructure, root scripts, contracts and help; the older catalog reader, writer and migrator; `upgrade-rows.spec.ts`.
- **Q-6 was taken from the task text.** The agent guard does not let a BA read `reconcile.*` files.

## 2. What changes for people on the older version

**One difference in the databases.** Of all services only `catalog-service` has a new migration (`0004`). It adds `id`, `version` and a code check to `rejection_reason`, and one allowed value in the audit log.

### Must keep working

| Who | Journey | Why it is at risk |
|---|---|---|
| Guest | Map, search, public complaint | Basic proof that all services run |
| Resident | Sign in, submit with a photo, get the "received" email, follow, delete the account | Deletion code was moved after `176750b` |
| Portal admin | Moderate, decide on access | Basic proof |
| Executor | Take, close with evidence, closing email arrives | Invariant 1 |
| Executor | **Reject with an added reason and with a renamed one; a disabled one is not offered; the email shows the right name** | The only data that the older version never made itself |
| Platform admin | Sign in with 2FA; change a category and a setting | The older panel writes to the same audit log |

### Disappears until the return

| Feature | Effect |
|---|---|
| Rejection reasons page (8b-2) | Reasons stay in effect as they are; nobody can change them |
| Help in portal and panel (8c) | No Help section. Staff must be told |
| **All `backup:*` commands and `BACKUP.md` (9a, 9b-1)** | No backup and no restore from that checkout, and **the instruction itself is gone from the folder** |
| Clean answer after a lost 2FA key (9b-1) | A code no longer gets the clean refusal; recovery codes are the way in |

## 3. Requirement quality

| Part | Assessment | What makes it testable |
|---|---|---|
| "Going back one version" | Ambiguous: the project has no numbered releases, and `176750b` is six commits back | Define: the last state before the newest migration, named by commit |
| "is tried" | Untestable alone: "it starts" would satisfy it | The journeys of section 2, on both sides of the switch |
| "and recorded" | Untestable alone: no place, content or reader | Section 5 |
| "Rollback … tested" (TESTING 9) | Ambiguous reach: this version or every version | Q-3 |
| "No data lost" (from the task) | Undefined | The definition below |

**Proposed definition of "no data lost".** After the way back, and again after the way forward:

1. Every row and file from before the switch is still there and unchanged, except what a journey or a normal background job changed on purpose.
2. Data that only the current version can create stays, and stays **in effect**: an added reason can be chosen, a renamed one shows its new name, a disabled one stays off, and their audit entries remain.
3. A complaint rejected earlier keeps the reason name it had then (LIF-07).
4. What people did on the older version is there after the return, including a rejection with an added reason.
5. After the return the same reasons can be edited again, with the same ID and version.
6. An email or event waiting at the moment of the switch arrives once.

## 4. Gaps and conflicts

| # | Severity | Finding | Evidence |
|---|---|---|---|
| G-1 | High | **No backups on the older version.** A stay of more than a day breaks "at most 24 hours lost" (NFR-07) | `package.json` at `176750b` has no `backup:*`; `tools/backup` is absent. Q-1 |
| G-2 | High | **The operator loses the instruction by following it.** Checking out `176750b` removes `BACKUP.md` and any new page | The file does not exist at `176750b`. Default D-2 |
| G-3 | High | **No rule for choosing between going back and restoring.** `BACKUP.md` covers only a loss. A wrong choice is costly: a restore drops everything since the backup | BACKUP sections 5 and 7. Proposed rule in section 5 |
| C-1 | Medium | **The approved rollback text contradicts the older version.** 8b-2 says "stop serving the panel", as 8a-1 did. For 8a-1 that was right, because no panel existed before it. `176750b` has a panel with categories, departments, routes and settings | 8b-2 spec 5.4, 8a-1 spec 5.6. Default D-1: serve the older panel |
| G-4 | Medium | **8b-2 never had acceptance testing by hand**, and its rollback is listed as not verified. A fault in the trial may be a plain 8b-2 fault | `human-review.stage1-admin-reasons.md`, its `traceability.md`. Try each reason journey on the current version first |
| G-5 | Medium | **Going back does not repair wrong data** that the current version has already written | No document says so. Goes into the rule |
| G-6 | Low | The older compose file names the database image by a tag, the current one by digest, so the older `infra:up` may use another image | `infra/compose/docker-compose.yml`. The trial must record whether `infra:up` was run on the older version |

### What earlier steps prove

| Step back | State |
|---|---|
| 7a, emails | **Tried**, `notification-service` only: an account email was sent, a complaint event waited and arrived after the second upgrade |
| 7b, deadline | **Tried**: back to 7a with more than 5,000 overdue complaints, then forward |
| 8a-1, 8a-2, 8b-1 (catalog `0001` to `0003`, complaint `0004`) | **Never tried**, only reasoned. 8a-2 has a known side effect: units of deleted departments become active again |
| 8b-2 (catalog `0004`) | **Partly**: a test proves the upgrade and repeats the older version's `INSERT` by hand. The older code itself never ran on the new table |
| Whole platform, all services together | **Never tried** |

"Database migrations have been tested" has separate evidence: `upgrade-rows.spec.ts` and the upgrades of 7a and 7b.

### Against the project specification

- **New:** `PROJECT-SPECIFICATION.md` lists going back one version as not built (section 1). There is no instruction for it.
- **Drift:** section 10 states as fact that an older version runs on the databases of 8a-1, 8a-2, 8b-1 and 8b-2. No run supports this. The code read here agrees for 8b-2: the older queries name their columns, and the new columns have defaults. The trial should turn that one into evidence; the others should be marked "by reading".
- **No duplication:** `backup:restore` solves another problem, the loss of data.

## 5. What must be written, where and for whom

**The rule for the operator (proposed):**

| Situation | Do |
|---|---|
| The new version misbehaves, the data is right | Go back one version. Nothing is lost |
| Data is lost or damaged | Restore a backup, **with the current version**. Everything since the backup is lost |
| The new version wrote wrong data | Going back only stops more of it. Correct the data with a fix |
| The fault was already in the older version | Going back does not help. Fix it |
| Unsure | Go back first: it keeps the data, and a restore stays possible |

In every case, run `backup:create` and `backup:check` first if the system still answers.

**The instruction**, for the operator, in English like `BACKUP.md`: the rule; the steps back and forward; what disappears and whom to tell (platform admins: reasons are frozen; all staff: no Help); how to see that it worked; what was not tried.

**The record**, one table row in the same file, needs: date, both commits, the last migration, the data used, each journey with its result on both sides, the comparison of the data, duration of each switch, defects found, and what was not run. With that, 9f can tick the rule by a link, without asking anybody.

**Proposed criteria (3):**

1. **Back:** with the current database, the older version runs, the journeys of section 2 pass, and points 1 to 3 and 6 of "no data lost" hold.
2. **Forward:** the current version runs again, points 1 to 6 hold, and the reasons can be edited.
3. **Written:** the instruction and the record exist with the content above, and the trial followed the written steps word for word.

## 6. Questions

**Q-1. How does the operator make backups while the older version runs?**
- A. Keep the current version in a second folder and run `backup:create` and `backup:check` from there. The trial proves it once. **Recommended:** the folder also keeps the instruction readable (G-2). Cost: one more check.
- B. Only a backup before going back, and a stay of at most 24 hours. Nothing to prove, but the limit is easily missed.
- C. Accept the gap and record it as an exception to NFR-07.

**Q-2. How are the journeys tried?**
- A. All through the API, plus one pass in the browser on the older version: reject with an added reason, and change a setting in the older panel. **Recommended:** it shows that the older screens work with the newer data.
- B. API only. Faster, but the older screens stay unproven, and the record must say so.
- C. Everything in the browser, on both sides. Much more work for little more proof.

**Q-3. What may 9f tick after this trial?**
- A. The rule is met for this version, with 7a and 7b as further evidence. The steps back over 8a and 8b-1 are named as not tried. **Recommended:** nobody will go back to those versions.
- B. The rule is met only when each migration of stage 1 has been tried. That adds at least three more trials and exceeds this slice.

With A, one line joins the "Before launch" list in SLICES: every later release with a migration repeats this trial.

### Defaults, unless you object

| ID | Default |
|---|---|
| D-1 | The older panel is served; "stop serving the panel" of 8b-2 does not apply (C-1) |
| D-2 | A new short file, `docs/app-core/ROLLBACK.md`, linked from the top of `BACKUP.md` section 5. The operator opens it from the second folder of Q-1 |
| D-3 | "One version" means back to the last state before the newest migration. Going further back is described as not tried |
| D-4 | The database is never migrated back, and no step deletes data |
| D-5 | The platform is stopped during each switch. No maintenance page; the duration is recorded, without a limit |
| D-6 | People stay signed in, and nobody is emailed about the switch |
| D-7 | No help article for staff, because only the operator does this |
| D-8 | A defect becomes its own small fix. If it breaks a journey or loses data, the affected part is tried again before the record says "passed" |

## 7. Readiness

**MINOR QUESTIONS.** With answers to Q-1 to Q-3 the specification can be written. Expected size: 3 criteria, no product code.

**Lower-priority notes**
- A reasons page left open in a browser during the switch will fail on the next action, because the older gateway has no such route. Reloading helps; one sentence in the instruction is enough.
- A restore with `--lost-2fa-key` should not be followed by going back until staff have set 2FA up again.

**Not inspected:** the full code of the older applications, dependency differences in `pnpm-lock.yaml`, Redis and message queue contents across the switch, and whether the current backup tool works beside a running older version (Q-1 A would prove it).
