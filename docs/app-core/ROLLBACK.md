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

**From slice 12a-1 of stage 3 on, this page does not apply**, until going back from stage 3 has been tried (slice 12j-1). `geo-service` has a new database change, so the command below prints other lines. The older version also has no screen for cities: a city that was disabled in the panel could then be enabled only with SQL, without a log entry.

The older version is `e28fb1a`, the release of stage 1. Stage 2 came after it: the service of the statistics, the overdue thresholds and the emails about them. This command lists every database change since then:

```bash
git diff --name-only e28fb1a HEAD -- 'services/*/drizzle/**'
```

It has to print exactly these seven lines:

```text
services/analytics-service/drizzle/0000_analytics.sql
services/analytics-service/drizzle/0001_thresholds.sql
services/analytics-service/drizzle/meta/_journal.json
services/catalog-service/drizzle/0005_overdue_threshold.sql
services/catalog-service/drizzle/meta/_journal.json
services/notification-service/drizzle/0002_threshold_emails.sql
services/notification-service/drizzle/meta/_journal.json
```

**If it prints anything else, or nothing, do not follow this page:** going back was not tried then.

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
   git checkout --detach e28fb1a
   pnpm install --frozen-lockfile
   pnpm db:migrate
   pnpm dev
   ```

   `pnpm db:migrate` changes nothing. It says that each of its six databases is up to date, although this one is newer than the code. The folder `services/analytics-service` stays with its installed packages only. That is right: leave it.

**It worked when** the seven services are ready (this version has no `analytics-service`), a staff member and a resident can sign in, and an executor can take a complaint.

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
| The statistics page with the list of units above their threshold, and its downloads (CSV, XLSX, PDF) | The figures are not lost. After the way forward they also hold what happened meanwhile | Controllers, portal admins, platform admins |
| Emails about a unit above its overdue threshold | Nobody is told while the older version runs, and not afterwards about a unit that went above and came back meanwhile | Controllers |
| The page of overdue thresholds | The set thresholds are kept. Nobody can change them | Platform admins |
| The help articles about both | They are not in Help | The same people |
| Backups with the older version | Its commands do not know the statistics. Use only the second folder | Nobody: you |

A page that was open during the change can fail. Reloading it helps. Everybody stays signed in; a staff session still ends after 30 minutes without use. Residents are not told and get no email about it; they only notice that the platform is away for the time of the change. An email to a resident that was waiting is sent once the services run. An email about a unit above its threshold is not sent by the older version: it waits for the way forward, and one that had already failed is given up when it is over 24 hours old.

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

5. Open the statistics in the staff portal. The complaints that were sent, resolved and rejected on the older version are counted, usually within a minute. Look at the page of overdue thresholds in the admin panel: each one is as it was set.
6. Remove the second folder with its copy of `.env`:

   ```bash
   git worktree remove ../msrp-current
   ```

## 6. Limits

- Going back repairs no data.
- A map that was published stays published, from the admin panel as well. There is no earlier map to switch to, and a restore loses the complaints that came after the backup. A mistake in the data is corrected in OpenStreetMap and published again.
- A city that was added in the panel stays. Before going back, cancel waiting map reports of cities that are not open. The older version cannot open such a city.
- The catalog of a city that has a map and is not open stays, and so does the column `city.awaits_opening` of `catalog-service`. Go back with the admin panel first, then `catalog-service`, then `geo-service`. The older version closes the pages of such a city and keeps its catalog when it is opened. While the older `catalog-service` runs, `GET /api/v1/cities/{id}/rejection-reasons` answers for such a city, and a complaint sent in the first minute after its opening can arrive in "Unrouted".
- Roles given in a city that is not open stay. Go back with the admin panel and staff portal first, then `identity-service`, then `catalog-service`, then `geo-service`. The older version lets these people sign in, refuses changes of their roles until the city is opened, marks the city "(disabled)" and shows their units as inactive without names.
- The saved data of cities added in the panel (`.cache/osm/city-<cityId>`) stays. The older version neither reads nor removes it. If it publishes such a city again, the data no longer matches the map and is not used.
- Only the way back to `e28fb1a` applies now. The way back to `176750b` was tried in December 2026, before stage 2. Not tried: going back over the earlier changes of the admin panel, slices 8a-1, 8a-2 and 8b-1 (`catalog-service` `0001` to `0003`, `complaint-service` `0004`). Slices 7a (only the notification service) and 7b were tried when they were built.
- **Every release that changes a database repeats this trial** and adds a row below. Then section 2 and the names of the versions change too.
- Drafts of boundaries stay in the database (`boundary_draft`, `boundary_draft_district`). The older version neither reads nor changes them. After going forward a draft can be out of date, if the older version published other districts.
- Before going back, no publication of borders may run: wait until the page says how it ended. Borders that were published stay, and so do `osm_import.boundary_publication` and `boundary_log`, which an older version neither reads nor changes.
- A district that waits to follow OpenStreetMap is an edited district for an older version: its map updates keep the border and the name, and they do not say that it waits. Its requests stay in `district.follow_requested_at`, and a new border published by either version ends them. After going forward the next map update from the panel applies those that are left, and its report names each.
- A version older than slice 12c-3a must not update the map, or make it again for a new version, of a city whose district borders were edited: it does not know `map_release.data_release_id`, and it hides the buildings of a district that OpenStreetMap no longer has.
- Going forward: the migration, both `geo-service` processes, the gateway, then the admin panel. A confirmation that an older import process does not take is ended as interrupted after 5 minutes, and nothing has changed then.

## 7. Record

A disposable copy of the whole platform with invented people. Every step ran against its own containers, not the real ones.

| Date       | From, back to        | Newest database change   | Data                                                                                                                                                      | Result                                                       | Defects |
| ---------- | -------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------- |
| 2026-12-31 | `75aaf43`, `e28fb1a` | `catalog-service` `0005`, `notification-service` `0002`, `analytics-service` `0001` | A restored system with 7 complaints, 23 files and a small map; one threshold changed, one unit above it and reported to a controller | **Passed**, back and forward; the parts are in the next table | None |
| 2026-12-27 | `0a346df`, `176750b` | `catalog-service` `0004` | A restored system with 7 complaints, 20 files and a small map; one rejection reason added, one renamed, one disabled; one email waiting during the change | **Passed**, back and forward; each task is in the next table | None    |

### 2026-12-31: stage 2 and the release of stage 1

| Part | Way back, on `e28fb1a` | Way forward, on `75aaf43` |
| --- | --- | --- |
| `pnpm db:migrate` | Changed nothing: all 413 rows and 23 files the same | Changed nothing: all 466 rows and 31 files the same |
| From the change of the version to all services ready | About 10 s, put together from two parts, see below. The packages had been downloaded before | 8 s |
| Signed-in people | A resident and an executor stayed signed in | Not tried again |
| New resident | Registers, sends three complaints with photos; six emails, each once | The complaints have their states |
| Executor | Takes one, closes one with evidence, rejects one | The same |
| Platform admin | Signs in with 2FA | The changed threshold is as set |
| Statistics | None: the address answers 404. Seven events waited in the queue | Equal to the complaints, with the three of the older version |
| Unit above its threshold | Nobody is told | Still shown, and not reported a second time |
| Backup from the second folder | `backup:create` and `backup:check` with 0, all eight proofs, seven databases | The same from the platform folder |

Nothing was lost: every row and file from before was still there after each step. Rows that differ: sign-ins (`staff.totp_last_step`, `session.last_seen_at`), the time at which a service last read the city, the next numbers, and after the way forward what was changed on purpose (one complaint closed, one threshold) and the time of the last history reading.

Not run as written:

- `pnpm dev` and Ctrl+C: a test command started and stopped the services one after another. No web application was started, so **the older portal and panel were not looked at**.
- The real containers, `.env` and backup folder were not used; folders and branch had other names; the second folder was made before the switch.
- `pnpm infra:up` after stopped containers, `backup:prune` from the second folder, `git switch --detach`, a return to a corrected version, an access request, moderation, and deleting an account on the older version.
- The deadline of one complaint was moved into the past in the database, because nobody can wait for it.

The first start of the older version failed because of the test command: it took the leftover folder of `analytics-service` for a service. It was corrected and this part done again, so the time of the way back is put together from the change of the version and the second start. The preparation was started three times for mistakes in the script of the trial, and the test of the comparison twice.

### 2026-12-27: rejection reasons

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
