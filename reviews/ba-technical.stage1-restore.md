# Technical analysis: stage1-restore (slice 9b)

Date: 2026-12-27, commit `4ad9622`. Read-only. No docker, `infra:*`, `backup:*`, test or service was run.
Marks: **[seen]** read in code or a document; **[inferred]** follows from the code, not run; **[estimate]** a calculation.

**Verdict: MINOR QUESTIONS**, on condition that the slice is split (section 9). Seven decisions are open (section 8).

## Summary

1. The restore can reuse most of 9a: opening and verifying a set, `pg_restore`, all eight proofs, the lock.
2. **A restored set is not consistent by itself, even the newest one.** The six snapshots differ by moments, and events sent in between are marked as published but may never have reached the receiver. Results: a deleted account still linked to its complaints, a staff block not applied, a photo that stays "processing" and blocks moderation. These events must be sent again.
3. **RabbitMQ must be empty.** One newer `staff.access-changed` message locks a staff member out of all actions.
4. **Storage needs more than the bytes.** The manifest has no content types, and nothing in the backup holds the public policy of the map bucket. Without that policy the map does not open.
5. `ARCHITECTURE.md:79` says an operator tool "changes none of them". A restore contradicts this and needs approval.
6. Restore and rollback together exceed 12 criteria. Split them.

## 1. Inputs

- Task; `REQUIREMENTS.md` (NFR-07, PRV, NOT); `SLICES.md`; `TESTING.md` 9; `ARCHITECTURE.md`; `BACKUP.md`; `docs/PROJECT-SPECIFICATION.md` (backup and version passages).
- `docs/specs/stage1-backup/` (spec, risk, part of the criteria); `reviews/backlog.stage1-backup.md`; `reviews/ba-technical.stage1-check.md`; `reviews/nfr-performance.stage1-backup.md` (part).
- Code: `tools/backup`, `tools/osm-import`, `scripts/`, `infra/compose`, `tests/api/stack`; start-up, events, deletion and jobs of `identity`, `complaint`, `media`, `notification`, `catalog`; migrations.
- **`reviews/reconcile.stage1-check.md` was not read:** the guard hook refuses it for this agent. D-1 to D-6, D-12 and D-13 are taken from `docs/specs/stage1-backup/spec.md` 3.1, which repeats them. The report of `ba-business` was not opened.

## 2. Requirement to implementation

| Requirement | Status | Exists [seen] | Missing |
|---|---|---|---|
| NFR-07 databases return | Partly | `check-container.ts:104` restores all six into a throwaway container; `prove.ts:211` proves them | A real target, checks of the target, writing |
| NFR-07 files return | Partly | `unseal`, checksums, list in the manifest | `storage.ts:19` only reads: no upload, buckets, types or policy |
| NFR-07 the system works | Not implemented | `PROJECT-SPECIFICATION.md:608`: "no service is started" | Steps before the start; a trial with services |
| PRV-07 deleted accounts | Not implemented | Source: `citizen.id`, `deleted_at`. Erasing: `resident-accounts.ts:216-247` | A command without a signed-in resident; reading the list from another set |
| Old sessions and links | Not implemented | `revokeSessions`, `endChallenges`, `cancelLinks`, each for one account | The same for all |
| Invariant 1 evidence | Partly | Snapshot order (`databases.ts:6`), proof `prove.ts:133` | The same proof on the target before any service starts |
| Release rule: rollback | Partly | Tried for 7a and 7b (`human-review.stage1-emails.md:15`, `human-review.stage1-deadline.md:15`) | Not verified for 8a-2, 8a-3, 8b-1, 8b-2 |

No public endpoint, contract, screen, permission or translation changes. The permission matrix stays as it is.

## 3. How a restore can be built

### 3.1 Target and order

| Topic | Finding |
|---|---|
| Empty target | `infra:up` creates the six databases empty (`ensure-databases.mjs`). `env:start` goes on to migrate, seed a test city, import Kyiv and start everything (`package.json`). So the operator must run only `infra:up`; after `env:start` the target is not empty |
| Wrong target | `infra/compose` fixes `name: msrp` and its ports, so a second checkout reaches the same containers [seen]. `verifySource` compares server and container, but also requires migrated databases (`source-databases.ts`), so it needs a variant for empty ones |
| Protection of logs | Triggers refuse `UPDATE`, `DELETE` and `TRUNCATE` on the logs. Emptying a used database would break invariant 7. A full dump creates the triggers after the rows, so a restore into a new database works, as the check proves |
| Half-finished restore | Safest shape [inferred]: restore into databases with temporary names, prove them, then rename. Services never see partial data, and a repeat drops only what carries the tool's own name |
| Order | Databases, files, proofs, `db:migrate`, steps of sections 4 to 6, rename, then services. Files before services: `cleanUp` and `sweep` run at once on start (`media-service/start.ts:106-107`) |
| Older set | The identity command expects the current schema, so migrate before it. Refuse a set with migrations that the checkout does not know: the migrator only compares times (`drizzle-orm` `dialect.js:62`) and would start silently |

### 3.2 Contents

- **Owners, roles, extensions:** one database user for all services; the check already restores with `--no-owner --no-privileges` and gets the extensions from the dump. Nothing more is needed locally.
- **`osm_import`:** tables without rows. With a restored current release, `map:import --if-missing` does nothing (`import-city.ts`, `ensureImported`).
- **`db:seed`** adds the invented test city when it is missing, so it must not run after a restore of real data.
- **Statistics:** run `ANALYZE` afterwards; search and lists depend on it [inferred].
- **Map bucket:** `uploadTiles` creates it, sets the public-read policy and sends type and cache headers (`tiles.ts:156-181`). The geo service creates nothing. The restore must do all of it.
- **Media bucket:** private. Types can be derived: preview and photo `image/jpeg`, video `video/mp4` (`container-media-processor.ts:146`), from `media.kind`. Signed links do not set a type, so a video without one may not play [inferred].
- **`media-uploads`:** not in the backup. It must exist; `media-service` creates it.

### 3.3 What must be stopped, and how to see it

All services. Three independent signs, without trusting the operator:

1. no other client in `pg_stat_activity` on the six databases;
2. no consumer on any queue;
3. no answer on the service ports.

Check again just before the rename. PostgreSQL also refuses to rename a database that is in use.

## 4. Deleted accounts

**The list (D-5).** The manifest holds only count and latest time. The IDs are in the `identity` dump of the newest readable set, so that dump must be restored into the existing check container and queried. If the newest set is damaged, say which set the list came from.

**Two cases, both needed:**

| Case | What is wrong | Remedy |
|---|---|---|
| Newest set | `identity` (second snapshot) can know a deletion that `complaint` (first) does not. The outbox row says published, so it is never sent again | Publish all `citizen.deleted.v1` rows of the outbox again |
| Older set | The account is alive again everywhere | Erase it in `identity` and publish a new event |

**Who does it.** `identity-service`, as a command beside `staff:create-admin`. `ResidentAccounts.delete` cannot be called as it is: it needs a recent session and Redis. Its erasing part should be shared, not copied. The IDs come through standard input, not arguments. Keep the original deletion time.

**How it travels.** Outbox, then:

- `complaint-service` unlinks the author, subscriptions and submissions, once per event ID (`postgres-complaint-store.ts:172`);
- `media-service` removes unattached files and the owner, once per event ID (`postgres-media-store.ts:200`);
- `notification-service` forgets the resident; repeating is harmless.

Invariants 2, 5, 6 and 7 hold: no status, no log entry and no foreign database is touched by a service.

**Limits.** The unlinking happens only after the services start, so the proof needs a second look after the start. Deletions since the last backup are lost (D-5).

## 5. Sessions, links, staff, 2FA

- **Sessions** live only in `identity.session` and are read on every request (`sessions.ts:55`). Ending all rows signs everybody out. Redis holds only attempt counters (`rate-limiter.ts`); the Google state is a cookie. Redis needs nothing.
- **One-time links:** a link that was used after the backup is unused again. Validity is 1 to 72 hours (`one-time-link.ts:5`). Cancel all open links and second-factor steps. Their waiting emails are then not sent. People ask for a new link; approved staff without a password can use "forgot password".
- **Returned to the old state, and not repairable from the backup:** passwords changed since, 2FA reset since (the old authenticator works again), used recovery codes, blocked staff, changed roles. See Q-3.
- **2FA key:** services read it from `.env`, the operator keeps another copy. `ensure-env.mjs` makes a new key under ID `1`. The restore must compare **the key in `.env`** with the kept key and open the stored secrets, and refuse otherwise. `checked.enc` already holds a fingerprint.

## 6. Events, emails and jobs

**Events between snapshots [inferred from the order and the relays].** The relays send only rows without `published_at`.

| Event | Receiver older or message lost | Result if not sent again |
|---|---|---|
| `media.ready` / `media.failed` | `complaint` | File stays `PROCESSING`; nothing else corrects it, and moderation is refused (`domain/moderation.ts:97`) |
| `citizen.deleted` | `complaint` | Section 4 |
| `staff.access-changed` | `complaint` | A blocked person keeps their complaints |
| `complaint.*` | message lost with the broker | An email is never sent |

Clearing `published_at` sends them again through the outbox. Receivers ignore known IDs. **It must be limited to a window** (proposed: from 24 hours before the first snapshot): complaint events older than step 7a were never seen by `notification-service`, so sending everything would email residents about old complaints. `citizen.deleted` may be sent without a limit. `complaint.*` events follow the answer to Q-4, because they only cause emails.

**Emails.** `notification` is the newest snapshot, so events it knows are not repeated. Two gaps remain: an email that was waiting in the backup and sent afterwards goes out twice (with the same Message-ID), and a first attempt is always made, however old the row is (`delivery.ts:38`). See Q-4.

**RabbitMQ.** An empty broker is right: the queues are declared again on start. A broker with old messages is dangerous: an access event with a higher revision than the restored `identity` makes every staff action answer 403 (`staff-actions.ts:225`, `moderation.ts:57`), and later real changes are ignored (`postgres-staff-actions.ts:90`). The restore must refuse when any queue, dead-letter queues included, holds a message. The tool has no RabbitMQ access today; `amqplib` is already used in the repository.

**Jobs at start.**

| Job | Effect on restored data |
|---|---|
| File cleanup | Deletes unattached files past 24 hours. Evidence is attached, so it stays, provided the evidence proof passed before the start |
| Unprocessed uploads | The original is gone: three attempts, then `FAILED`; or `FAILED` at once after 24 hours (`postgres-job-store.ts:96`). Correct end, but the resident's file is lost |
| Unfinished submissions | Files are released after 120 seconds. Correct |
| Deadline | Marks complaints that became overdue meanwhile. Correct, though complaints closed after the backup are open again and may be marked |
| City lists | `complaint` and `catalog` switch off every city that geo does not list (`postgres-complaint-store.ts:206`, `postgres-catalog-writer.ts:62`). Geo must be complete before they start |

**Complaint numbers.** The sequence `complaint_number` returns to its old value, so numbers that residents already received would be given to other complaints. It must jump forward (Q-5).

## 7. Conflicts and drift

| No. | Severity | Finding | Trust |
|---|---|---|---|
| C-1 | High | Snapshots are not consistent for events (section 6). `stage1-backup/spec.md` 4.7 names the outbox rows in the dumps as what 9b needs. They do not help unless they are sent again | The code |
| C-2 | High | Old broker messages lock staff out | The code |
| C-3 | High | `ARCHITECTURE.md:79`: the tool "changes none of them" | Needs Q-6 |
| C-4 | High | Manifest and spec 4.7 lack content types and the bucket policy | Derive them; the format need not change |
| C-5 | Medium | `env:start` is the documented way to start (`PROJECT-SPECIFICATION.md:595`), but it fills an empty system before a restore | The instruction must name `infra:up` only |
| C-6 | Medium | The evidence proof looks only at files that are `READY` in `complaint` (`prove.ts:139`), so a file stuck in `PROCESSING` passes unnoticed | The restore needs its own check |
| C-7 | Medium | `TESTING.md:173` does not say what "one version" is. The last four commits have no migration, so going back one commit proves nothing about the database | Q-7 |
| C-8 | Medium | Scope: over 12 criteria | Section 9 |
| C-9 | Low | `test:stack --large` has no Kyiv map (`large-data.ts`), though the recorded test in `BACKUP.md` had one | The code |

**Interruption and repetition.** With temporary names and a rename at the end, a repeat starts the databases again and skips files that are already there with the right content. The six renames are not one step, so the tool must recognise and finish a partly renamed target. The identity command must be one transaction and skip accounts that are already erased.

## 8. Decisions for the human

**Q-1. Split the slice?**
- A: 9b-1 restore, 9b-2 going back one version. B: one slice.
- **Recommended: A.** B breaks the limit of 12 criteria.

**Q-2. What may the restore write into?**
- A: only an empty system; anything else is refused, with no option to force it. B: also a used one, whose databases are renamed and kept.
- **Recommended: A.** It cannot destroy a healthy system. Cost: after damage without a lost disk, the operator first sets the old volumes aside by hand, following the instruction.

**Q-3. Staff who were blocked after the backup can sign in again. What happens?**
- A: everybody is signed out, and the command prints the time of the data and tells a platform admin to check the staff list before the portal is opened. B: all staff except platform admins start blocked.
- **Recommended: A.** B would return all complaints in progress to the queue. With A the gap stays open until somebody checks.

**Q-4. Emails about complaints that were waiting in the backup?**
- A: send them if the data is at most 24 hours old, otherwise drop them. B: always send. C: always drop.
- **Recommended: A.** A few may arrive twice, against the wording of NOT-07. C avoids that, but some residents never hear of a result.

**Q-5. How far do complaint numbers jump?**
- A: 10,000. B: a number that the operator enters. C: no jump.
- **Recommended: A.** It leaves a visible gap. C gives two residents the same number.

**Q-6. May the operator tool write into service databases during a restore? (Ask: architecture rule)**
- A: yes, only into a system that it restores itself and while all services are stopped; `ARCHITECTURE.md` says so. Accounts, sessions and links are still changed by a command of `identity-service`. B: every service gets its own command.
- **Recommended: A.** B touches four services and breaks the slice limit.

**Q-7. Which step back is tried?**
- A: from the present version to `b8c2057`, the one before the last migration (rejection reasons), and forward again. B: one step for each of 8a-2, 8a-3, 8b-1 and 8b-2.
- **Recommended: A**, with the other three recorded as an exception for 9f. B gives fuller proof but means four trials instead of one.

**Technical proposals, no answer needed unless you object:** `pnpm backup:restore --set <name>`, with the set always named; only sets that passed the check; the target is printed and must be confirmed by typing the set name; all sessions, links and second-factor steps end; a second command after the start proves that deleted accounts are unlinked and no file is stuck.

## 9. Size and split

| Slice | Content | Touches | Criteria |
|---|---|---|---|
| **9b-1** `stage1-restore` (Critical) | Restore into an empty system and safe return to work | `tools/backup`, `identity-service` | 12, below |
| **9b-2** `stage1-rollback` (checks only) | One step back and forward on a disposable stack, recorded | No product code; defects become Fast fixes | About 3 |

Criteria of 9b-1: full restore; unsafe target refused; bad set or key refused, also the key in `.env`; running services or a filled queue refused; deleted accounts; sessions and links; stuck files and lost events; emails; numbers; interruption and repeat; services start, the map opens, evidence is shown and survives the cleanup; no personal data in the output. That is exactly 12, with no reserve. 9b-1 cannot be cut further without a restore that is unsafe to use.

## 10. Testing

| Layer | Content |
|---|---|
| Unit | Target decision, choice of the list, event window, types of files, jump of the number |
| Integration, `tools/backup` | Own PostgreSQL, storage **and RabbitMQ**; a set where an event falls between two snapshots; kill during databases, files and rename |
| Integration, `identity-service` | The new command: twice, unknown IDs, one transaction. Model: `account-deletion.spec.ts`, `admin-cli.spec.ts` |
| Whole system | Real services on the restored data. Not in the shared stack: `tests/api` uses the shared containers |

**Without the shared containers.** `infra/compose` cannot be started twice. `test:stack` starts only PostgreSQL and storage, and fills tables by hand: no outbox events, no passwords, and complaints that refer to objects that do not exist. For 9b it needs RabbitMQ, Redis and a mail stub on random ports, services started with their own ports and settings, and data made through the services. ClamAV is needed only to upload new files. This test stack is probably the largest single piece of work.

**Duration with `--large` data [estimate].** Measured in 9a: create 43 s, check 14 s, for 6,039 files and 1.7 GB with the Kyiv map. Restore: databases 20 to 45 s on a real disk, upload 40 to 70 s, reading back 15 to 20 s. **About 1.5 to 3 minutes**, plus the start of the services. Not measured; no limit is set (D-3).

**Trial of going back.** There is no command and no migration backwards. Old code on the new database should start: the migrations of steps 8a and 8b only add columns, tables and checks or widen a check, and the older migrator finds nothing to do [inferred]. The trial needs two checkouts with their own installs, the stack above, and data made by the new version (a renamed, an added and a disabled reason). Then: old version runs, a complaint is submitted, rejected and closed; new version again, nothing lost. Do not use `env:start`: it reaches the shared containers. Known effect of going back past 8a-2: units of deleted departments become active again.

## 11. Regression risks

1. A restore into the user's own `msrp-*-1` system. Q-2 A and the typed confirmation guard against it; the refusal needs a test.
2. Sharing the erasing code changes `ResidentAccounts.delete`. Its integration tests must stay unchanged and pass.
3. Moving the policy and headers of the map out of `osm-import` touches the import.
4. `tools/backup` stops being read-only: `ObjectStorage` ("Only reads") should stay so, with a separate writer.
5. Sending events again under load: 50 per batch, harmless at these sizes [inferred].

## 12. Lower-priority notes

- A file attached between the snapshots to a complaint that the backup does not have stays in storage for ever, attached to nothing. Count and report it.
- Links in emails to complaints lost with the last day lead to "not found".
- Backlog items 2 (`git` receives the keys), 3 (lock after a crash) and 15 (password in the output) matter more once the tool writes. Item 3 can block a recovery.
- After a restore from an older set, make and check a new backup at once. Until then the newer sets hold the only full list of deletions.

## 13. Not inspected

- Nothing was run: consistency gaps, behaviour of old code on the new database and all times are from reading.
- Front-end code, Pact files, `api-gateway` beyond its start, content of the help articles.
- Loss of only the databases or only the files is not designed here; Q-2 A excludes it.
- Production hosting, other storage products, Linux.
