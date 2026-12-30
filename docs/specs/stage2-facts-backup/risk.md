# Risk triage: stage2-facts-backup (slice 11a-2)

2026-12-30. Based on reading only: nothing was run. Inputs: the task (`req-11a-2.md`), `reviews/reconcile.stage2-facts-backup.md` (B-1 to B-5 not yet confirmed), both analysis reports of this slug, `tools/backup/src`, `services/analytics-service/src`, the history read of `complaint-service`, `ROLLBACK.md`.

## Tier

**Standard**, with the security pass mandatory. No Critical condition applies as planned:

- Personal data: the slice changes the code that carries out PRV-07 after a restore (loops over databases, lists from two set formats), not its rules. Facts hold no person.
- Data: no existing data or backup is converted. A restore empties facts that can be built again.
- Backup format: version 2 is new, version 1 stays readable. Old code cannot read version 2, but `ROLLBACK.md` makes and restores backups with the current version only.
- Auth and permissions: unchanged.

The risk triage of 11a-1 said this slice changes how personal data is recovered. That stays true, and is the reason for the mandatory pass. It becomes **Critical** if old sets are rewritten, if the erasure or clean-up rules change, or if B-5 is answered with a partial backup (a third kind of set).

Condition: G-3 and G-4 are proven only by the integration and system tests of `tools/backup`. The test plan must run them.

## Risks nobody asked about

| No. | Risk | Evidence | Proof (allowed kinds) |
|---|---|---|---|
| R-1 | B-5 refuses a backup when only the statistics database is missing or damaged. Then no new list of deleted accounts is saved, and a restore can bring deleted accounts back. Daily backups stop too (NFR-07), for data that can be built again | `create.ts` `verifySource`; `BACKUP.md` 5 step 2 | Spec names a tried way to the last backup, or the human accepts the loss. System test of that way |
| R-2 | The dump carries the old `completed_at` and `last_read_at`. If the restore does not reset both, `verify` can report a state from before the restore, and with B-3 say `Verified` before any reading | `history_state`, `finishReading` (`completed_at` is kept by `COALESCE`); `clear()` resets both | Restore test with both values set in the set; `verify` before the start says not finished |
| R-3 | B-3 can hide real defects: once one event was skipped, "reading ended" says `Verified` whatever else differs. The tool cannot tell which differences come from the skipped event | `read-history.ts` `readAll`; `verify.ts` | System test: one refused event and one unrelated wrong fact. The warning must at least give the number of complaints that differ |
| R-4 | A complaint with no `complaint.created.v1` in the `outbox` never gets a full fact, so `Verified` never comes and nothing was "skipped" | History reads the `outbox` only; `tools/backup/test/support/data-d.ts` `submit` writes none (BA technical 6) | Fix the test data; the message names the complaint IDs |
| R-5 | One missed loop over all seven databases makes an old set fail in one command only. In `prune`, a `TypeError` stops the whole run; in the lists of deleted accounts it blocks every restore | `backup-folder.ts` `verifyStored`, `check.ts`, `restore.ts`; `prune.ts` `isGood` catches `Failure` only | Each of check, prune, restore, verify and the lists with a folder of both kinds. One set made by the code of `8b7106d`, not only a converted one |
| R-6 | A strict time check refuses valid times, such as no fraction or six digits, and the statistics lose real events | Pattern in `events.ts`; a comparison of the text with `toISOString()` would fail on them | Unit: table of valid and invalid times. Bad times of the history go in `data`: its `occurredAt` comes from a database column |
| R-7 | The check database lives in memory (default 4096 MB). A seventh database with a growing `processed_event` can make `check` run out, and a restore needs a passed check | `check-container.ts` tmpfs; PERF-4 | `size.spec.ts` with statistics rows |
| R-8 | `verify` reads two databases of a running system at different moments, and the restore sends events again | `RunningSystem`, `markEvents` | A difference reads "run again", never a defect; no `Verified` from a half comparison |
| R-9 | A restore stopped under the old code and finished with the new one has no seventh temporary database | `server.readMarker`, `openAll` over `DATABASES` | Note in `BACKUP.md`: finish a restore with the same version. No test |

## Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no | |
| `pii` | yes | PRV-07: lists of deleted accounts and clean-up over old and new sets; new output of `verify` |
| `money` | no | |
| `data-integrity` | yes | Restore of seven databases, emptying of facts, two set formats, interrupted restore |
| `external-input` | yes, low | Backup files (format version, encrypted and authenticated); times in events from our own services |
| `perf` | yes, low | Memory of `check`; `verify` compares all complaints |
| `ui` | no | No screen |
| `public-contract` | yes, operator | Backup format version 2, commands' output and exit codes, `BACKUP.md` steps |

## Specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | pii, external-input | A deleted account stays erased with old, new and mixed sets; a version 2 set made to look like version 1, or lacking analytics, is refused; the emptying reaches only the restored temporary database; no token, address, author or text in output and logs, the new refusal and warning included |
| performance | **yes, narrow** | perf, data-integrity at scale | With about 100,000 complaints and their events: `check` within the default memory, time of `backup:create`, `restore` and `verify`, at most eight connections |
| accessibility | no | no `ui` | |

## NFR gaps that need a criterion

The numbers are proposals. None was measured.

1. **The last list of deletions.** With the statistics database missing or damaged, there is a written and tried way to make a backup that keeps the deletions, or the refusal is accepted by the human as written.
2. **No false `Verified`.** After a restore `verify` never passes on state saved in the set. With a skipped event it gives the number of complaints whose statistics differ.
3. **Size.** With 100,000 complaints, `check` passes with the default `BACKUP_CHECK_MEMORY_MB`, and `verify` ends within 2 minutes.

## Exploratory charters for the final human review

1. Explore a restore on a copy of an installation, with a backup made by the previous version and newer complaints and deletions, following `BACKUP.md` word for word, to discover a manual step left out, lost complaints in the facts or a returned account.
2. Explore `verify` right after `pnpm dev`, with `analytics-service` stopped, restarted during the first reading and then `complaint-service` stopped, to discover a `Verified` that comes too early or never.
3. Explore an upgraded installation before `infra:up` and `db:migrate`, and one with a damaged analytics database, to discover whether the last backup and the deletions can still be saved.
4. Explore a restore with `analytics-service` left running, then with one impossible-time message in its dead-letter queue, to discover whether the refusal text leads the operator to a safe next step.
5. Explore one folder with both kinds of backups through check, prune and restore of the oldest, to discover a set called damaged or a command that stops.

## Result

Labels: `pii`, `data-integrity`, `external-input` (low), `perf` (low), `public-contract` (operator). Passes required: **security, performance (narrow)**. Accessibility: no. R-1 and R-3 concern B-5 and B-3 and should be before the human when they are confirmed.
