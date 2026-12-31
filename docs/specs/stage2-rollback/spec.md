# Specification: stage2-rollback (slice 11h-4)

Tier: standard, without a browser and without testers (owner's rule). Sources: `TESTING.md` 9, NFR-07, [ROLLBACK.md](../../app-core/ROLLBACK.md), [BACKUP.md](../../app-core/BACKUP.md), the method of [stage1-rollback](../stage1-rollback/spec.md). Written by reading; nothing was run.

**Current version**: the commit of the trial, with all product code of stage 2. **Older version**: `e28fb1a`, the release of stage 1.

## 1. Why

`ROLLBACK.md` does not apply since stage 2: a new service, `analytics-service`, and seven new database files came after the version that it was tried with. The last recovery (2026-12-30) was tried before overdue thresholds, the state of alerts and the emails to controllers existed. The release rule "rollback and database migrations have been tested" needs both.

## 2. Scope

**In scope:** one trial by hand of going back to `e28fb1a` and forward again; one trial by hand of recovery from a backup of the current version; both on one temporary system with invented people; `ROLLBACK.md` and `BACKUP.md` corrected, each with its record; the trial tool learns that an older version can lack a service.

**Out of scope:** product code (a defect found is reported and becomes its own fix); integration suites, which stay not run; the older portal and panel in a browser; going back further than `e28fb1a`; changing a database back; the real system, its `.env` and its backups.

## 3. What is known from the code

| Fact | Consequence for the trial |
|---|---|
| Seven database files differ: `analytics-service` `0000`, `0001` and its journal; `catalog-service` `0005` (threshold of a unit, 20 by default) and its journal; `notification-service` `0002` and its journal | Section 2 of `ROLLBACK.md` lists exactly these |
| The older version has no `analytics-service` | No statistics, alerts or emails about them while back; its database stays as it is |
| The queue of the statistics is durable and bound in the message broker | Events of the older version wait there and count after the way forward |
| The history is read again at every start of `analytics-service` | A lost queue would lose no figure either |
| The older backup commands do not know the statistics database | Backups while back come from the second folder with the current version, as before |
| `test:stack start --code` starts every service of the current list | It fails on an older copy without `analytics-service`; section 5 |

## 4. The trial

### 4.1 Safety, before anything starts

As section 4.1 of `stage1-rollback`: only containers, volumes and ports of the temporary system (names with `msrp-bktest-`), never `infra:up`, `infra:down` or `env:start`, no reading of the repository's `.env`, and the versions run in clones in the scratch folder. The containers `msrp-*` and all volumes of the computer are listed before and after. At the end everything of the trial is removed.

### 4.2 Data

The invented system of `test:stack up --system`, restored by the current version. On it, through the API: the threshold of one unit is changed; that unit goes above it, so an alert is shown and the controller gets one email; the statistics of the city are read and written down (month and year, with districts, departments and alerts).

### 4.3 Steps

| Step | What | Must be true |
|---|---|---|
| R1 | Current version: `backup:create`, `backup:check`; stop; snapshot S1 | Both exit 0, no proof fails |
| R2 | To `e28fb1a`: checkout, install, `db:migrate`; snapshot S2 | S2 equals S1 |
| R3 | Start the older version; the work of AC-01; a backup from the second folder | Seven services ready |
| R4 | Stop; snapshot S3; back to the current version: install, `db:migrate`; snapshot S4 | S4 equals S3 |
| R5 | Start the current version; the checks of AC-02 | Eight services ready |
| R6 | `backup:create`, `backup:check`; write down the statistics, thresholds and alerts; then make changes that the recovery has to lose | Both exit 0 |
| R7 | Second, empty temporary system with these backups: `backup:restore`, start, `backup:verify` | `Verified`, exit 0 |
| R8 | The checks of AC-03; remove everything | Nothing left |

A snapshot holds every row of every table of the seven databases, the sequences, and the key, size and ETag of every stored file, taken with all services stopped. Allowed differences between S1 and S3: rows that the work of the trial or a background job made or changed, each named in the record. An unexplained one fails the trial.

### 4.4 When something goes wrong

- A mistake in the script of the trial: it is corrected and that part is done again; the record says how often.
- A defect of the product: the trial stops there, the human decides. Nothing is repeated until it passes.

## 5. Change of the trial tool

`tools/backup/test/support/stack-system.ts`: `start --code` leaves out a service whose folder the other copy does not have, and prints its name. It refuses this for the present copy and when any service other than `analytics` is missing, so that a wrong folder is still noticed. Unit test. No product code.

## 6. Documents

- `ROLLBACK.md`: the older version, the list of section 2, what is missing while back (statistics, alerts, their emails, thresholds, downloads) and whom to tell, what happens to the figures afterwards, limits, a new row of the record. The record of 2026-12-27 stays.
- `BACKUP.md` 12: a new row. Other sections only where the trial shows them wrong.
- `PROJECT-SPECIFICATION.md` 10.3 and the limits: "not tried since stage 2" goes.

## 7. Open points

| ID | Choice made | Reason |
|---|---|---|
| O-1 | The older version is `e28fb1a`, the release of stage 1, not the commit before the last one | It is the version that people would return to, and the largest step |
| O-2 | The small change of the trial tool in section 5 | Without it the older version cannot be started |
| O-3 | The older portal and panel are not looked at in a browser; the record says so | Owner's rule: no browser journeys or testers |
| O-4 | Mistakes in the trial's own script may be corrected and that part repeated; a defect of the product stops the trial | "One trial" would otherwise end at the first typing mistake |

## 8. As built

- Both trials passed on 2026-12-31 on `75aaf43` plus the changed trial tool. Records: `ROLLBACK.md` 7 and `BACKUP.md` 12. No defect of the product was found.
- **Found by the trial:** after `git checkout` of the older version, Git leaves the folder `services/analytics-service` with its installed packages. The trial tool took it for a service, so a folder counts now only with a `package.json` (`tools/backup/test/support/service-list.ts`, unit tests). For the operator the folder is harmless; `ROLLBACK.md` says so.
- `pnpm --filter backup test:unit` also runs the unit tests in `test/support`.
- The deadline of one complaint was moved into the past in the database of the temporary system. Everything else of the data was made through the API.
- Repeated because of mistakes in the script of the trial (O-4): the preparation twice, the self-test of the comparison once, the start of the older version once. AC-01 to AC-03 were each completed once.
- Before and after: the same 31 containers with the same start times, the same 265 volumes. Everything of the trial, its secrets included, is deleted. Two temporary folders that `test:stack down` leaves behind were deleted by hand.
