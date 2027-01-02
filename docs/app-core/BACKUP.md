# Backups

For the operator of the platform: the person with access to the computer, Docker, `.env` and the keys. Requirement: NFR-07.

Five commands save the data and files of the platform, prove that they can be restored, remove old copies, and bring a backup back. Only `backup:restore` writes to the platform. **After a loss, start at section 5.**

| Command               | Does                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm backup:create`  | Writes one new encrypted backup                                                                                |
| `pnpm backup:check`   | Restores the newest backup into a separate, temporary database and checks it. `--set <name>` takes another one |
| `pnpm backup:prune`   | Removes backups past the retention period                                                                      |
| `pnpm backup:restore` | Fills an empty system with one backup, `--set <name>`                                                          |
| `pnpm backup:verify`  | After a restore: tells when the started platform has finished its part, `--set <name>`                         |

## 1. The two keys

A person keeps two keys, **outside this computer and outside the backup**, for example in a password manager:

| Key                   | What it opens                                | Where it comes from                |
| --------------------- | -------------------------------------------- | ---------------------------------- |
| `BACKUP_KEY`          | The backups                                  | You make it, once                  |
| `TOTP_ENCRYPTION_KEY` | The 2FA secrets of the staff in the database | It already exists. It is in `.env` |

**A lost `BACKUP_KEY` means lost backups.** Nobody can open them again. Without the 2FA key a restored system works, but no staff member can sign in.

1. Make the backup key and save the printed line in the password manager:

   ```bash
   openssl rand -base64 32
   ```

2. Copy the value of `TOTP_ENCRYPTION_KEY` from `.env` into the password manager too, without any quotes around it.

3. Save the value of `TOTP_KEY_ID` from `.env` beside it (`1`, unless you changed it). It is not secret, but without `.env` the check cannot run until you set it.

Do not put `BACKUP_KEY` into `.env`: that file lies beside the data, and the commands refuse to run. Do not keep either key in the backup folder, in the repository, or in a chat or email.

Set the keys in the terminal in which you run the commands. This way asks for them and leaves nothing in the shell history (zsh and bash). Nothing is shown while you paste:

```bash
printf 'BACKUP_KEY: '; read -rs BACKUP_KEY; echo; export BACKUP_KEY
printf 'TOTP_ENCRYPTION_KEY: '; read -rs TOTP_ENCRYPTION_KEY; echo; export TOTP_ENCRYPTION_KEY
```

If `.env` is lost, also run `export TOTP_KEY_ID=1` with the value that you saved. A backup can then be checked with only its folder, Docker, this repository and what you kept.

Closing the terminal forgets them. `backup:check` never takes the 2FA key from `.env`, because the check has to prove the copy that you keep. `backup:restore` does the opposite: the restored services will use the key in `.env`, so that one must fit.

**A new backup key.** Backups made with the old key open only with the old key, so keep it until they are gone. `backup:prune` with the new key cannot read them: while they are kept, it removes no stored file and exits with 1.

## 2. Every day

Docker and the platform must be running (`pnpm infra:up`).

```bash
pnpm backup:create
pnpm backup:check
pnpm backup:prune
```

Run them in this order. **Without `backup:check` nothing old is ever removed:** an old backup goes only when a newer one has passed the check. The check needs up to 4 GB of free Docker memory, see `BACKUP_CHECK_MEMORY_MB`.

`backup:create` first prints which container, databases and storage it saves. Compare this line with what you expect.

At the end `backup:check` prints one line for each proof:

| Proof            | Passes when                                                                 |
| ---------------- | --------------------------------------------------------------------------- |
| Databases        | All seven databases restore without an error (six in an older backup)       |
| Rows, Migrations | Every table has as many rows as when it was saved, with the same migrations |
| Files, Map       | Every photo, video and map archive is there and undamaged                   |
| Evidence         | Every closed complaint has its evidence                                     |
| Append-only      | The logs, also that of published borders, are still protected               |
| 2FA key          | Every 2FA secret opens with the key that you keep                           |

The state of a map update or of a publication of borders is not in a backup: after a restore none is running, and a draft that was not published can be published again.

`NOTHING TO CHECK` means that the system has no such data yet. Such a proof has proven nothing: with no staff in the system, for example, your 2FA key is not proven.

More than 24 hours of lost data is not acceptable (NFR-07), so the check warns when the backup is older. It then still passes.

| Exit code | Meaning                                                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | Done. For the check: every proof passed                                                                                                   |
| 1         | The work or a proof failed, a backup was refused, a needed file is missing, or the run was interrupted                                    |
| 2         | Nothing was started: a missing or malformed setting or key, an unfit folder, no backup of that name, or another backup command is running |

**When `backup:create` names missing files** (exit code 1), storage has lost files that the platform still needs. The backup holds everything else, but it never passes the check. Look for the files in an older backup: do not remove it.

## 3. Where backups are kept

The default folder is `msrp-backups` in your home folder. For another place, for example an external disk, make an empty folder there that only you can write to (`mkdir -m 700 <folder>`) and set `BACKUP_DIR`.

**A folder on the same disk does not protect you when this disk is lost.** Use another disk, or copy the whole folder to another place after `backup:prune`. Everything in it is encrypted.

Files are stored once and shared by all backups, so never delete or move single files in the folder. **Do not rename or move a single backup either:** outside its place under its own name it cannot be opened, and its photos and videos may be removed. To keep a backup apart, copy the whole folder. `backup:prune` removes no stored file while `sets/` holds a folder or link that it does not know, names it and exits with 1.

| Setting                     | Default           | Meaning                                                                                   |
| --------------------------- | ----------------- | ----------------------------------------------------------------------------------------- |
| `BACKUP_DIR`                | `~/msrp-backups`  | Backup folder, an absolute path outside the repository                                    |
| `BACKUP_RETENTION_DAYS`     | 30                | Days that a backup is kept, from 1 to 3650                                                |
| `BACKUP_CHECK_MEMORY_MB`    | 4096              | Memory of the temporary database of the check, at least 512. The restored data has to fit |
| `BACKUP_POSTGRES_CONTAINER` | `msrp-postgres-1` | Container of the database server                                                          |

These can be in `.env` or in the environment. The environment wins. The addresses of the databases and of storage come from `.env`, as for the services.

## 4. What a backup does not hold

- **Photos and videos that were still being processed**, and unfinished sign-ins and message queues.
- **`.env` and the two keys.** After the loss of the computer, put the kept 2FA key into the new `.env` **before** the first `pnpm infra:up` (section 9). Otherwise that command makes a new 2FA key under the same ID, and no staff member can sign in.
- **Rows of the last map import** (`osm_import`). A new import makes them again. The published map is saved. Map updates started in the admin panel are not saved either, nor their reports: start the update again after a restore. Drafts of district boundaries are saved.
- **Saved map downloads** (`.cache/osm`). The published map is saved. After a restore or a move to another computer, a new version that needs newer map data can renew a city only after its map has been published again.

The statistics (database of `analytics-service`) are in the backup. A restore empties the facts, and the service builds them again from the restored complaints when it starts. It keeps the state of the overdue alerts as saved. Backups made before 30 December 2026 have no statistics. They can be checked and restored in the same way. A backup without the state of the overdue alerts, such a one included, makes every unit above its threshold be reported once more.

A deleted account stays in older backups until they are removed: for the retention period and until the next `backup:prune`, **and longer while no newer backup has passed the check.** The command warns then. A restore deletes these accounts again, from the lists in all backups that it can read. **Deletions made after the last backup are lost** with everything else of that time, so a person who deleted an account then would have to be deleted again.

## 5. Restoring

**Is the data right, and only the new version is faulty?** Then do not restore: go back one version, which loses nothing ([ROLLBACK.md](ROLLBACK.md)).

**A restore replaces the whole platform with the state of one backup. Everything after it is lost** (section 7). It works only into an empty system, and only from a backup that has passed `backup:check`.

1. Have ready: the backup folder on a local disk, this repository, Docker, and the two keys.
2. **Does the old system still answer?** Then run `pnpm backup:create` first, whatever is wrong with it. It holds the latest deletions of accounts, and a restore of an older backup uses them. The restore takes the deleted accounts from **all** backups in the folder that it can read, so leave the other backups there too. When it says that the analytics database is missing or damaged, run the three commands that it prints and start it again (section 11).
3. Is old data still there? Keep it aside (section 6).
4. Run `pnpm install`. Put the kept `TOTP_ENCRYPTION_KEY` and `TOTP_KEY_ID` into `.env` **before** the next step, and fill in the rest (section 9). On a new computer there is no `.env`: make a new text file with this name in the repository, with these two lines and those of section 9 that you need, each as `NAME=value`. The next step adds everything else.
5. Run `pnpm infra:up`. **Not `pnpm env:start`:** it adds a test city and imports a map, and the system is then not empty.
6. Set `BACKUP_KEY` in the terminal as in section 1. The 2FA key comes from `.env` this time. If the terminal still holds another one, the command says so. Then run:

   ```bash
   pnpm backup:restore --set <name>
   ```

   It prints the container, databases and storage that it will fill, the time of the data and what will be lost. **Compare this with what you expect**, then type the name of the backup. Until then nothing is changed.

7. Start the platform with `pnpm dev`. In another terminal with `BACKUP_KEY` set, repeat this until it says `Verified`, usually within five minutes. It also compares the statistics with the restored complaints:

   ```bash
   pnpm backup:verify --set <name>
   ```

8. Set the kept 2FA key in the terminal too, as in section 1: the check does not take it from `.env`. Then run `pnpm backup:create` and `pnpm backup:check` **at once**. Only then are the new complaint numbers and the full list of deleted accounts saved.
9. Let the admins check the system (section 8). Only after that give others the address.

What the restore changes in the saved data:

- Accounts that were deleted after the backup are erased again, from the lists in all backups that can be read. The command names the newest one, says how many older ones it uses, and warns about each backup that it cannot read.
- Everybody is signed out, and old links in emails do not work. Passwords stay.
- Emails that were waiting for more than 24 hours are not sent. Newer ones are, and a few people may get one twice.
- Events about units above their threshold that are at most 24 hours old are sent again, with the same ID; older waiting ones are not sent. A unit that went above after the backup can be reported a second time. A controller can then get a second email about the unit.
- The next complaints get numbers at least 10,000 higher than the highest number in any backup that can be read, so no number is given twice.

**After an interruption or a failure, run the same command again**, with the same version of the code that began the restore. Until a restore is complete, nobody can connect to the databases, so a half-restored system cannot be used by accident. If `backup:verify` still says `Not finished` after ten minutes, look at the log of `pnpm dev`: a service does not run or cannot do its work. For the statistics see section 11.

| Refusal                                             | What to do                                                                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `this backup never passed the check`                | Run the `backup:check` that the message names. When it fails, take another backup                                   |
| `this backup was made by newer code`                | Check out the commit that the message names, run `pnpm install` and start again. Go to newer code after the restore |
| `the 2FA key in .env is not the one of this backup` | Put the kept key and its ID into `.env`. Is the key lost for good? See section 10                                   |
| `TOTP_… in this terminal differs from .env`         | Run the `unset` that the message names                                                                              |
| `the platform is running`                           | Stop `pnpm dev`. Look whether the printed target is the system that you mean                                        |
| `the message broker does not answer`                | Run `pnpm infra:up`                                                                                                 |
| `the queue … holds … messages`                      | They belong to the old data. Do section 6, which also removes the messages                                          |
| `the target is not empty`                           | There is data. Look what it is. Do section 6 if you want to replace it                                              |
| `Nothing was changed: the name does not match`      | Start again and type the printed name                                                                               |

No option skips these.

## 6. Keeping the old data aside

For a damaged system whose data is still on this computer. **These commands name the real system. Read each name before you press Enter.** They need as much free space as the data takes.

1. Stop `pnpm dev`, then stop the infrastructure. **Never add `-v`:** that deletes the data.

   ```bash
   pnpm infra:down
   ```

2. Copy the databases and the files to other volumes, and compare. Both lines at the end must say `SAME`:

   ```bash
   IMAGE=imresamu/postgis@sha256:b5766ee720aca09c61b9a868abefbf273348a4b90ad4cf146b4f8c9ac85d48e4
   DAY=$(date +%Y%m%d-%H%M)
   for NAME in postgres minio; do
     docker volume create "msrp_${NAME}_old_$DAY"
     docker run --rm --network none -v "msrp_$NAME:/from:ro" -v "msrp_${NAME}_old_$DAY:/to" \
       "$IMAGE" cp -a /from/. /to/
     docker run --rm --network none -v "msrp_$NAME:/from:ro" -v "msrp_${NAME}_old_$DAY:/to:ro" \
       "$IMAGE" sh -c 'du -sh /from /to; [ -n "$(ls -A /to)" ] && diff -r --no-dereference /from /to && echo SAME'
   done
   ```

3. **Only after two `SAME`:** remove the old data and the old messages. Then go on with step 4 of section 5.

   ```bash
   docker volume rm msrp_postgres msrp_minio msrp_rabbitmq
   ```

### Going back to the old data

1. Do steps 1 to 3 above with the present data, but do not go on to section 5. Now there are two pairs of copies.
2. Find the name of the **older** pair, the one that you want back:

   ```bash
   docker volume ls -q | grep _old_
   ```

3. Copy it back in the same terminal. Set `OLD` to the day and time at the end of its name. The copy itself is only read. Both lines must say `SAME`:

   ```bash
   OLD=20261227-1830
   for NAME in postgres minio; do
     docker volume create "msrp_$NAME"
     docker run --rm --network none -v "msrp_${NAME}_old_$OLD:/from:ro" -v "msrp_$NAME:/to" \
       "$IMAGE" sh -c '[ -z "$(ls -A /to)" ] && [ -n "$(ls -A /from)" ] && cp -a /from/. /to/ && diff -r --no-dereference /from /to && echo SAME'
   done
   ```

4. Put the old `.env` back: the old databases open only with their old passwords, so keep that file beside the copies.
5. Run `pnpm infra:up`, then `pnpm dev`. Docker may warn that the volumes were not made by Compose; it still uses them. Messages that were waiting in the message broker do not come back.

### Removing the copies

The copies hold personal data **unencrypted**. Their names end with the day and time (`docker volume ls` shows them). Remove them (`docker volume rm msrp_postgres_old_<day>-<time> msrp_minio_old_<day>-<time>`) when nobody needs them any more, at the latest after the retention period.

## 7. What is lost, and who is told

The operator tells a platform admin the lost period, from the data time of the backup until the loss. The platform admin tells the others.

| Who             | Lost since the backup                                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Residents       | New complaints (links to them in emails lead to nothing), new accounts, subscriptions, password changes, reopenings, **account deletions**, files that were being processed |
| Executors       | Taking, closing, rejecting and transferring complaints. Evidence has to be uploaded again                                                                                   |
| Portal admins   | Moderation, hiding of files, decisions about access                                                                                                                         |
| Platform admins | Blocks, roles and 2FA resets. Changes of categories, departments, routes, settings and reasons                                                                              |

Old passwords and used recovery codes work again. **Statistics for the lost period are lower than people saw them before,** because they count only the restored complaints.

## 8. What the admins check before others get the address

- **Platform admin:** the list of staff. Block people again who were blocked, restore roles, reset 2FA where it is needed. Then open access requests, and settings and routes that were changed lately.
- **Portal admins:** texts, files and evidence that were hidden after the data time are visible again. Hide them again, and repeat the moderation decisions since then.

## 9. What to fill in again in `.env`

A backup holds no `.env`.

| Value                                                                                                                | Where it comes from                     |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `TOTP_ENCRYPTION_KEY`, `TOTP_KEY_ID`                                                                                 | A person has kept them (section 1)      |
| `GOOGLE_*`                                                                                                           | The account of the platform at Google   |
| `SMTP_URL`, `MAIL_FROM`                                                                                              | The mail provider                       |
| `CITIZEN_WEB_URL`, `SERVICE_PORTAL_URL`, `ADMIN_PANEL_URL`, `ALLOWED_ORIGINS`, `*_PUBLIC*_URL`, `S3_PUBLIC_ENDPOINT` | The public addresses of the platform    |
| Every other value that you have changed                                                                              | Your notes. Compare with `.env.example` |

Passwords, tokens and all other keys may be new. `pnpm infra:up` makes those that are missing.

## 10. The 2FA key is lost for good

Look for it everywhere first: with the key everything below is unnecessary.

1. Keep the new key that `pnpm infra:up` has put into `.env`, and save a copy of it as in section 1.
2. Restore with one more option: `pnpm backup:restore --set <name> --lost-2fa-key`.
3. After the start no staff member can sign in with a code. A recovery code still works. Without one, reset the first platform admin:

   ```bash
   pnpm staff:reset-admin-2fa -- --email <address>
   ```

4. This admin signs in, sets 2FA up again and resets the other staff in the admin panel.

This works only for a backup that has passed the check, and the check needs the 2FA key. A backup that nobody could check because the key was already lost cannot be restored.

## 11. When something goes wrong

| Message                                                                                                        | What to do                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Refused: this backup was made with another key`                                                               | Set the key that was in use when the backup was made. The message shows the IDs of both keys, not the keys                                                                                                                                                                                                 |
| `Refused: … is damaged or was altered`, `the backup is incomplete`                                             | Do not trust this backup. Check an older one with `--set`, and make a new one                                                                                                                                                                                                                              |
| `Another backup command is running`                                                                            | Wait for it. After a crash the next command removes the old lock itself. When it cannot tell, the message names the lock file: remove that file only if no backup command runs                                                                                                                             |
| `there is no space left. For a check, raise BACKUP_CHECK_MEMORY_MB`                                            | The restored data does not fit into the given memory                                                                                                                                                                                                                                                       |
| `identity does not restore: …. Backup <name>`                                                                  | The list of deleted accounts in this backup cannot be loaded, and nothing was changed. Try once more. If it stays, copy the whole backup folder, remove the folder of the named backup from `sets/` **in the copy**, and set `BACKUP_DIR` to the copy. Deletions that only this backup knows are then lost |
| `the analytics database is missing or damaged`                                                                 | See "Repairing the statistics" below                                                                                                                                                                                                                                                                       |
| `the analytics database is not migrated. Do not remove it` | The database is healthy and only waits for its newest tables. Run the command that the message names, then the backup command again |
| `ANALYTICS_DATABASE_URL is not a migrated analytics database`, `Two of the seven databases have the same name` | An address in `.env` names a wrong database. Correct it. Remove nothing                                                                                                                                                                                                                                    |
| `Not finished: …` with `statistics` after ten minutes                                                          | See "Statistics that stay unfinished" below                                                                                                                                                                                                                                                                |
| `WARNING: the statistics are incomplete`                                                                       | An event of the history holds a wrong value, so some complaints are missing in the statistics. The platform can be opened. The log of `analytics-service` names the event IDs: give them to a developer                                                                                                    |
| `Interrupted`                                                                                                  | Nothing was finished. Start the command again, also a restore                                                                                                                                                                                                                                              |

### Repairing the statistics

`backup:create` saves nothing while the statistics database is missing or damaged, not even the newest list of deleted accounts, so repair it at once. Its facts can be built again from the complaints. The state of the overdue alerts cannot: after this repair every unit above its threshold is reported once more. If the command says that the database is not migrated, do not remove it: run `pnpm --filter analytics-service db:migrate`. The first command removes the database that it names: **check that this is the one of the statistics**, usually `analytics`. Then run the three commands exactly as `backup:create` prints them. With the usual names they are:

```bash
docker exec msrp-postgres-1 sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force analytics'
pnpm infra:up
pnpm --filter analytics-service db:migrate
```

Then run `pnpm backup:create` again. Does the platform run? Restart it afterwards: `analytics-service` reads the earlier complaints only when it starts.

### Statistics that stay unfinished

1. Look at the log of `pnpm dev` for `analytics-service` and `complaint-service`. The statistics need both. Restart the platform if one of them does not run.
2. Run `pnpm backup:verify` once more: a complaint that changes at that moment is counted too.
3. Does it still name complaints? Build the statistics again while the platform runs, and no backup does (the rebuild fails then):

   ```bash
   pnpm --filter analytics-service facts:rebuild
   ```

   The rebuild keeps the state of the overdue alerts.

4. Does it name the same complaints again? Then their events are missing. Give the printed IDs to a developer.

### Backups and older code

Use the present code for all backups, old and new. Code from before 30 December 2026 calls a newer backup damaged, and its `backup:check` then marks it as not checked. Nothing is lost: run `backup:check` with the present code.

## 12. Recovery tests

A backup that was never restored is a hope, not a backup. Record each recovery test here.

| Date       | Backup             | Data                                                                                                                                                                                                                       | Age of the data | Duration                                                   | Result                                                                     |
| ---------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------- |
| 2026-12-27 | `20261227T132404Z` | A disposable copy with invented data: the Kyiv map (132,602 objects), 5,002 complaints, 1,001 of them closed with evidence, 3,013 photos and videos, 21 staff with 2FA. 1.7 GB                                             | 58 s            | Create 45 s, check 12 s with `BACKUP_CHECK_MEMORY_MB=2048` | Passed, all eight proofs                                                   |
| 2026-12-27 | `20261227T161031Z` | A disposable copy of the whole platform with invented people: 7 complaints, 3 of them closed with evidence, 25 files, a small map, one deleted account                                                                     | 46 s            | Restore 4 s, `Verified` 2 s after the start                | Passed. `verify` ended with 0                                              |
| 2026-12-27 | `20261227T162648Z` | A disposable copy with invented data: the Kyiv map (132,602 objects), 5,002 complaints, 3,013 photos and videos, 21 staff with 2FA. 1.7 GB, no events to send again                                                        | 4 min           | Restore 48 s, `Verified` 9 s after the start               | Passed. `verify` ended with 0                                              |
| 2026-12-30 | `20261230T203249Z` | A disposable copy of the whole platform with invented people and the statistics: the Kyiv map (132,586 objects), 12 complaints, 5 closings, 17 photos, two deleted accounts. A newer backup was in the folder too. 73.6 MB | 99 s            | Restore 7 s, `Verified` 5 s after the start                | Passed. `verify` ended with 0. The statistics agreed with no step for them |
| 2026-12-31 | `20261231T193027Z` | A disposable copy of the whole platform of stage 2 (`75aaf43`, for the backup and the restore) with invented people: 10 complaints, 3 closings, 28 stored files and 3 of a small map, one changed threshold, one unit above it and already reported. After the backup a complaint was sent, one closed and the threshold changed. 3 older backups in the folder | under 1 min | Restore 4 s, `Verified` 3 s after the start | Passed. `verify` ended with 0. Complaints, files, thresholds, statistics and the state of the alerts were those of the backup, the later changes were gone. Every closed complaint had its evidence. Everybody was signed out; a resident signed in with the old password and the controller with password and 2FA; the other accounts were not compared one by one. The controller got no second email |

Not run as written in the two restores of 2026-12-27: the services were started without the web applications, and section 6 was tried with the volumes of the copy instead of `msrp_postgres` and `msrp_minio`. The databases started from the copied volume. `pnpm infra:down`, `pnpm infra:up` and `docker volume rm` on the real names were not run. On 2026-12-30 `pnpm dev`, `pnpm infra:down`, `pnpm infra:up` and section 6 were run as written, but with the project name `msrp-recovery`, so with its volumes. The three repair commands of section 11 were run as printed. On 2026-12-31 a test command started the services without the web applications, and the settings, containers and backup folder were those of the copy, not the real ones: `pnpm infra:up` (section 5, step 5), section 6, the backup after the restore (step 8) and the checks of the admins (section 8) were not tried.

## 13. Before launch

Not part of the platform yet: running the commands every day by themselves, a recovery test every quarter, a second place for the backups, a key store, an alert when a backup fails, a limit on the time of a recovery, how residents are told about a loss, and a lawyer's word on the 30 days and on whether such a loss must be reported.
