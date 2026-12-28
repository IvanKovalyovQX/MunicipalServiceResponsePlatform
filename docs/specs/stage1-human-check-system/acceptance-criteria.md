# Acceptance criteria: stage1-human-check-system (slice 9e-1)

Locked once the human approves the slice. Priority: P1 blocks release, P2. "D-", "O-" and section numbers refer to `spec.md`.

AC-07 to AC-09 (iPhone, Android) were taken out before the approval, because no phone was named (O-1). Their numbers are not used again; their text is in `phone-later.md`.

**(person)** marks what only a person can confirm. An agent never records such a result as passed by itself.

## Test conditions

This Mac; `pnpm infra:up` done once; the Kyiv map files in `.cache/osm/kyiv`; no other test run; no try system exists.

## Mac alone

**AC-01** (P1) ← NFR-01, D-02, D-11

- Given the test conditions
- When `pnpm try:system start` runs once
- Then it ends `TRY SYSTEM: RUNNING` with exit code 0 and prints the `https://localhost:<port>` addresses of citizen web, portal and admin panel, the mailbox address, the paths of the private file and of the public certificate, and the trust and removal commands; each application address serves the built application (no development server); the map tiles of Kyiv and signed file links are `https`; the Google button leads to the stand-in over `https`; a password-reset email in the mailbox has a link that starts with the printed address; `state` ends `TRY SYSTEM: RUNNING` with exit code 0

**AC-02** (P1) (person) ← NFR-01, NFR-02, NFR-03, AUTH-01, STF-04, STF-05, D-04

- Given a running system, the certificate trusted by the person, real Safari and installed Firefox, and a real authenticator app
- When in each browser the person signs in as the resident, submits a complaint with one photo and one video in the named building, opens the district map and plays the video; then signs in as staff with a code of the app (in Safari as the executor without 2FA, in Firefox as the executor with 2FA, whose key is typed into the app)
- Then no certificate warning appears on any step, the sign-in holds after a reload, the map is drawn, both files are uploaded and shown, the video plays, the app accepts the scanned code and the typed key, and its codes are accepted

**AC-03** (P2) ← CMP-03, LIF-03, LIF-05, LIF-09, STF-05, D-07

- Given a running system
- When the people and complaints named in the private file are looked up through the applications or the API
- Then each account of `spec.md` 4.6 signs in with the one password of this system (the extra executor is asked to set up 2FA), and the complaints exist: at least 5 `OPEN`, and at least one each `IN_PROGRESS`, `CLOSED` with evidence, `REJECTED`, reopened, overdue, waiting for moderation, with a hidden text or file, without a unit, and followed by the second resident

**AC-04** (P1) (b: person) ← D-04, D-07

- Given (a) a running system whose certificate is not in the keychain; (b) a running system whose certificate is in the keychain; (c) a `start` that was killed with `SIGKILL` once after its containers were made and once while data was filled in; (d) a Docker that does not answer the command
- When `pnpm try:system remove` runs
- Then (a) and (c) end `TRY SYSTEM: REMOVED` with exit code 0; (b) removes everything else, ends `TRY SYSTEM: NOT CLEAN` with an exit code that is not 0 and prints the removal commands, and `remove` after them ends `REMOVED`; (d) ends `NOT CLEAN` with an exit code that is not 0; containers, volumes and programs that are not of this system are as before; after `REMOVED` there is no program of the system, none of its ports listens, `docker ps -a` and `docker volume ls` show no `msrp-bktest-try` name, `.cache/try` does not exist and no `MSRP try` certificate is in the keychain (checked by the command itself and once from outside)

**AC-05** (P2) ← D-11

- Given (a) a running system; (b) a running system of which one container is then stopped; (c) a `start` that is interrupted with Ctrl+C half way; (d) a port of the test stack in use, or another `msrp-bktest-*` container running; (e) a missing Kyiv map file
- When (a) `start` runs again; (b) `state` runs; (c) the interrupted `start` ends; (d), (e) `start` runs
- Then (a) `NOT STARTED`, and the first system still answers with the same password; (b) `state` names the part and ends `BROKEN`; (c) `NOT STARTED`, and nothing of the system is left; (d), (e) `NOT STARTED` with the reason, and no container is created; every exit code here is not 0; `pnpm test:speed` started beside a running system refuses and names it

**AC-06** (P2) ← NFR-01, NFR-02, NFR-03, CMP-03, D-05, D-06, D-08, D-09

- Given a running system
- When an agent goes through `tests/human/checklist.md` in an automated or headless browser as far as that is possible, uploads one HEIC and one JPEG fixture, and runs `pnpm try:system files`
- Then every account, complaint state and address that a step names exists; steps that need a person are marked; the checklist has the parts of `spec.md` 5.5 and the empty record form; `files` shows one line with `HEIC` and one with `JPEG`, each with size and location `present` or `absent`, and no coordinate or file name

## Non-functional

**AC-NFR-01** (P2) ← D-07, D-11

- Given a system that was started, used (a sign-in of staff with 2FA) and removed, with the output of all commands kept and a copy of its logs taken before `remove`
- When the outputs, the logs and the files tracked by git are searched for its password, 2FA keys, recovery codes and service tokens
- Then there are 0 finds; the private file had mode 0600 in a folder of mode 0700; a second system has another password; after `start` the signing key of the certificate authority is in no file

**AC-NFR-02** (P1) ← D-03, D-10

- Given a running system
- When its settings and listening ports are inspected and the guard tests run
- Then every database, broker, Redis, storage and mail setting that a program uses inside the Mac points to `127.0.0.1` and a port of this system; no setting comes from `.env`; no container and no front program listens on another address than `127.0.0.1` or `::1` (the seven back-end services are the known exception, `spec.md` 4.11); the guard refuses a development database address, a public address over `http`, and a public host name in a database setting
