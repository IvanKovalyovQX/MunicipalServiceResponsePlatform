# Risk triage: stage1-human-check-system (slice 9e-1)

Date: 2026-12-28. By reading only: nothing was started, no test was run, `.env` was not read. Written without `spec.md` or the acceptance criteria. Inputs: `reviews/reconcile.stage1-human-check.md` (H-1 to H-10, defaults), `ba-technical.stage1-human-check.md`, `ba-business.stage1-human-check.md`, `tools/backup/test/support`, `tests/perf`, `tests/e2e/browsers`, the start files and cookies of the services.

## 1. Tier: Standard, with a mandatory security pass

The slice is test tooling: no rule of auth, permissions, personal data or money changes, no migration, no contract. The higher exposure (a listener on the home network, a trusted certificate, real phone photos) comes from the set-up and is covered by the security pass and section 4.

It becomes Critical, after asking the human, if it needs any of these: a listen address or other change under `services/` (H-10 leaves this to 9f); a change to cookies, origins, CSRF, sessions, visibility or file links in product code; a relaxed `assertOwnTargets` for a database, broker, Redis, storage or mail address.

## 2. Risk labels

| Label             | Applies     | Evidence                                                                                             |
| ----------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| `auth`            | yes         | Accounts with a password that is in the repository (`client.ts`), reachable from a network (H-3)     |
| `pii`             | yes         | The person's own photos and videos, with location (H-7)                                              |
| `money`           | no          | Nothing billed                                                                                       |
| `data-integrity`  | yes, narrow | Removal of containers and volumes on a machine that also holds development data                      |
| `external-input`  | yes         | Upload, sign-up and a static file server answer other devices while the phone mode is on             |
| `perf`            | no          | No product change                                                                                    |
| `ui`              | no          | No screen changes. The built applications are served as they are                                     |
| `public-contract` | no          | New commands only; `test:webkit`, `test:stack` and `test:speed` keep their names and their behaviour |

## 3. Required specialist passes

| Pass          | Required? | Triggered by                   | Focus                                    |
| ------------- | --------- | ------------------------------ | ---------------------------------------- |
| security      | **yes**   | auth, pii, external-input      | The phone mode and what it leaves behind |
| performance   | **no**    | no query, route or bundle      |                                          |
| accessibility | **no**    | no UI change; 9e-2 by a person |                                          |

**Security scope, exactly.** Run on a system made for the pass, on the home network, never while the person works.

1. Listening sockets before, during and after the phone mode (`lsof -nP -iTCP -sTCP:LISTEN`): exactly four new ones, on the one chosen private address. Nothing on `0.0.0.0`, `::`, a VPN or a Docker interface from the new tool. List separately what already listens on `*` (the seven services).
2. Through the LAN address: the static server refuses paths outside its build folder (encoded `..`, links, dot files); no settings file, key, people file or source map with secrets is served.
3. Storage through the LAN address: no anonymous listing; no anonymous read or write of media and upload buckets; admin and STS calls refused without the random keys; only tiles are public.
4. Gateway and services on their own ports through the LAN address: internal routes refuse without the random token; no fixed token or key from the repository is in the settings.
5. No account of the system accepts the repository's `Sunny-Harbor-2026`; the mail stub, database, broker, Redis, storage and scanner answer on loopback only.
6. The certificate: the authority's key exists nowhere after the start; server certificate has `serverAuth`, only the intended names, a validity of a few days; no key in the repository, in the file served to the phone or in the logs.
7. Terminal output and logs hold no password, TOTP secret, recovery code, session cookie, one-time link or key.

Out of scope: the product's own rules of access (accepted in earlier slices), attacking the router or other devices, changing any trust setting, TLS scanners from outside.

## 4. Risks

L = likelihood, E = effect: H high, M medium, Lo low.

| Id   | Risk                                                                                                       | L   | E   | Evidence                                                                                                                                                                                      | What holds it                                                                                                                                                                                                                             |
| ---- | ---------------------------------------------------------------------------------------------------------- | --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-01 | Anybody in the network signs in as staff or platform admin, or takes a 2FA-less account by enrolling it    | M   | H   | `PASSWORD` is a constant in `client.ts`; one executor is left without 2FA on purpose                                                                                                          | A random password for each system, in both modes (the data is made before the mode is chosen). Change it without altering the backup tests' default                                                                                       |
| R-02 | The home network reaches more than four ports                                                              | H   | M   | All seven services call `app.listen(port)` without a host, also in Mac-only mode (H-10)                                                                                                       | Say so in the checklist and in the output of the phone switch. Random tokens and keys. Do not claim "Mac only" for the whole system                                                                                                       |
| R-03 | The phone mode stays open: forgotten, or the Mac moves to another network                                  | M   | H   | The services and the proxy run detached for days                                                                                                                                              | Off by default, one explicit switch, bound to one private address, never restored by start or after a restart, ends by itself after a stated time and when the address changes; `status` shows it                                         |
| R-04 | The static server on the network gives away files                                                          | Lo  | H   | A new server, modelled on `siteOf` in `map-measure.mjs`, next to settings, keys and the people file                                                                                           | Serve one build folder only; the private files are outside it                                                                                                                                                                             |
| R-05 | A trusted authority or its key is left behind                                                              | M   | H   | `certificate.ts` removes its folder only when the run ends normally; `.gitignore` has no `*.pem`, `*.key`; trust on Mac and phone is set by hand                                              | Authority made per system, key deleted at once, a few days of validity, a name that says "test" and the date, name constraints if Safari and the phone accept them. Removal prints what to take out and checks the Mac's keychain by name |
| R-06 | A tool reaches development data                                                                            | Lo  | H   | A phone needs non-loopback `*_URL`/`*_ENDPOINT`, which `assertOwnTargets` refuses; `startServices` does not call it at all                                                                    | The exception names the public address variables only, with the run's own address and ports. Guard on every start and restart. Nothing read from `.env`                                                                                   |
| R-07 | The build takes values from `.env` or writes over `apps/*/dist`; links then lead to the development system | M   | M   | The configs of `service-portal` and `admin-panel` call `loadEnv` on `../..`; `build-app.mjs` builds only the resident application                                                             | `envDir: false`, every `VITE_*` given, output in the system's folder. No development port in the built files                                                                                                                              |
| R-08 | Removal deletes what is not its own                                                                        | Lo  | H   | The prefix `msrp-bktest-` is shared with backup tests and `test:speed`; `isService` accepts any `--import tsx src/main.ts`, so a reused PID can end a development service                     | Exact names of this system only, never a prefix or `prune`. A process is ended only if it carries the system's own mark. Keep `.cache/osm`                                                                                                |
| R-09 | Removal reports success and leaves things                                                                  | M   | M   | `downSystem` swallows every error (Docker stopped: nothing is removed); it knows no proxy, certificate, folder or the scanner's `msrp-clamav-*` folder                                        | After removal, list containers, volumes, processes, ports and folders again; anything left gives a non-zero exit and its name. Safe to run twice and after a half-made start                                                              |
| R-10 | Codes or passwords reach a terminal an agent reads, a log or the repository                                | M   | M   | `story.ts` writes passwords, TOTP secrets, recovery codes and cookies into one file and prints a reset token into it; agents run the command                                                  | Print only addresses and the path of one private file (mode 0600, outside the repository or ignored). No cookies or links in it. Agents do not open it in the person's run                                                                |
| R-11 | Photos and their location stay after the check                                                             | M   | M   | Originals on the Mac and in cloud sync are outside the system; storage holds results and, for a while, originals                                                                              | Removal deletes the volumes; the checklist has the person delete the copies, the authenticator entry, saved passwords and the phone profile                                                                                               |
| R-12 | The system fails while the person works                                                                    | M   | H   | `$TMPDIR` is cleaned by macOS; containers have random host ports that change on a container or Docker restart; Redis and broker keep nothing; sleep, address change, clock of the VM          | A folder of its own that is not cleaned. `stop`/`start` either keeps containers running or reads the ports again. `status` checks services, containers, address and clock and says what to do                                             |
| R-13 | A false defect or a false pass because of test settings                                                    | H   | M   | `systemEnv` has limits of 1000 and 10000, one-second jobs, a test-only scanner signature; `jobTimes()` covers job times only                                                                  | Use `.env.example` values for limits, waits and jobs; list every remaining difference in the checklist                                                                                                                                    |
| R-14 | A false defect because of the serving                                                                      | M   | M   | New static server and proxy: deep links, types of `.mjs` and workers, `Host` of signed links, any `http` address on an `https` page; certificate that Apple refuses; page passed by a warning | Try the certificate with a plain page in real Safari first. An agent walks the whole checklist on the built system without ignoring TLS errors, and counts no `http` request                                                              |
| R-15 | The record names a system or a file that was not tried                                                     | M   | M   | Services run from the working copy, so a restart picks up later edits; a phone may send JPEG for HEIC; the originals are removed after processing                                             | The command writes down commit, state of the tree and build time. The record states what arrived                                                                                                                                          |
| R-16 | The shared parts change other commands                                                                     | M   | M   | `certificate.ts`, `proxy.ts` serve `test:webkit`; `tools/backup/test/support` serves backup tests and `test:speed`, which refuses to run beside `msrp-bktest-` containers                     | Loopback stays the default and its test stays; run the affected suites before the person starts, not during                                                                                                                               |

## 5. NFR criteria needed

1. **Contained.** Without the switch the new tool listens on loopback only; with it, on exactly four ports of one private address, and after the switch-off, the time limit or removal none of them is left. No account has a password from the repository, no output or log holds a secret, the repository gets no key.
2. **Removed and only its own.** After a normal, an interrupted and a half-made start, removal leaves no container, volume, process, port, folder or key of this system, exits non-zero and names anything it could not remove, and leaves other containers, volumes and processes as they were.
3. **Faithful.** The built applications and the limits and waiting times of `.env.example` are used, every difference from the product is listed, and after `stop` and `start` the same accounts, complaints and files are there.

## 6. Checks that need the person

1. **First, before the rest is built:** trust the certificate and open a plain page in real Safari; in Firefox; on the phone once it is named (H-1).
2. Whether the own name or address of the Mac works from both the Mac and the phone. One set of addresses has to serve the whole run; if it does not, the design of "switch on only while needed" has to change.
3. The macOS question about incoming connections: what was answered, and removing the rule afterwards.
4. From the phone: the four addresses open while the mode is on and do not open after it is off. Only a second device proves this.
5. That the Wi-Fi is the home one, with no guests, while the mode is on.
6. Removal of trust on Mac and phone, of the profile, the authenticator entry and the photo copies.

## 7. Exploratory charters

1. Explore removal with an interrupted start, Docker stopped, a restarted Mac and a second test system beside it to discover leftovers, false "removed" messages and deleted things that belong to another run.
2. Explore the phone mode with a second device or the LAN address, after switch-off, sleep and a change of network, to discover ports that stay open or a page or file that should not answer.
3. Explore a day of use with sleep, `stop`/`start` and a restart of Docker to discover lost data, broken upload or map links and sessions that end for the wrong reason.
4. Explore the whole checklist in a browser with no TLS exceptions and the network log open, from email link to video, to discover failures of the set-up that the person would report as defects.
5. Explore the folder, logs, terminal output, built files and `git status --untracked-files=all` to discover a key, password, code or development address.

## 8. Gaps that need a criterion or a decision

1. H-1 is open: keep the phone part separate. The security pass of section 3 applies when it is built; the Mac part gets points 1 (no phone mode), 6 and 7.
2. The time after which the phone mode ends by itself is not decided (proposal: one hour, can be switched on again).
3. Whether the security pass may open the phone mode on the home network without the phone: H-3 speaks of "while testing". Ask before the pass.
4. An Android phone goes by cable (H-3): no LAN listener and no certificate are needed, so build them only for an iPhone.
