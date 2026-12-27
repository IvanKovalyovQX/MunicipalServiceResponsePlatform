# Business analysis: stage1-restore (slice 9b)

Date: 2026-12-27. Lens: business and requirements. Tier: Critical. Analysis only; nothing was run or changed.

**Verdict: MINOR QUESTIONS.** Five decisions (section 6). Without Q-1 and Q-3 the criteria cannot be written.

## 1. Inputs reviewed

- Task text; `SLICES.md` rows 9a to 9f; `REQUIREMENTS.md`; `TESTING.md` 7 to 9; `ARCHITECTURE.md` section 3 rules; `app.md` invariants; `BACKUP.md`.
- `docs/specs/stage1-backup/spec.md` and `acceptance-criteria.md`; `reviews/backlog.stage1-backup.md`; `reviews/ba-business.stage1-check.md`.
- `docs/PROJECT-SPECIFICATION.md` sections 4, 5, 7 to 12.
- Code: `tools/backup` (manifest, proofs); deletion, sessions and links in `identity-service`; erasure, numbering, overdue job and recovery in `complaint-service`; jobs and upkeep in `media-service`; receiving and retrying in `notification-service`; all migrations; `infra/compose`; `scripts/ensure-*.mjs`.

**Not read:** `reviews/reconcile.stage1-check.md`. The guard blocks it for this agent. D-1 to D-6, D-12 and D-13 are taken from their copy in the 9a spec, section 3.1. If the original says more, compare it with sections 3 and 6 here.

**Not inspected:** `api-gateway`, `geo-service` and `catalog-service` beyond their migrations; the three applications; how `pg_restore` behaves. No restore was tried, so statements about behaviour after one come from reading code.

## 2. Requirement quality

| Source | Assessment |
|---|---|
| NFR-07 "Recovery is tested" | **Ambiguous.** It says neither what a recovered system must do nor who decides. `backup:check` proves the data, "not that the platform works" (product specification 10.1) |
| NFR-07 "at most 24 hours may be lost" | Clear for data. Silent on telling people. Recovery time is measured, not limited (D-3) |
| PRV-07 | Clear in normal use. **Silent on a restore**; D-5 fills this, with the gap in G-1 |
| Slice: "without deleted accounts" | Testable with D-5 |
| Slice: "without old sessions" | Testable: no cookie from before the restore works. Old one-time links are not mentioned (G-3) |
| Slice: "without lost evidence" | Testable: every closed complaint opens with its evidence |
| Slice: "the system works again" | **Not testable as written.** Proposed meaning: AC-01 in section 7 |
| `TESTING.md` 9 "Rollback and database migrations have been tested" | **Undefined.** There is no release, no version number and no statement about data (Q-5) |

## 3. Who restores, when and into what

**Who:** the operator, as in 9a (computer, Docker, `.env`, both keys). No application role. A platform admin then checks staff access (Q-2).

| Target | Example | What must hold |
|---|---|---|
| Empty | New computer, lost volume | Restore after `infra:up`, **before** `env:start`. That command would seed and import a new map first |
| Map only | The operator ran `env:start` first | Not empty, but holds no person or complaint. A likely mistake, so the message must say what to do |
| Damaged | One database or the storage is lost | Newer data may still be readable. It must not disappear without a decision |
| Still running | Wrong terminal, wrong computer | Refused while any service is connected. Nothing changes |

**What the operator sees and confirms:** the target; the set, its data time and age; what the target holds now (counts of accounts, complaints and files, and the newest complaint time); the sentence "everything after <time> will be lost". Then a typed confirmation, not only Enter.

**Never lost by accident:** the data in the target, the backup folder, and the `_test` and `_api` databases on the same server (`scripts/ensure-databases.mjs`).

## 4. What must be true after a restore

| Subject | Observable result | Basis |
|---|---|---|
| Deleted accounts | An account in the newest readable list cannot sign in; its address is in no database and can be registered again | D-5, PRV-07 |
| Their complaints | Still public with text and files as before, linked to nobody; subscriptions gone; no email to that person | PRV-07; `eraseCitizen` in `postgres-complaint-store.ts` |
| Sessions | Every cookie from before is refused, for residents and staff | Slice text; sessions are in the `identity` dump |
| Links and second steps | Links and second steps from before do not work; a new one can be requested | G-3 |
| Blocked staff | Whoever is blocked in the restored data cannot sign in and holds no complaint in progress. Later blocks: Q-2 | STF-06 |
| 2FA | Staff sign in with their existing app. The key in the new `.env` is the one that opens the secrets | D-6; the `.env` trap, 9a spec 4.5 |
| Evidence | Every `CLOSED` complaint opens with at least one evidence file | Invariant 1 |
| Complaint numbers | No new complaint gets a number that was used after the backup | "Never reused": complaints spec DF-07 |
| Deadlines | Not extended. An overdue complaint becomes a priority within 15 minutes of the start, with one log entry | SLA-02; `mark-overdue.ts` |
| Reopening window | The stored end stays, also when it passed during the outage | LIF-09 |
| Emails | Q-3 | NOT-07 |
| Internal messages | Every effect that was under way at the backup happens once; none from after the backup is applied | `ARCHITECTURE.md` rule 5 |
| Unprocessed files | They become "failed" and do not hang; the complaint stays valid and its author sees it | CMP-02. By reading: a missing original fails after 3 attempts (`jobs.ts`) |
| Logs | Entries up to the backup are identical; the three logs still refuse changes | Invariant 7 |
| Public site | Map, history and complaint pages open. Closed to everybody until the steps above are done | PRV-07 |

## 5. Gaps and conflicts, most important first

**G-1 (High). Deletion is not finished when only the account is deleted again.** The databases are copied one after another, `complaint` before `identity` (9a spec 4.4), and the message broker is not saved. A resident who deletes the account between the two copies is deleted in `identity` but still linked in `complaint`, and the event can be lost. So the rule must cover `complaint`, `media` and `notification`, **also when the newest backup is restored**. The list itself matters when an older set is restored.

**G-2 (High). Protection decisions made after the backup are undone.** D-5 names only deleted accounts. Also lost are:
- blocks of staff, removed roles and 2FA resets: a dismissed person can sign in again (STF-06);
- a text or file hidden after it had been approved, and hidden evidence: these become **public** again (PRV-04, PRV-06);
- password changes: an old, possibly stolen password works again.

None can be recovered from the newest backup, so people must be told (Q-2).

**G-3 (High). Old links come back.** A set-password link is valid for 72 hours. One that was unused at the backup and used since is usable again. Ending sessions alone is not enough.

**G-4 (High). ARCHITECTURE forbids this slice.** Rule 1 of section 3 says that an operator tool "changes none of them". A restore replaces all six databases. The sentence was approved as P-9 of 9a and needs a new approval (Q-4).

**G-5 (High). Invariants 1, 2 and 7 have no wording for a restore.**
- 1 allows no exception "for any role, script or migration". A set that fails the evidence proof must therefore be refused, with no option to override.
- 2: a restore writes statuses without the domain model. It must bring back only what the model had saved.
- 7: log entries from after the backup disappear. They are lost, not changed, but the difference has to be written down.

**G-6 (High). Emails cannot be both complete and never repeated.** An email waiting at the backup may have been sent before the loss. The restored data cannot show which (Q-3).

**G-7 (Medium). Complaint numbers would repeat.** The counter returns to its old value (`nextval('complaint_number')`), while residents hold emails with later numbers. The rule "never reused" already decides this: skip ahead. Gaps are allowed. The size of the jump is technical, but it must exceed what one day can bring.

**G-8 (Medium). Messages from after the backup.** In a damaged system the broker can still hold events about complaints that no longer exist. They must not reach the restored system.

**G-9 (Medium). A half-finished restore must not look finished.** After an interruption, a full disk or a crash, the services must not serve mixed data. The operator must learn what state the target is in and that the command can be repeated.

**G-10 (Medium). Nobody is named to tell people, and the platform has no notice function.** See section 5.1.

### 5.1 What is lost, and who is told

| Who | Lost since the backup |
|---|---|
| Residents | New complaints (the link in the email leads to nothing), new accounts, subscriptions, password changes, reopenings, **and account deletions** |
| Executors | Taking, closing, rejecting and transferring; evidence has to be uploaded again |
| Portal admins | Moderation and hiding of files; access decisions |
| Platform admins | Blocks, roles, 2FA resets; categories, departments, routes, settings and reasons |

Proposal: the command prints the lost period in the city's time and in UTC, and `BACKUP.md` gets this table with "the operator tells the platform admin, who tells the others". No screen or mass email in stage 1, because there are no real residents. Add two items to "before launch": how residents are told, and the lawyer's word on whether such a loss must be reported.

### 5.2 Failure, and a wrong or partial backup

| Case | Expected |
|---|---|
| Other backup key, damaged, incomplete or `.partial` set | Refused before anything changes, with the messages of 9a |
| Set that never passed the check | Refused; the message names `backup:check` |
| `create` had named missing files | Refused, because such a set never passes. An older set may be chosen with `--set` |
| Older set although a newer one exists | Allowed after a clear warning. Deletions come from the newest set whose list can be read; if a newer set cannot be read, say so |
| Set newer than the code | Refused; the commit in the manifest is named |
| Set older than the code | Restored, then migrated forward |
| `.env` holds another 2FA key | Refused, naming the setting without its value |
| 2FA key lost for good | Data must still be recoverable. `staff:reset-admin-2fa` exists, and an admin can reset the others. Describe this in the instruction |
| Another backup command is running | Refused, as in 9a |

### 5.3 Lower-priority notes

- Files attached between the copies of `complaint` and `media` can belong to a complaint that does not exist. They are never cleaned up, and nobody sees them.
- Repeating **all** old events would send emails about complaints from before delivery 7a, against the product specification, section 7. Only recent ones may be repeated.
- Restored recovery codes that were used after the backup work again. This belongs in the note to staff.
- Unattached files expire after 24 hours as usual, so most are gone at the first start.
- After a restore, the instruction should ask for a new `create` and `check` at once.
- Google settings and other values of `.env` are not in a backup. The instruction needs a list of what to fill in again.

## 6. Task against the product specification and the code

| Subject | Status | Evidence |
|---|---|---|
| Restore into a working system | NOT IMPLEMENTED | Product specification 10.1 "Not built"; `package.json` has only create, check and prune |
| Reading, refusing and proving a set | IMPLEMENTED, reuse | `tools/backup/src/check.ts`, `prove.ts` |
| Erasing a resident in other services | IMPLEMENTED for the event | `complaint-service`, `media-service` and `notification-service` consume `citizen.deleted.v1` |
| Repeats of one event are recognised | IMPLEMENTED | `processed_event`; primary key of `delivery` and `complaint_notice` |
| Ending all sessions at once | NOT IMPLEMENTED | `revokeSessions` works per account |
| Going back one version | NOT IMPLEMENTED, never tried | Product specification 11: "not verified" for departments and routes |

**Drift and missing statements**

- `ARCHITECTURE.md` rule 1 matches 9a and becomes wrong with 9b (G-4).
- "Never reused" is only in the complaints spec (DF-07). `ARCHITECTURE.md` says just "ascending from 100001", and `REQUIREMENTS.md` has no rule on numbers. The feature spec is right.
- `BACKUP.md` section 4 says that deletions are repeated "from the list in the newest backup". That is correct but incomplete (G-1).
- I found no contradiction between the 9a documents and the backup code that I read.

## 7. Smallest useful slice

Together, restore and going back one version give 13 criteria. **Proposal: split.**

**9b-1 `stage1-restore`: "After a loss the system works again."** Changes `tools/backup` and documents; no application; no service change expected.

| # | Criterion in one line | From |
|---|---|---|
| 1 | From a checked set, the two keys and an empty system, the platform works: the map opens; a closed complaint shows its evidence; a resident and a staff member with 2FA sign in; a new complaint goes all the way to the closing email | NFR-07 |
| 2 | Refused without any change: services connected, wrong backup or 2FA key, another command running, no confirmation | NFR-07, D-6 |
| 3 | Refused without any change: a damaged, partial or unchecked set, a closed complaint without evidence, a set newer than the code | NFR-07, invariant 1 |
| 4 | A target that holds data is handled as decided in Q-1 | NFR-07 |
| 5 | Deleted accounts are gone in all services, with the newest set and with an older one | PRV-07, D-5 |
| 6 | No session, link or second step from before works; blocked staff stay out and hold no complaint | STF-06 |
| 7 | New complaint numbers do not repeat used ones; overdue complaints become a priority within 15 minutes | DF-07, SLA-02 |
| 8 | Emails and messages under way behave as decided in Q-3; nothing from after the backup arrives | NOT-07 |
| 9 | Files that were being processed end as failed; the complaint stays valid | CMP-02 |
| 10 | An interrupted restore never looks finished and can be repeated | NFR-07 |
| 11 | The command reports the lost period and the time taken; a person can follow `BACKUP.md`; one recovery on a disposable copy is recorded | NFR-07, D-2, D-3 |
| 12 | No personal data or secret in output, process arguments or plain files | Invariant 8 |

**9b-2 `stage1-rollback`: "Going back one version is tried."** Three or four criteria, no product code expected (Q-5).

**Out of scope:** restoring one complaint, one city or one database; a point in time between backups; a maintenance page; messages to residents; a separate record of deletions (D-5, before launch); a limit on recovery time (D-3); the schedule (D-2); undoing migrations.

## 8. Decisions for the human

**Q-1. What may a restore do with a system that already holds data?**
- A. Only an empty system is accepted. The operator empties a damaged one by hand.
- B. An empty system is filled directly. One with data is refused by default. With an explicit option and a typed confirmation it is replaced, and the old databases are kept aside until the operator removes them.
- C. Replace after a confirmation, keep nothing.

**Recommended: B.** With A the most dangerous step, deleting volumes by hand, has no protection. C can lose newer data for good. Cost of B: more work, disk space, and a copy with personal data that must be removed within the retention period. If the damaged system still answers, the command advises `backup:create` first; its list of deletions is then the newest (D-5).

**Q-2. What about staff blocks and hidden content from after the backup?**
- A. All staff must sign in again. Blocks found in a newer readable backup are repeated like deletions. For the rest, the instruction has a platform admin check the staff list and portal admins check hidden files, before the site opens to the public.
- B. As A, and in addition every staff account stays locked until a platform admin releases it.
- C. Only mention it in the instruction.

**Recommended: A.** B is safest, but it stops all work after every restore. With C a dismissed person can sign in without anybody noticing. A depends on people remembering up to 24 hours.

**Q-3. Emails that were waiting at the moment of the backup?**
- A. Send them if they are at most 24 hours old, and drop older ones. Somebody may get a second copy.
- B. Drop all. No second copy, but a resident may never hear about a closing or rejection.
- C. Send all, whatever their age.

**Recommended: A.** It keeps the existing 24-hour limit for retries. It is a recorded exception to "duplicate emails are not sent" (NOT-07), for a restore only. Account emails with an old link are not sent in any option.

**Q-4. May the rules get a sentence about restoring?** Proposed:
- `ARCHITECTURE.md` rule 1: "An operator tool may read several service databases. Only a restore writes to them: it replaces all six together while no service runs, and then applies the steps that a restore needs."
- `app.md`, below the invariants: "A restore brings back states and log entries as they were saved. It changes no status and no saved entry, and refuses a backup in which a closed complaint has no evidence. Entries from after the backup are lost."

- A. Yes, both. B. Only `ARCHITECTURE.md`. C. No.

**Recommended: A.** Invariants 1 to 9 themselves stay unchanged. With C the slice contradicts the documents.

**Q-5. What does "going back one version is tried" mean in stage 1, and is it a slice of its own?**
- A. On a disposable copy, the code goes back to the commit before the last database migration (`2998e18`, rejection reasons) while the database stays as it is. The main journeys work and no data is lost; then forward again. If a later version cannot do this, the way back is the backup made before the update, with the loss of everything since. Own slice, 9b-2.
- B. Only the way through the backup, inside 9b.
- C. A, for every migration so far.

**Recommended: A.** Migrations only go forward, and several were written with the previous version in mind (`0002_department_admin.sql`, `0004_rejection_reason_admin.sql`), but nobody has tried it. B loses data at every step back. C tests versions that nobody ran. The instruction also gets the rule "make and check a backup before every update".

**Decided already or by existing rules, so not asked:** the source of the deletion list and the loss of later deletions (D-5); who keeps the keys (D-6); up to 24 hours of loss (D-3); numbers are never reused (DF-07); deadlines and reopening windows are not extended (SLA-01, LIF-09); unprocessed files are lost (9a).

**For the test plan:** acceptance needs its own disposable stack. A restore must not be tried on the `msrp` containers of this computer without the human's explicit word.

## 9. Readiness

**MINOR QUESTIONS.** The basis from 9a is sound and the scope is clear. Q-1 to Q-4 decide the content of 9b-1; Q-5 decides the split. After the answers, the criteria in section 7 can be written.
