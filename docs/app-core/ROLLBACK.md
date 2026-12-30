# Going back one version

For the operator of the platform: the person with access to the computer, Docker, `.env` and the keys. Release rule: [TESTING.md](TESTING.md), section 9.

A new version can turn out to be faulty. These steps put the version before it back to work **on the same data**. Nothing is restored and nothing is lost.

## 1. Go back or restore?

If the system still answers, first run `pnpm backup:create` and `pnpm backup:check`, whatever you decide. Set the keys before as in [BACKUP.md](BACKUP.md), section 1.

| Situation                                     | Do                                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The new version misbehaves, the data is right | Go back one version. Nothing is lost                                                                                   |
| Data is lost or damaged                       | Restore a backup **with the current version** ([BACKUP.md](BACKUP.md), section 5). Everything since the backup is lost |
| The new version wrote wrong data              | Going back only stops more of it. Correct the data with a fix                                                          |
| The fault was already there before            | Going back does not help. Fix it                                                                                       |
| Unsure                                        | Go back first: it keeps the data, and a restore stays possible                                                         |

## 2. When these steps apply

The older version is `176750b`. The only database change after it is `0004` of `catalog-service` (rejection reasons). This command lists every database change since then:

```bash
git diff --name-only 176750b HEAD -- 'services/*/drizzle/**'
```

It has to print exactly these two lines:

```text
services/catalog-service/drizzle/0004_rejection_reason_admin.sql
services/catalog-service/drizzle/meta/_journal.json
```

**If it prints anything else, or nothing, do not follow this page:** going back was not tried then. Since stage 2 it prints the files of `analytics-service` too, so this page does not apply now. The way back with that service is tried at the end of stage 2.

## 3. Going back

**Never run `infra:up`, `infra:down` or `env:start` until you are on the current version again, in neither folder.** The containers keep running all the time. The database is never changed back.

1. Look that nothing is changed in the folder of the platform. This prints nothing:

   ```bash
   git status --short
   ```

   If it prints files, save or commit them first. Do not force the next steps.

2. Write down the branch and the version. You need them for the way forward. The first line is empty when you are on no branch:

   ```bash
   git branch --show-current
   git rev-parse HEAD
   ```

3. Put the current version into a second folder beside this one. It makes the backups while the older version runs, and **you read this page there**: the older version does not have it.

   ```bash
   git worktree add --detach ../msrp-current HEAD
   (umask 077; cp .env ../msrp-current/.env)
   (cd ../msrp-current && pnpm install --frozen-lockfile)
   ```

   If `../msrp-current` is already there from an earlier attempt, remove it first with `git worktree remove ../msrp-current`.

   This `.env` holds the same secrets as the first one. If you change one of them, change the other too.

4. Stop the platform: Ctrl+C in the terminal of `pnpm dev`. Wait until it has ended.

5. Take the older version and start it:

   ```bash
   git checkout --detach 176750b
   pnpm install --frozen-lockfile
   pnpm db:migrate
   pnpm dev
   ```

   `pnpm db:migrate` changes nothing. It says that each database is up to date, although this one is newer than the code.

**It worked when** all services are ready, a staff member and a resident can sign in, and an executor can take a complaint.

If the containers were stopped, for example by a restart of the computer: starting them while the older version is in use was not tried. Go forward first: section 5 says when to start them.

## 4. While the older version runs

Every day, in the second folder, with the keys set as in [BACKUP.md](BACKUP.md), section 1:

```bash
cd ../msrp-current
pnpm backup:create
pnpm backup:check
pnpm backup:prune
```

Then go back to the folder of the platform. Run nothing else in the second one: `pnpm dev` there would mix two versions.

What is missing, and who is told:

| Missing                          | What it means                                                              | Tell            |
| -------------------------------- | -------------------------------------------------------------------------- | --------------- |
| The page of rejection reasons    | Added, renamed and disabled reasons stay in effect. Nobody can change them | Platform admins |
| Help in the portal and the panel | There is no Help section                                                   | All staff       |
| The backup commands              | They work only in the second folder                                        | Nobody: you     |

A page that was open during the change can fail. Reloading it helps. Everybody stays signed in; a staff session still ends after 30 minutes without use. Residents are not told and get no email about it; they only notice that the platform is away for the time of the change. An email that was waiting is sent once the services run.

All of this comes back with the way forward.

## 5. Going forward again

1. Stop the platform: Ctrl+C in the terminal of `pnpm dev`. Wait until it has ended.
2. In the folder of the platform, not in the second one, with the branch that you wrote down:

   ```bash
   git switch <branch>
   pnpm install --frozen-lockfile
   ```

   Without a branch, use `git switch --detach <version>` as the first line. To go to a corrected version, take that one instead.

3. **Only if the containers were stopped**, start them now. The folder has the current version again, so this is allowed:

   ```bash
   pnpm infra:up
   ```

4. Start the platform:

   ```bash
   pnpm db:migrate
   pnpm dev
   ```

5. Look at the page of rejection reasons in the admin panel: every reason is there as before.
6. Remove the second folder with its copy of `.env`:

   ```bash
   git worktree remove ../msrp-current
   ```

## 6. Limits

- Going back repairs no data.
- After a restore with `--lost-2fa-key`, do not go back until the staff have set up 2FA again. The older version may answer a code from the app with a server error. This was found by reading the code, not by trying.
- Only the way back to `176750b` was tried with the whole platform. Not tried: going back over the earlier changes of the admin panel, slices 8a-1, 8a-2 and 8b-1 (`catalog-service` `0001` to `0003`, `complaint-service` `0004`). Slices 7a (only the notification service) and 7b were tried when they were built.
- **Every release that changes a database repeats this trial** and adds a row below. Then section 2 and the names of the versions change too.

## 7. Record

A disposable copy of the whole platform with invented people. Every step ran against its own containers, not the real ones.

| Date       | From, back to        | Newest database change   | Data                                                                                                                                                      | Result                                                       | Defects |
| ---------- | -------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------- |
| 2026-12-27 | `0a346df`, `176750b` | `catalog-service` `0004` | A restored system with 7 complaints, 20 files and a small map; one rejection reason added, one renamed, one disabled; one email waiting during the change | **Passed**, back and forward; each task is in the next table | None    |

| Part                                                | Way back, on `176750b`                                                                                 | Way forward, on `0a346df`                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `pnpm db:migrate`                                   | Changed nothing: all 879 rows and 23 files the same                                                    | Changed nothing: all 1,001 rows and 37 files the same                   |
| From the last service stopped to all services ready | 9 s, about 2 s of it for the comparison. The packages of this version had been downloaded before       | 9 s, about 2 s of it for the comparison                                 |
| Signed-in people                                    | A resident and a staff member stayed signed in, also in the browser                                    | The resident stayed signed in                                           |
| The email that waited                               | Arrived once, with the name of the added reason                                                        | Did not come again                                                      |
| Rejection reasons                                   | The added and the renamed one work, the disabled one is refused                                        | All have the same ID, version, name and state, and can be changed again |
| Resident                                            | Registers, sends a complaint with a photo, gets the email, follows a complaint, deletes the account    | Earlier complaints are the same                                         |
| Portal admin                                        | Approves a complaint, decides an access request                                                        | Not tried again                                                         |
| Executor                                            | Takes, closes with evidence, rejects; the emails arrive                                                | The closed complaint has its evidence, the rejected ones their reasons  |
| Platform admin                                      | Renames a category, changes a setting, also in the panel                                               | Both are in effect                                                      |
| Guest                                               | Map file, search, public complaint                                                                     | Not tried again                                                         |
| Portal and panel in a browser                       | Work with the newer data, without Help and without the page of reasons (seen by an independent tester) | Not tried again                                                         |
| Backup from the second folder                       | `backup:create` 1 s, `backup:check` 7 s, all eight proofs passed                                       | Not needed                                                              |

Nothing was lost: every row and file from before was still there after each step. Rows that differ: the renamed category (`name`, `version`), the setting (`updated_at`, `updated_by`; its value was set back), sign-ins (`staff.totp_last_step`, `recovery_code.used_at`, `session.last_seen_at`), the time at which a service last read the city (`city.synced_at`), and after the way forward the reason that was renamed on purpose (`name`, `version`).

Not run as written:

- `pnpm dev` and Ctrl+C. The services were started and stopped by a test command, one after another. The portal and the panel were started on their own, and the site for residents was not started.
- The real containers, the real `.env` and the real backup folder were not used.
- The folders and the branch had other names than here. The second folder was made before the older version was needed, not in the middle of the steps.
- The backup before going back (section 1), and `pnpm infra:up` after stopped containers (section 5).
- The command of section 2 was corrected after the trial and then run on its own.
- `backup:prune` from the second folder, `git switch --detach`, and a return to a corrected version.

The actions on the older version were tried twice: the first run stopped because the test script followed a closed complaint, which no version allows. The preparation on the current version was started four times for similar mistakes in the script.
