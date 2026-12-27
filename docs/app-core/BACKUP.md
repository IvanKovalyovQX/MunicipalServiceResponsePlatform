# Backups

For the operator of the platform: the person with access to the computer, Docker, `.env` and the keys. Requirement: NFR-07.

Three commands save the data and files of the platform, prove that they can be restored, and remove old copies. They only read the running system.

| Command              | Does                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm backup:create` | Writes one new encrypted backup                                                                                |
| `pnpm backup:check`  | Restores the newest backup into a separate, temporary database and checks it. `--set <name>` takes another one |
| `pnpm backup:prune`  | Removes backups past the retention period                                                                      |

A restore into a working system is not possible yet. It comes with the next step (slice 9b).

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

Closing the terminal forgets them. The 2FA key is needed only by `backup:check`. It never takes it from `.env`, because the check has to prove the copy that you keep.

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
| Databases        | All six databases restore without an error                                  |
| Rows, Migrations | Every table has as many rows as when it was saved, with the same migrations |
| Files, Map       | Every photo, video and map archive is there and undamaged                   |
| Evidence         | Every closed complaint has its evidence                                     |
| Append-only      | The logs are still protected against changes                                |
| 2FA key          | Every 2FA secret opens with the key that you keep                           |

`NOTHING TO CHECK` means that the system has no such data yet. Such a proof has proven nothing: with no staff in the system, for example, your 2FA key is not proven.

More than 24 hours of lost data is not acceptable (NFR-07), so the check warns when the backup is older. It then still passes.

| Exit code | Meaning                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| 0         | Done. For the check: every proof passed                                                                           |
| 1         | The work or a proof failed, a backup was refused, a needed file is missing, or the run was interrupted            |
| 2         | Nothing was started: a missing or malformed setting or key, an unfit folder, or another backup command is running |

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
- **`.env` and the two keys.** After the loss of the computer, put the kept 2FA key into the new `.env` **before** the first `pnpm infra:up`. Otherwise that command makes a new 2FA key under the same ID, and no staff member can sign in.
- **Rows of the last map import** (`osm_import`). A new import makes them again. The published map is saved.

A deleted account stays in older backups until they are removed: for the retention period and until the next `backup:prune`, **and longer while no newer backup has passed the check.** The command warns then. When restoring exists (slice 9b), these accounts have to be deleted again, from the list in the newest backup. **Deletions made after the last backup are lost** with everything else of that time, so a person who deleted an account then would have to be deleted again.

## 5. When something goes wrong

| Message                                                             | What to do                                                                                                 |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `Refused: this backup was made with another key`                    | Set the key that was in use when the backup was made. The message shows the IDs of both keys, not the keys |
| `Refused: … is damaged or was altered`, `the backup is incomplete`  | Do not trust this backup. Check an older one with `--set`, and make a new one                              |
| `Another backup command is running`                                 | Wait for it. After a crash the next command removes the old lock itself                                    |
| `there is no space left. For a check, raise BACKUP_CHECK_MEMORY_MB` | The restored data does not fit into the given memory                                                       |
| `Interrupted`                                                       | Nothing was finished. Start the command again                                                              |

## 6. Recovery tests

A backup that was never restored is a hope, not a backup. Record each recovery test here.

| Date       | Backup             | Data                                                                                                                                                                           | Age of the data | Duration                                                   | Result                   |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ---------------------------------------------------------- | ------------------------ |
| 2026-12-27 | `20261227T132404Z` | A disposable copy with invented data: the Kyiv map (132,602 objects), 5,002 complaints, 1,001 of them closed with evidence, 3,013 photos and videos, 21 staff with 2FA. 1.7 GB | 58 s            | Create 45 s, check 12 s with `BACKUP_CHECK_MEMORY_MB=2048` | Passed, all eight proofs |

## 7. Before launch

Not part of the platform yet: running the commands every day by themselves, a recovery test every quarter, a second place for the backups, a key store, an alert when a backup fails, a limit on the time of a recovery, and a lawyer's word on the 30 days.
