# Code review: stage1-human-check-system (slice 9e-1), round 1

Date: 2026-12-28. Working tree on top of `3090a51`, uncommitted. Read-only.

**Verdict: FAIL (CHANGES REQUESTED).** Blockers 0, majors 2, minors 12.

## Scope

Reviewed: all of `tests/human`, the changes in `package.json`, `pnpm-lock.yaml`, `tools/backup/test/safety.spec.ts` and `tools/backup/test/support/*`, and what they call directly (`run.ts`, `containers.ts`, `system-env.ts`, `tests/e2e/browsers/proxy.ts`, `tests/perf/speed/checks.ts`, `tools/osm-import/src/tiles.ts`). Phone parts are out of scope.

Not opened: `.env`, `.cache/try`. No system started or removed, no Docker command, so nothing here is evidence for the `real` rows of the test plan.

## Majors

### M-1. A failed `docker run` prints passwords of the system to the terminal

- Where: `tests/human/src/lifecycle.ts:60` (`say(messageOf(error))`), fed by `tools/backup/test/support/containers.ts:16-17` and `:85`, `:122`, `:164`.
- Scenario: during `start`, `docker run` of PostgreSQL, MinIO or RabbitMQ fails (disk full, Docker restarting, port or name taken). `promisify(execFile)` rejects with `Command failed: docker run ... -e POSTGRES_PASSWORD=<value> ...`. `SystemWorld.create` rethrows it, and `start` prints it.
- Wrong result: spec 4.1 says of `start` "It prints no password, key, token or code", and spec 6 asks for 0 lines of output. The output is read by agents and kept in records.
- Confidence: high. The message form was reproduced with `execFile` on a harmless program and a planted value; the path from there to `say` was read, not run.
- Effect is limited: the system is removed straight after, so the values are dead. The rule has no such exception, and no test covers the error path (`lifecycle.spec.ts:67` uses the text "broken part").
- Smallest fix: do not print the command. For example, in `containers.ts` let `docker` reject with `docker ${args[0]} failed: ${stderr}`; or remove `-e NAME=value` in `messageOf`. Add a case where the error holds `SECRET`, and expect that it is not said.

### M-2. After an interrupted import, a map container keeps running and is neither waited for nor named

- Where: `tests/human/src/remove.ts:64` (waits only when `ended.includes('seeding')`) and `:81-90` (`leftInDocker` never looks at `TILES`).
- Scenario A: Ctrl+C, or an error, during the import of Kyiv, the long step in the middle of `start`. `Start.stop()` calls `world.close()`, which kills the import with SIGKILL. Its `docker run ... msrp-tippecanoe` goes on. When `removeSystem` runs, no `seeding` program is left (unless a build is still going), so `ended` lacks it, the wait is skipped and nothing is said.
- Scenario B: `start` was killed, its orphaned import ended by itself, then `remove` runs. It can end `TRY SYSTEM: REMOVED` while the container is still there. The same happens when the 120 s of the wait run out: the loop ends without a word.
- Wrong result: AC-05 (c) "nothing of the system is left"; spec 4.8 "Nothing that the tool made ... It checks each and lists what is left". The container also still writes into `.cache/osm/tiles-<Kyiv>`, which the next `start` empties and fills.
- Confidence: high for the missing wait and message (from the code), medium for how long the container lives. `tests/perf/speed/system.ts` waits for the same containers unconditionally.
- Smallest fix: always wait (bounded) for containers that use `TILES`, whatever `ended` holds, and after the wait add what is still there to `left`. Do not remove them: they may belong to another import. Tests: a `msrp-tippecanoe` container with a `tiles-` mount and no `seeding` program is waited for; one that never ends gives `NOT CLEAN` with its name. `ended` is then unused.

## Minors (do not affect the verdict)

| ID   | Where                                | Remark                                                                                                                                                                                                                                                                      | Proposed fix                                                                         |
| ---- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| m-1  | `front.ts:58,72`                     | A one-part address of more than 255 characters makes `statSync` throw `ENAMETOOLONG` in the handler. Reproduced: the process ends, so all five https addresses would go. Only this computer can send it, and no product address is like that                                | Catch in `isFile` and answer "not a file"                                            |
| m-2  | `start.ts:108-113, 150-156`          | When the import fails or is stopped, `Promise.all` rejects while `buildApps` goes on. If `ps` is read exactly between two builds, the next build starts during the removal and can make `.cache/try` again. The last look would normally name it. The window is short       | Check `isStopped` before each build, and wait for both with `allSettled`             |
| m-3  | `cli.ts:28`                          | Signals are handled only from `make` on. Ctrl+C during the checks ends without a reason and without `TRY SYSTEM: NOT STARTED` (spec 4.3). Nothing has been made by then                                                                                                     | Register the handlers before `check` and race it too                                 |
| m-4  | `cli.ts:81-86`                       | An unexpected error in `state` or `remove` (for example `ps` fails) ends without the last line of spec 4.1. The code is not 0                                                                                                                                               | Print the verdict of the command in the catch                                        |
| m-5  | `remove.ts:37`                       | `it.includes(own)` also matches a neighbour folder such as `.cache/try-old`; a media container that uses it would be removed                                                                                                                                                | Compare with `own` followed by `/` or the end. `TILES` stays a prefix                |
| m-6  | `system.ts:12-14`                    | Program titles hold the folder, container names do not. `remove` in a second worktree removes the containers and data of the system of the first one. Spec 4.1 allows one system at a time, so this is as specified, but the comment at `system.ts:18` suggests more safety | Say so in the output or the checklist, or label the containers with the folder       |
| m-7  | `remove.ts:36`                       | An `inspect` that fails for another reason than "gone" counts as "not ours", so a tool container can be missed                                                                                                                                                              | Ignore only "No such object", pass on the rest                                       |
| m-8  | `certificate.ts:66`, `machine.ts:65` | All keychains are searched, but the printed command removes only from the login keychain. A person who chose "System" in Keychain Access (allowed by spec 4.5) stays at `NOT CLEAN`                                                                                         | Name the keychain found, or add one sentence                                         |
| m-9  | `record.ts:12`                       | `--untracked-files=no`: a new, uncommitted source file is recorded as "no other changes"                                                                                                                                                                                    | Count untracked files except under `reviews/`                                        |
| m-10 | `turbo.json`                         | The tests of `human-tests` read `.env.example` and import `tests/e2e/browsers/proxy.ts`, which are not inputs of its task. After a change there `pnpm test:unit` can show an old green result. `perf-tests` has such an entry                                               | Add `human-tests#test:unit` with these inputs                                        |
| m-11 | `front.ts:101`, `build-app.mjs:11`   | No unit test would notice a listener without `127.0.0.1` or a build without `envDir: false` (U-ENV of the plan). The code is right; only the real run R-1 proves it                                                                                                         | A test of `startFront` that reads its addresses, or keep R-1 as the proof and say so |
| m-12 | `files.ts:25`                        | Every other `ftyp` brand, such as `avif`, is called `MP4`                                                                                                                                                                                                                   | Name the MP4 brands, else `unknown`                                                  |

## Checked, without a finding

- **`remove` and things of others.** Containers and volumes go by exact name. Programs go by a title that starts with the full folder, so a reused number, a `grep` or another copy of the repository is not hit. Other names of the same prefix are reported, not removed.
- **Guard exception.** Only the eight names of spec 5.3, only https, only a listed host, only a port of the run that is not shared. Without the list nothing is looser. `GOOGLE_ISSUER` is now checked for every caller, which is stricter; no caller of the backup or speed tests sets it.
- **Defaults of the shared support.** Password, folder, title and settings keep their old values when not given.
- **Paths in `front.ts`.** Encoded `..`, `//`, back slash, NUL, dot files, links out of the build and absolute-form addresses are refused. The storage gets the raw path only after the decoded one has passed.
- **Files.** Notes, private file and front settings are 0600 from the first byte in a 0700 folder. The key of the authority is deleted in `finally`.
- **Test integrity.** No assertion weakened, no skip, no retry added.

## AC to test

"Real" and "person" rows are not evidence of this review.

| AC             | Planned layer    | Test found                                                                   | Can it fail?                                                                   |
| -------------- | ---------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| AC-01 (P1)     | real             | `lifecycle.spec.ts:34`, `state.spec.ts:16`, `front.spec.ts:43`; real run R-1 | Yes for text, state and serving. Builds and links: real run only, as planned   |
| AC-02 (P1)     | person           | Checklist 0, A, B, C; `certificate.spec.ts:15,30`                            | Person                                                                         |
| AC-03 (P2)     | real             | None at unit level, as planned; R-2                                          | Real run                                                                       |
| AC-04 (P1)     | real, person (b) | `remove.spec.ts:12-144`                                                      | Yes. Missing: a tool of the import that is left (M-2)                          |
| AC-05 (P2)     | real             | `checks.spec.ts:46-95`, `state.spec.ts:27-67`, `lifecycle.spec.ts:50-72`     | Yes. (c) checks the order `stop`, `remove`, not `Start.stop` itself (M-2, m-2) |
| AC-06 (P2)     | real             | `files.spec.ts:5-33`, `lifecycle.spec.ts:92`                                 | Yes                                                                            |
| AC-NFR-01 (P2) | real, security   | `lifecycle.spec.ts:34,85`, `certificate.spec.ts:15`                          | Yes for success. The error path is not covered (M-1)                           |
| AC-NFR-02 (P1) | unit, real       | `safety.spec.ts:86-106`, `settings.spec.ts:28,43`, `front.spec.ts:52-79`     | Yes for the guard. Listening addresses: real run (m-11)                        |

## Checks run

| Check                                                                    | Result                                  |
| ------------------------------------------------------------------------ | --------------------------------------- |
| `pnpm --filter human-tests test:unit`                                    | exit 0, 80 passed                       |
| `typecheck` of `human-tests`, `backup`, `perf-tests`, `e2e-tests`        | exit 0 each                             |
| `eslint` on `tests/human`, `tools/backup/test/support`, `safety.spec.ts` | exit 0                                  |
| `guard.mjs verify stage1-human-check-system`                             | intact, exit 0                          |
| Handler of `front.ts` on a free loopback port, address of 300 characters | process ended with `ENAMETOOLONG` (m-1) |

Not run: `safety.spec.ts` and the other backup tests, `test:speed`, `test:webkit`, any real run. The changed support needs its affected suites before acceptance (spec 5.7).

## Verdict

**FAIL (CHANGES REQUESTED).** Open: 0 blockers, 2 majors (M-1, M-2), 12 minors for the backlog. Round 2 checks only M-1, M-2 and the lines that their fixes change.

---

# Round 2

Date: 2026-12-28. Narrow round: M-1, M-2 and the lines their fixes changed. Read-only.

**Verdict: PASS.** Blockers 0, majors 0. One new minor for the backlog.

| Finding | Status | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M-1     | FIXED  | `containers.ts:16-24`: the error holds the subcommand, the exit code and the stderr of Docker, and no arguments or `cause`. With a stand-in `docker` that exits 125, `startPostgres`, `startMinio` and `startBroker` each gave `docker run failed (125): daemon: port is already allocated`, with no setting in message, stack or fields. No caller found that reads the old text or fields. The test in `safety.spec.ts:60` checks the message and all own fields, and would fail with the old code |
| M-2     | FIXED  | `remove.ts:62-67`: the wait no longer depends on what was ended, and is bounded. `remove.ts:85-93`: what remains is named, gives `NOT CLEAN`, and is not removed. `remove.spec.ts:91-114`: without the wait the first test fails (0 waits, not 3); without the last look the second fails (`isClean` true). Both by reading, not by changing the code                                                                                                                                                |

## New minor (backlog, does not affect the verdict)

| ID   | Where             | Remark                                                                                                                                              | Proposed fix                                   |
| ---- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| m-13 | `remove.ts:64-67` | The wait can last 2 minutes or more, for an import of another tool too, and prints nothing. A person may think that `remove` hangs and press Ctrl+C | Say once that a map import is being waited for |

## Checks run

| Check                                              | Result            |
| -------------------------------------------------- | ----------------- |
| `pnpm --filter human-tests test:unit`              | exit 0, 82 passed |
| `typecheck` of `human-tests` and `backup`          | exit 0 each       |
| `eslint` on the four changed files                 | exit 0            |
| `guard.mjs verify stage1-human-check-system`       | intact, exit 0    |
| The three start functions with a stand-in `docker` | as in M-1         |

Not run: `safety.spec.ts` with its new test (needs Docker), the other container suites, any real run. Their results must come from the coordinator.
