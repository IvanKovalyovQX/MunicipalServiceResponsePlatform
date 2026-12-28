# Test plan: stage1-human-check-system (slice 9e-1)

**Mac only.** AC-07 to AC-09 were taken out before the approval on 2026-12-28; everything marked [iPhone] or [Android] is not done in this slice.

Date: 2026-12-28. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md` (Standard, with a security pass). Written by reading only: nothing was started, no test was run, `.env` was not read. The slice builds test tooling, so each criterion is proved by the tooling and by the system that it makes. No UI journey is added.

Parts that can be struck before locking: **[iPhone]** (AC-07, AC-08) and **[Android]** (AC-09). Every item of this plan that belongs only to one of them carries that mark and goes with it.

## 1. Layers

| Layer      | Means                                                                          | Who                  |
| ---------- | ------------------------------------------------------------------------------ | -------------------- |
| `unit`     | Fast tests of the tool with stand-ins; no Docker, no `.env`, no keychain       | automated            |
| `real`     | A run against a real try system on this Mac, kept in the record                | agent                |
| `security` | The security pass of `risk.md` 3                                               | agent (`nfr-tester`) |
| `person`   | Needs a real browser with trust, a phone, the keychain or an authenticator app | the person           |

An agent never records a `person` result as passed.

### 1.1 Where the tooling tests live

| Planned location                            | Holds                                 | Run by                                                                                                                                                                                                               |
| ------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/human/*.spec.ts` (new package)       | The tool                              | Its `test:unit`, with Vitest as in `tests/perf`, which imports the same backup support (that support has syntax which plain `node` type stripping does not run). Same versions as in the lockfile: no new dependency |
| `tools/backup/test/safety.spec.ts` (extend) | The guard exception                   | Existing Vitest run (`test:integration` of backup)                                                                                                                                                                   |
| `tests/e2e/browsers/proxy.spec.ts` (extend) | The `hosts` parameter of `startProxy` | Existing `node --test` (`test:unit` of `e2e-tests`)                                                                                                                                                                  |

The tool takes `docker`, `openssl`, `security`, `lsof`, `ps`, the process start, the clock and the list of network addresses as parameters, as `speed/lifecycle.spec.ts` does. The CI job `checks` runs these tests on Linux, so none may need macOS.

### 1.2 Unit tests of the tool

| ID       | Cases                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| U-ARGS   | Unknown or extra argument: refused, no program called                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| U-CHECKS | Each reason of spec 4.2 gives `NOT STARTED`, code not 0, and no call that creates anything. The port check also covers the WebKit ports 5373 to 5375 and 5379, which are not in `SHARED_PORTS`. A second `start` changes nothing                                                                                                                                                                                                                                                                                                                 |
| U-START  | An error or `SIGINT` after each step: everything made so far is removed, `NOT STARTED`. The printed text holds addresses and paths and none of the stand-in secrets. Password: 16 characters or more, different in two runs                                                                                                                                                                                                                                                                                                                      |
| U-REMOVE | One case per leftover (program, listening port, container, volume, tool container by mount, folder, certificate): `NOT CLEAN`, code not 0, the leftover named. Docker fails, and Docker never answers (bounded wait): `NOT CLEAN`. Containers by exact name; a neighbour name (`msrp-bktest-tryx-pg`) is never removed. A recorded PID without the system's mark is not signalled. No files at all: found by name. Twice in a row: `REMOVED`. Certificate present: the rest is removed, the public certificate is kept, the commands are printed |
| U-STATE  | Each part silent in turn: named, `BROKEN`. Nothing there: `NOT THERE`. A test run going on: a warning. No call that changes anything                                                                                                                                                                                                                                                                                                                                                                                                             |
| U-CERT   | With real `openssl` in a temporary folder: names, `serverAuth`, SHA-256, RSA 2048, 7 days, authority name `MSRP try <random>`. No private key other than the server's is left, also after a failure between the two steps                                                                                                                                                                                                                                                                                                                        |
| U-FRONT  | Real loopback sockets: `/api` to a stand-in gateway, deep link to `index.html`, encoded `..`, dot files and links out of the build folder refused, on storage only the three buckets (`/minio/` refused), the browser's `X-Forwarded-For` replaced                                                                                                                                                                                                                                                                                               |
| U-ENV    | Every program's settings pass the guard; none comes from `.env` or the caller's environment except `PATH`, `HOME`, `TMPDIR`, language and `DOCKER_HOST`/`DOCKER_CONTEXT`; limits, job and session times equal `.env.example`; builds get `envDir: false` and every `VITE_*`                                                                                                                                                                                                                                                                      |
| U-FILES  | HEIC, JPEG, PNG, WEBP, MP4, WEBM, MOV decided by content with a wrong extension; codec and HDR; location `present`/`absent` with fixtures of `media-service/test-files`; output holds no coordinate and no file name                                                                                                                                                                                                                                                                                                                             |
| U-SECRET | The search used for AC-NFR-01 finds a planted value and reports a count only, never the value                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

U-CERT and U-FILES need `openssl` and the media tools. Where the existing package runs such a case outside `test:unit` (Docker), keep U-FILES' content cases in `test:unit` with bytes and check codec and HDR in the real run of AC-06.

**[iPhone]** U-PHONE: refused without a running system, with a VPN or public default address (nothing opened); exactly four listeners on one address; closes on `off`, on `remove`, after the duration (injected clock) and on a changed address; never reopened by `state` or `start`; the Google setting off.

### 1.3 Shared support

- Guard (`safety.spec.ts`): without the list the existing cases are unchanged. With it: accepted only for the eight variables of spec 5.3, with `https`, a listed host and a port of this run. Refused: a listed host in a database, broker, Redis, storage or mail setting; `http`; a shared port; a port not of this run; a host not listed.
- Proxy: default is loopback only (the existing test stays); **[iPhone]** a given host list listens there and nowhere else.
- `People` and `SystemWorld`: defaults are proved by the backup system tests (section 5).

## 2. Layer map

`ui` means seen in the running application; `automated` means the evidence is a test or a recorded command.

| AC-ID     | Behavior (short)                                                   | Layer                   | Why this layer                                                                                                                      | Test location and how                                                                                                                                                                                                                                                                                                                                                                 | Who; acceptance check                             |
| --------- | ------------------------------------------------------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| AC-01     | `start` ends `RUNNING`, prints, serves built applications, `https` | real                    | Only the whole system proves builds, signed links, tiles and the mail link                                                          | Run R-1: `start`, `state`; `curl --cacert` of each address (no `/@vite/client`, hashed assets); tile and file links, Google redirect and reset link start with `https`; search of the built files for development ports. Printed lines: U-START                                                                                                                                       | agent; automated                                  |
| AC-02     | Safari and Firefox with trust and a real authenticator             | person                  | Trust, real engines and an app exist nowhere else                                                                                   | Checklist steps; the person's answers written down per browser                                                                                                                                                                                                                                                                                                                        | **person**; ui                                    |
| AC-03     | Accounts and complaint states exist                                | real                    | A property of the seeded data                                                                                                       | Run R-2: a script reads the private file of an agent's own system, signs in each account and asks the API for each state; it prints account role and pass or fail only                                                                                                                                                                                                                | agent; automated                                  |
| AC-04     | `remove` leaves nothing; three starting states                     | real (a, c); person (b) | What is left on a computer is seen only there. Every kind of leftover: U-REMOVE                                                     | (a) R-3, then the check from outside (section 6.4). (c) R-4, the killed start (6.1). (b) R-6: the person trusts, runs `remove`, the printed commands, `remove` again; the agent reads the outputs and repeats the outside check                                                                                                                                                       | agent for (a), (c); **person** for (b); automated |
| AC-05     | Second start, broken part, Ctrl+C, busy port, missing map          | real                    | The refusals are U-CHECKS; one real run per case proves the wiring                                                                  | R-5: (a) second `start`, then the old password signs in; (b) `docker stop msrp-bktest-try-redis`, `state`; (c) 6.2; (d) a listener of our own on 5373, and separately a created and started container `msrp-bktest-plan-probe`; (e) the tool is pointed at an empty map folder (6.3); `pnpm test:speed` beside the running system                                                     | agent; automated                                  |
| AC-06     | Checklist walk, two fixtures, `files`                              | real                    | The document is checked against the live system                                                                                     | R-2: headless browser, every step that needs no person; upload `heic-tiled.heic` and a JPEG; `files`. Also one MP4 and `mov-hdr.mov`. Formats: U-FILES                                                                                                                                                                                                                                | agent; ui                                         |
| AC-NFR-01 | No secret in output, logs, tracked files; modes; CA key gone       | real, then security     | Needs real values and real logs                                                                                                     | R-3 (6.5). The pass repeats the search by its own means and adds cookies and one-time links (`risk.md` 3.7)                                                                                                                                                                                                                                                                           | agent; automated                                  |
| AC-NFR-02 | Settings and listeners are own and loopback; guard refuses         | unit, then real         | The refusal is a pure rule (1.3); what listens is a fact of the run                                                                 | `safety.spec.ts`, U-ENV. R-1: names and hosts of every setting (never values of secrets), `lsof -nP -iTCP -sTCP:LISTEN` and `docker ps` port columns                                                                                                                                                                                                                                  | agent, confirmed by security; automated           |
| AC-07     | **[iPhone]** `phone on`/`off`, four ports, expiry                  | real, then security     | Listeners and refusals on the network address need a real network. Expiry, address change, refusal without private network: U-PHONE | R-7: `lsof` before, on, off; requests to the LAN address for mailbox, database, broker, Redis, stand-in (no answer) and `/minio/` (refused); no Google button; `remove` during phone mode; expiry with the shortened time. The security pass as `risk.md` 3. A second device is needed to prove reach: the person confirms in AC-08 and that the addresses no longer open after `off` | agent; automated (one reach check by the person)  |
| AC-08     | **[iPhone]** The person on the iPhone                              | person                  | Trust on iOS and the camera                                                                                                         | Checklist, iPhone steps; warning after the profile is removed                                                                                                                                                                                                                                                                                                                         | **person**; ui                                    |
| AC-09     | **[Android]** The person on Android by cable                       | person                  | Trust on Android and port forwarding                                                                                                | Checklist, Android steps. While the person works the agent only reads `lsof`: no listener of the system outside loopback except the seven services                                                                                                                                                                                                                                    | **person**; ui (agent for the port check)         |

## 3. Placement rules applied

- Refusals, verdict lines, what counts as left over, address rules: `unit`.
- Wiring, what listens, what stays on disk: `real`, one run per case.
- Network exposure and secrets: also the security pass.
- `person` only where trust, a real browser, a phone or an app is the thing under test.
- No check of the product is repeated; no `e2e`.

## 4. Build order

The certificate trial comes first (spec 5.6). The person does it before the rest is built.

| Step | Work                                                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | The human names the phone (O-1); strike the unneeded part; approve                                                                                                                                                                                |
| 1    | Certificate maker with U-CERT; `startProxy` hosts parameter with its test                                                                                                                                                                         |
| 2    | Trial: two static pages on two `https` ports, one sets a `Secure` `__Host-` cookie and reads from the other. No Docker. **[iPhone]** also listening on the LAN address, under the `.local` name. **[Android]** also with ports forwarded by cable |
| 3    | **The person** tries it: Safari, Firefox, phone; says whether the `.local` name works and what Firefox needed; removes the trust. Result in the pipeline record. A failure goes back to the human                                                 |
| 4    | Guard exception with tests; `SystemWorld` folder, `People`, versioning of the uploads bucket                                                                                                                                                      |
| 5    | `remove` and `state` with U-REMOVE, U-STATE; then checks and `start` with U-CHECKS, U-START, U-ENV (so nothing real is started before it can be removed)                                                                                          |
| 6    | Front program, builds, Google stand-in, data; R-1, R-2; `files`                                                                                                                                                                                   |
| 7    | **[iPhone]** `phone on`/`off` with U-PHONE                                                                                                                                                                                                        |
| 8    | Checklist and record form                                                                                                                                                                                                                         |
| 9    | Code review; affected suites (section 5); probes (section 7); R-3 to R-5                                                                                                                                                                          |
| 10   | Security pass (**[iPhone]** R-7 within it); tester                                                                                                                                                                                                |
| 11   | The person: AC-02, AC-04 (b), then **[iPhone]** AC-08 or **[Android]** AC-09                                                                                                                                                                      |
| 12   | Repairs, recheck at the point, complete set once (section 9)                                                                                                                                                                                      |

**While waiting for step 3** these hold whatever the trial says: step 4, `remove`/`state` and their tests, the checks of spec 4.2, U-FILES and the `files` reader, the checklist steps that do not name an address or a trust action. They must wait: front program addresses, certificate instructions, Google stand-in trust, `phone on`. Spec 5.6 says "only then is the rest built": working in parallel needs the human's yes (G-1); without it, wait.

## 5. Regression scope (changed shared support)

Run after code review, before the person starts, with no try system, one command after another. The least that is enough:

| Changed                                             | Run                                                                                                                                                                       | Why enough                                                                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Guard, `SystemWorld`, `People`, containers (backup) | `pnpm --filter backup test:unit`; `vitest run test/safety.spec.ts test/restore.spec.ts` in the backup package (timeouts of `test:integration`); `pnpm test:system:backup` | Only `test/system/*` and `safety.spec.ts` import the changed classes; `restore.spec.ts` takes one tool run through the guard              |
| The same, used by speed                             | `pnpm --filter perf-tests test:unit`, then `pnpm test:speed --only reads`                                                                                                 | Real `Scenario`, `People`, guard and removal. A part run does not end `SPEED: PASSED`; read that the stages finished and nothing was left |
| `startProxy` (and `certificate.ts` if touched)      | `pnpm --filter e2e-tests test:unit`, then `pnpm test:webkit`                                                                                                              | It takes no arguments, so the full run is the smallest                                                                                    |

If `startMinio` is changed for everybody rather than only for the try system, run all of `pnpm test:integration:backup`. If `own-scanner.ts` is changed (for its temporary folder), run `pnpm test:integration:media`. `test:stack` uses `SystemWorld` and has no test of its own: one `up --system` and `down`, if `SystemWorld` changed by more than the folder default.

## 6. How the hard cases are tried

Real runs use only a try system made by that run. Before and after each, keep `docker ps -a --format '{{.Names}} {{.ID}} {{.State}}'` and `docker volume ls -q` without the `msrp-bktest-try` names: they must be identical. Never stop Docker, never `prune`, never remove by the prefix `msrp-bktest-`.

### 6.1 Killed start (AC-04 c)

Start the tool in the background directly with `node` (not through `pnpm`), so that the process id is that of the tool. Kill that one process with `kill -9`, at two points in two runs: (1) as soon as the database container is listed, during the import; (2) as soon as one service answers. Then `start` (expect: refuses and names `remove`), `remove` (`REMOVED`), outside check. At point 1 also see that no container of the map tools mounting this system's folder is left, and at both that no `msrp-clamav-*` folder of this run remains.

### 6.2 Ctrl+C (AC-05 c)

A background job of a non-interactive shell ignores `SIGINT`. A few lines of `node` in the scratchpad start the tool `detached` and send `SIGINT` to its group (`process.kill(-pid, 'SIGINT')`), as a terminal does.

### 6.3 Missing map file (AC-05 e)

Do not move or delete the real files of `.cache/osm/kyiv`: other commands use them. U-CHECKS takes the folder as a parameter; the real run uses a temporary patch that points the check at a copy without one file (removed as in section 7).

### 6.4 Outside check after `REMOVED`

`ps` for the system's mark, `lsof` for its recorded ports (noted before `remove`), `docker ps -a` and `docker volume ls` for `msrp-bktest-try`, `.cache/try` absent, `security find-certificate -c "MSRP try"` (reads only).

### 6.5 Secrets (AC-NFR-01)

On a system made for this run: keep all command outputs, sign in staff with 2FA, copy the logs. A script reads the password, 2FA keys and tokens from `.cache/try` into a pattern file of mode 0600 in the scratchpad, searches the outputs, the log copy and `git ls-files` (also untracked files that are not ignored), prints counts per place only, and deletes the pattern file. Then it checks modes 0600/0700, compares the password with a second system's by hash, and compares every private key under `.cache/try`, the system's temporary folder and the repository with the public key of the authority's certificate: 0 matches.

### 6.6 Docker does not answer

Only for the one command: `DOCKER_HOST=unix:///nonexistent.sock` in front of it. A hanging Docker: a `docker` script that only sleeps, in a scratchpad folder put first on `PATH` for that command. Never export either. Against a running system of the run: `state` must not end `RUNNING`; `remove` must end `NOT CLEAN` with a code that is not 0, within a bounded time. Then `remove` with the real Docker finds the containers by name and ends `REMOVED`, though the first call may have deleted the files. `start` must end `NOT STARTED`.

## 7. Proving that the checks can fail

Temporary changes only after code review, never while another run or tester works. Keep `git status --porcelain --untracked-files=all` and a checksum of `git diff` before; apply each change as a patch from the scratchpad and take it back with `git apply -R`; never `checkout`, `restore` or `stash`; both outputs are identical afterwards. Note command, exit code and quoted lines in the record.

| Probe | Change                                                                                                                                                    | Expected                                                                                                                                                   |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-1   | `remove`: beside a running system, `docker create` (not started) `msrp-bktest-try-probe` and `msrp-bktest-plan-decoy`, and one `sleep` process of our own | `NOT CLEAN`, `try-probe` named, decoy container and process untouched. Remove our two containers and the process by name and id, `remove` again: `REMOVED` |
| P-2   | `remove`: patch that skips closing the front program                                                                                                      | `NOT CLEAN`, the port named. End that process by its id                                                                                                    |
| P-3   | `remove` and Docker: 6.6                                                                                                                                  | `NOT CLEAN`                                                                                                                                                |
| P-4   | `state`: `docker stop msrp-bktest-try-redis`; in another run end one service process of the system by its id; with no system                              | `BROKEN` naming the part; `BROKEN` naming the service; `NOT THERE`. Codes not 0                                                                            |
| P-5   | Guard: patch that lets the exception apply to every `_URL`                                                                                                | `safety.spec.ts` fails                                                                                                                                     |
| P-6   | Guard: unit-level only, a development database address given to the tool's settings                                                                       | Refused before any program starts                                                                                                                          |
| P-7   | Secret search: write the password of the run (by the script, unseen) into the log copy and into a new untracked file of the repository; delete both after | 2 finds, counts only                                                                                                                                       |

`remove` also has to be tried with a restarted container (new random port): `state` says `BROKEN`, `remove` still ends `REMOVED` (part of P-4).

## 8. What may not run beside what

| Pair                                                                          | Reason                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test:speed` and any `msrp-bktest-*` system (try, backup tests, `test:stack`) | It refuses, and it shares the tile build folder in `.cache/osm`                                                                                         |
| `try:system start` and any test run                                           | It refuses another `msrp-bktest-*` system and busy test ports. Nothing stops a suite started afterwards: do not do it                                   |
| `test:api`, `test:e2e`, `test:webkit` with each other or `pnpm dev`           | Same ports, databases and broker space                                                                                                                  |
| Integration, API, journey and story runs with each other                      | The shared database server has 100 connections; timeouts were seen beside the story run                                                                 |
| Two full systems (try and speed, try and backup system test)                  | Docker has 7.7 GB. The need of a try system beside the development containers is **not measured**: take `docker stats --no-stream` in R-1 and record it |
| Kyiv imports (`start`, `test:speed`, `map:import`)                            | One tile build folder                                                                                                                                   |
| Any agent run, probe or suite and the person's session                        | D-11                                                                                                                                                    |
| Two agents on the try system                                                  | There is one system at a time                                                                                                                           |

`pnpm dev` and `pnpm infra:up` containers may stay beside the try system. Use `caffeinate -i` for long runs.

## 9. After the last repair

A repair is rechecked at its point. **The complete set runs once**, on the final tree, with no try system (`remove` first, `REMOVED`), no `pnpm dev`, one after another:

1. `pnpm --filter @msrp/contracts check:generated`
2. `pnpm lint`
3. `pnpm typecheck`
4. `pnpm test:unit`
5. `pnpm build`
6. `pnpm test:contract`
7. `pnpm test:integration`
8. `pnpm test:api`
9. `pnpm test:e2e`
10. `pnpm test:storybook`
11. `pnpm test:webkit`

`test:speed` is not in the set (run by hand before a release); section 5 covers this slice. No duration is stated: none was measured for the set.

## 10. Acceptance: one tester

Works alone on the computer, on a system of its own, after the recorded runs; reads them and does not rerun suites. The security pass is separate and not at the same time. Passwords and keys are used by script and never printed or written into the report.

| Charter | Explore                                                                                                                                                                                                               | Looks for                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| C-1     | The whole checklist in a headless browser, network log and console open, from the reset email to the video and `files`. Without keychain trust the browser accepts only the key of this certificate, never all errors | Steps that name what does not exist, `http` requests, broken deep links, map or upload failing    |
| C-2     | Removal after a second `start`, a broken part, a Ctrl+C and Docker not answering (6.6)                                                                                                                                | False `REMOVED`, leftovers, something of another run removed, unclear next step in the output     |
| C-3     | Folder, logs, terminal output, built files, `git status --untracked-files=all`; the checklist and record form against spec 5.5                                                                                        | A key, password, coordinate, machine name or development address; a missing part or "person" mark |

**[iPhone]** C-4, only with the human's permission to open the mode (G-6): after `off`, after expiry and after sleep, the LAN address answers on none of the four ports.

## 11. What the person does in 9e-1

Minutes are estimates, not measurements; waiting for builds is not counted.

| When          | Work                                                                                                  | Minutes |
| ------------- | ----------------------------------------------------------------------------------------------------- | ------: |
| Before lock   | Name the phone, strike a part, approve                                                                |      10 |
| Before step 2 | Install Firefox and an authenticator app                                                              |      10 |
| Step 3        | Certificate trial on the Mac: trust, Safari, Firefox, remove trust                                    |      15 |
| Step 3        | **[iPhone]** AirDrop, full trust, open, remove profile; answer the macOS connection question          |     +15 |
| Step 3        | **[Android]** Cable, port forwarding, install certificate, open, remove it                            |     +20 |
| Step 11       | AC-02: trust, Safari, Firefox, authenticator                                                          |      30 |
| Step 11       | **[iPhone]** AC-08, the check that the addresses are closed after `off`, removal of the profile       |     +20 |
| Step 11       | **[Android]** AC-09 and removal of the certificate                                                    |     +20 |
| Step 11       | AC-04 (b): `remove`, certificate commands, `remove`; delete authenticator entries and saved passwords |      10 |
| End           | Sign-off                                                                                              |      10 |

Mac alone about 85 minutes; with iPhone about 120; with Android about 125. **[iPhone]** Also: say that the network is the home one, and allow the security pass to open the mode there.

## 12. Test data and environment

`pnpm infra:up` done; map files in `.cache/osm/kyiv`; `openssl`; 5 GB free in Docker; for the runs no `pnpm test:*` and, for R-5 (d), our own listener and container. Fixtures of `media-service/test-files` (`heic-tiled.heic`, `mov-hdr.mov`, generated photo and video). The Google stand-in is the only external stub. Records: `reviews/checks.stage1-human-check-system.md`.

## 13. Gaps in the criteria

The criteria were not changed.

| ID   | SPEC-ISSUE or gap                                                                                                                                                                                                                                                                   | Proposed handling                                                                                     |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| G-1  | Spec 5.6 builds nothing before the trial; building the independent parts meanwhile departs from it                                                                                                                                                                                  | The human says yes or no                                                                              |
| G-2  | Spec 4.6: agents do not open the private file; AC-03 and AC-06 need an agent to sign in with its contents                                                                                                                                                                           | Read it as "the person's run". On an agent's own system a script reads it and prints no value         |
| G-3  | AC-04 (b) needs the person but is not marked **(person)**                                                                                                                                                                                                                           | Treated as person                                                                                     |
| G-4  | No criterion for: Docker not answering (`NOT CLEAN`), other containers, volumes and processes left as they were, neighbour of a reused PID, unknown argument, `remove` with no system, the other `start` checks (Docker off, image, `openssl`, 5 GB), `state` warning of a test run | Unit tests, 6.6, P-1; add to AC only if the human wants                                               |
| G-5  | AC-05 (b) and AC-04 (c) do not say which container or which moment                                                                                                                                                                                                                  | Redis; two kill points (6.1)                                                                          |
| G-6  | **[iPhone]** `risk.md` 8.3: may the security pass open the mode without the phone                                                                                                                                                                                                   | Ask before step 10                                                                                    |
| G-7  | **[iPhone]** AC-07: a change of the Mac's address, and a Mac without a private network, cannot be made without changing the network; reach from another device is not proved from the Mac itself                                                                                    | U-PHONE with stand-ins; the person confirms reach and closure from the phone. Real change: not proved |
| G-8  | **[iPhone]** AC-07 "tried with a shorter time" needs a way to set the duration that the public command does not offer                                                                                                                                                               | A parameter in code, used by the test and a temporary script; no new argument                         |
| G-9  | No criterion for spec 4.6 limits and job times, 4.5 certificate properties, the commit and build time in the record form, the static server refusing paths, storage refusing anonymous access                                                                                       | U-ENV, U-CERT, U-START, U-FRONT, security pass                                                        |
| G-10 | AC-06 tries HEIC and JPEG only; `files` also reports video codec and HDR, and a phone sends MOV, which spec 4.7 does not list                                                                                                                                                       | Try `mov-hdr.mov`; say how MOV is named before 9e-2                                                   |
| G-11 | AC-NFR-01 names recovery codes; seeded accounts' codes may be kept nowhere, so there is nothing to search for. Session cookies and reset links are only in `risk.md`                                                                                                                | Search codes the run itself receives; the pass covers cookies and links                               |
| G-12 | AC-06 walk without keychain trust cannot validate the certificate as a browser of the person does (`risk.md` R-14)                                                                                                                                                                  | C-1 accepts only this key; names and validity by U-CERT; trust by AC-02                               |
| G-13 | The scanner of a system keeps its settings in the system's temporary folder (`msrp-clamav-*`), which spec 5.2 does not move and AC-04 does not name                                                                                                                                 | `remove` deletes it, or the tool sets its own `TMPDIR`; checked in 6.1                                |
| G-14 | Not provable here: a daily screen reader user, the Ukrainian reading, a phone other than the one named, a restarted Mac                                                                                                                                                             | 9e-2 or "not proved" in the record                                                                    |

## 14. Counts

- By primary layer (11 criteria): unit 1 (AC-NFR-02, with a real run), real 6 (AC-01, AC-03, AC-04, AC-05, AC-06, AC-NFR-01), real plus security 1 (AC-07), person 3 (AC-02, AC-08, AC-09), contract 0, api 0, e2e 0.
- Acceptance check: `ui` 4 (AC-02, AC-06, AC-08, AC-09), `automated` 7.
- Without the iPhone part: 9 criteria. Without the Android part: 10. Mac alone: 8.
- E2E budget: 0.
