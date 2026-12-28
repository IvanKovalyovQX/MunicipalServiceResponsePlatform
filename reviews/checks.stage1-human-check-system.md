# Checks: stage1-human-check-system (slice 9e-1)

Runs on this Mac, 2026-12-28, on battery, beside the development containers. Every try system was made for the check and removed. Scripts read its private file and printed only results.

| Test plan  | What                                                                              | Result                                                                                                                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-1        | `start`, twice complete                                                           | `RUNNING`, exit 0, 97 to 99 s. Three failed starts before the first good one each removed everything: a wrong request of the own data, and `identity`, which refuses a stand-in for Google in its usual program (now `main.dev.ts`) |
| R-1        | Listening ports                                                                   | Containers, front program and Google stand-in only on `127.0.0.1` or `::1`; the seven services on all interfaces, as known (spec 4.11)                                                                                              |
| R-1        | Settings of all nine programs, read from the running programs                     | 0 addresses that are not of this system, 0 from `.env`                                                                                                                                                                              |
| R-1        | Applications                                                                      | Built, no development address in the files; tiles, file links, Google and the reset link are `https` with the printed address                                                                                                       |
| R-2        | Accounts and complaints, 27 checks                                                | All passed                                                                                                                                                                                                                          |
| R-2        | Headless Chromium that accepts only the key of this certificate                   | Map drawn, sign-in on the way to the form, JPEG, HEIC and MP4 sent and ready, complaint sent, photo shown, video plays, reload, Google, picture code of the new executor, admin panel, executor's list; no request over `http`      |
| R-2        | `files`                                                                           | HEIC with location present (the sample has one), JPEG and MP4 absent; no name, no place                                                                                                                                             |
| R-3        | Secrets: password, 5 keys for 2FA, 2 storage keys, 19 tokens and keys of services | 0 finds in outputs, logs and repository files. Two planted values: 2 finds (P-7)                                                                                                                                                    |
| R-3        | Modes and keys                                                                    | Folder 0700, private files 0600; one private key in files, none of the authority                                                                                                                                                    |
| R-4        | `kill -9` after the containers, and while complaints were filled in               | Next `start` refuses and names `remove`; `remove` left nothing of the system                                                                                                                                                        |
| R-5 a      | Second `start`                                                                    | `NOT STARTED`; the old password still signs in                                                                                                                                                                                      |
| R-5 b, P-4 | Redis stopped; `geo` ended                                                        | `BROKEN`, the part is named                                                                                                                                                                                                         |
| R-5 c      | Ctrl+C during the first import, and during the import of Kyiv                     | `NOT STARTED`, nothing left, no map tool left                                                                                                                                                                                       |
| R-5 d      | Own listener on 5373; own container `msrp-bktest-plan-probe`                      | `NOT STARTED` with the reason, nothing created                                                                                                                                                                                      |
| R-5        | `test:speed` beside the system                                                    | Refuses and names it                                                                                                                                                                                                                |
| 6.6        | No Docker; Docker that hangs                                                      | `BROKEN`, `NOT STARTED`, `NOT CLEAN`; a later `remove` found all containers                                                                                                                                                         |
| P-1        | Strangers beside it                                                               | `msrp-bktest-try-probe` named, not removed; another container and an own process untouched                                                                                                                                          |
| after all  | List of containers and volumes                                                    | Identical to the one before the first run                                                                                                                                                                                           |

**After the person removed the trial certificate:** a complete `start`, then `remove`: `TRY SYSTEM: REMOVED`, exit 0; `state`: `NOT THERE`; a second `remove`: `REMOVED`. From outside: 0 programs, 0 listening ports of the system, Docker as before the first run, no `.cache/try`, no `MSRP try` certificate.

R-5 e: the check was pointed at a copy of the map folder without one file: `NOT STARTED`, the file named (temporary change, taken back). P-5: the guard exception opened for every `_URL`: 3 tests fail (temporary change, taken back; checksums of the tree equal).

## Affected suites (after the review repairs)

| Suite                                | Result                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| backup unit                          | 125 passed                                                                                                                      |
| perf unit                            | 94 passed                                                                                                                       |
| `safety.spec.ts`, `restore.spec.ts`  | 83 passed                                                                                                                       |
| `test:system:backup`                 | 20 passed                                                                                                                       |
| `test:speed --only reads`, first run | **FAILED**: search for one-letter words p95 516 ms, limit 500 ms. The run began on battery and the code review worked beside it |
| the same, alone, on mains power      | `PARTIAL (reads)`, no limit missed; the same search p95 294 ms                                                                  |

No product code differs between the two runs. The cause of the slow run was not proved; battery and the other work are the likely reasons. `startProxy` is unchanged, so `test:webkit` was not due here; it is part of the complete set.

## After the person's part

| What                                                                                                               | Result                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-04 (b), from outside after the person's `remove`, certificate command, `remove`                                 | 0 programs, no port, Docker as before the first run, no `.cache/try`, no certificate; `state`: `NOT THERE`. The two last lines were not sent, only "done" |
| AC-04 (c), again with no certificate in the keychain: `kill -9` after the containers, and while data was filled in | Both times `TRY SYSTEM: REMOVED`, exit 0, Docker as before                                                                                                |
| P-1: a browser with only a staff sign-in, and one with only a resident's (headless Chromium, fresh system)         | Each opens only its own application; the other answers 401 and offers to sign in. 9 of 9 checks                                                           |
| Secrets in the output of `start` and of three `remove`                                                             | 8 values, 0 finds                                                                                                                                         |

## Complete set, once, 2026-12-28, 18:43 to 19:19

Computer on battery. Between start and end no program file changed; only documents of the next slices were added.

| Check                                     | Result                                                                                                                |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Generated files, eslint, prettier, types  | exit 0                                                                                                                |
| Unit                                      | exit 0; `human-tests` also run without a cache: 82 passed                                                             |
| Build, contract                           | exit 0                                                                                                                |
| Integration, with backup and system tests | exit 0, 1530 s                                                                                                        |
| API                                       | 1100 passed                                                                                                           |
| Browser, Chromium                         | 18 passed                                                                                                             |
| Storybook                                 | 614 in `uk`, 614 in `en`                                                                                              |
| Browser, WebKit                           | 18 passed                                                                                                             |
| `test:speed --only reads`                 | `PARTIAL`, which is the usual end of a partial run (exit 2); no limit missed; one-letter search p95 329 ms, limit 500 |

The slow one-letter search of the first run (516 ms) did not come back in two later runs. Its cause was not found.
