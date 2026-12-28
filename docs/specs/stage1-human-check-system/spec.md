# Specification: stage1-human-check-system (slice 9e-1)

Date: 2026-12-28, code at `2ee0220`. Tier: Standard, with a security pass on the phone mode.

Sources: `reviews/reconcile.stage1-human-check.md` (H-1 to H-10 and the defaults), `reviews/ba-technical.stage1-human-check.md` (BT), `reviews/ba-business.stage1-human-check.md` (BA), the code of `tools/backup/test/support`, `tests/perf`, `tests/e2e/browsers`, `tools/google-double`. Nothing was started and no test was run for this document.

## 1. Goal and user value

The product owner can try the built product by hand in real Safari and Firefox on this Mac, and on a phone, without touching development data. One command makes a disposable system with invented people and complaints, one command removes it, and a checklist says what to try and how the answers are written down.

## 2. Scope

**In scope**

- The command `pnpm try:system` with `start`, `state`, `files`, `remove`, and `phone on` / `phone off`.
- Built applications, `https` with a certificate for one system, invented data, a checklist and an empty record form for 9e-2.
- The changes of test tooling that this needs.

**Out of scope**

- Any change of product code, contract, permission, cookie or migration. Any change in `packages/*`.
- The check by the person itself and the repair of what it finds (9e-2).
- Stopping the back-end services from listening on the network (D-10). Real Google sign-in. Real virus signatures, real mail programs, a tunnel to the internet.
- A command that stops the system and keeps its data, and a restart after a reboot.

### 2.1 The phone part is separate

**Not built in this slice.** No phone was named, so AC-07 to AC-09 were taken out before the approval (2026-12-28). Sections 4.9 and 4.10, `phone on` / `off` and every other mention of a phone are a draft for a later small step (`phone-later.md`).

The phone's model is not known yet (O-1). There are three parts, so that the unneeded ones can be struck **before the criteria are locked**:

| Part               | Criteria                             | Built when                                                                 |
| ------------------ | ------------------------------------ | -------------------------------------------------------------------------- |
| Mac alone          | AC-01 to AC-06, AC-NFR-01, AC-NFR-02 | Always                                                                     |
| iPhone, home Wi-Fi | AC-07, AC-08                         | The phone is an iPhone. Otherwise strike; `phone on` / `off` are not built |
| Android, cable     | AC-09                                | The phone runs Android. Otherwise strike                                   |

No Mac criterion depends on a phone part.

## 3. Decisions

| ID   | Source   | Decision                                                                                                                                                                                                                      |
| ---- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | H-1      | The phone and its system version are **not named yet**                                                                                                                                                                        |
| D-02 | H-2      | Two slices: 9e-1 prepares (this one), 9e-2 the person tries it                                                                                                                                                                |
| D-03 | H-3      | An iPhone may reach the disposable system over the home Wi-Fi while testing, at home only. Android: by cable                                                                                                                  |
| D-04 | H-4      | The person trusts a throw-away certificate on the Mac and the phone and removes it afterwards                                                                                                                                 |
| D-05 | H-5      | The person does the screen reader part with a guide; a daily user does it before launch                                                                                                                                       |
| D-06 | H-6      | Ukrainian screens and emails are read now, help before launch; wrong texts are corrected after one approved list. **Who reads is not named**                                                                                  |
| D-07 | H-7      | Own photos and videos from the phone: made for this, no people, no home; deleted with the system                                                                                                                              |
| D-08 | H-8      | Findings: repair what stops the person or gives a wrong result, at most five, one recheck; the rest to the backlog                                                                                                            |
| D-09 | H-9      | 9e may be accepted without the phone's browser or the Ukrainian reading, with a written exception "before the first resident". Not without the rest                                                                           |
| D-10 | H-10     | Stopping other devices from reaching the services on this computer is decided in 9f, before launch                                                                                                                            |
| D-11 | Defaults | The built applications, not the development server. The person installs Firefox and an authenticator app from the official sources. No test run while the person works. Tier Standard, with a security pass on the phone mode |

## 4. Functional behavior

### 4.1 Commands

There is one system at a time. Its containers are named `msrp-bktest-try-*`; its files are in `.cache/try/` (ignored by git, mode 0700). Its programs run on their own: closing the terminal or the agent session does not stop them. An unknown argument is refused and changes nothing.

| Command     | Does                                                                                       | Last line and exit code                                                          |
| ----------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `start`     | Checks, builds, starts and fills the system                                                | `TRY SYSTEM: RUNNING`, 0; `TRY SYSTEM: NOT STARTED`, not 0                       |
| `state`     | Asks every part (also one signed storage request) and shows the addresses. Changes nothing | `TRY SYSTEM: RUNNING`, 0; `TRY SYSTEM: BROKEN` or `TRY SYSTEM: NOT THERE`, not 0 |
| `files`     | Lists the originals that browsers have uploaded                                            | exit code 0                                                                      |
| `remove`    | Removes the system and checks that nothing is left. With no system it only checks          | `TRY SYSTEM: REMOVED`, 0; `TRY SYSTEM: NOT CLEAN`, not 0                         |
| `phone on`  | iPhone: opens the four addresses to the home network                                       | the new addresses, 0; a refusal, not 0                                           |
| `phone off` | Closes them and goes back to `localhost`                                                   | exit code 0                                                                      |

`start` prints: the three application addresses; the address of the test mailbox; the path of the private file with people and passwords; the path of the public certificate and how to trust and remove it; the ports to forward for an Android phone (if that part is built). **It prints no password, key, token or code.** `start` also writes the commit, whether the tree had changes, and the time of the build into the head of the record form. `state` prints the same, plus: phone mode on or off, each part that does not answer, and a warning if a test run is going on.

### 4.2 What `start` checks first

It starts nothing and says what to do when: Docker does not run; an image is missing (`pnpm infra:up` once; nothing is pulled); a Kyiv map file is missing in `.cache/osm/kyiv` (nothing is downloaded); `openssl` is missing; Docker has less than 5 GB free; another `msrp-bktest-*` system is running; a port of the API or browser test stack is in use (a test run is going on).

### 4.3 Errors, interruption, second start, sleep

- **Error or Ctrl+C during `start`:** everything made so far is removed. The output says why, or that it was interrupted, and ends `NOT STARTED`.
- **Killed without a chance to clean up:** the next `start` refuses and names `remove`. `remove` finds everything by the names, also without the files.
- **`start` while a system exists:** refused; the running system is not changed.
- **Sleep:** the system stays. Staff are signed out after 30 minutes without a request and after 12 hours (product behaviour; the checklist says so).
- **Restart of the Mac or of Docker:** `state` says `BROKEN`. Run `remove`, then `start`: new data, passwords and certificate. There is no repair.

### 4.4 Running beside other things

- `pnpm test:speed` already refuses while any `msrp-bktest-*` container runs, and names it.
- `pnpm test:api`, `test:e2e`, `test:webkit` and the integration tests do not delete the data of this system, but slow the machine. Nothing stops them from starting. The checklist says that no test run takes place while the person works, and `state` warns.
- `pnpm dev` may run beside it.

### 4.5 Addresses and certificate

- Everything that a browser or a phone opens is `https`: citizen web, portal, admin panel, storage (uploads, files, map tiles), links in emails, and the Google stand-in (Mac and cable only). The test mailbox is the exception: `http` on `127.0.0.1`, for the Mac alone.
- There is one set of addresses at a time, at first on `localhost`. Emails made by the seeding already carry it.
- `start` makes a certificate authority for this system, signs **one** server certificate and **deletes the authority's key at once**. The server certificate has the names `localhost`, `127.0.0.1`, `::1` and the Mac's `.local` name, `serverAuth`, SHA-256, RSA 2048, and is valid for 7 days (BT: Apple 103769). The authority is named `MSRP try <random>`.
- **The person** trusts it: by the printed `security add-trusted-cert` command (macOS asks for the password) or in Keychain Access. No program and no agent changes trust settings.
- Firefox is expected to use the certificates of macOS; if not, it is imported in its settings (to be tried, section 5.8).
- **Without trust** every page shows a warning, and map and upload may fail silently. The checklist says: do not continue past a warning.
- Emails are read on the Mac, in the mailbox page. They do not leave the computer.

### 4.6 Data

- The Kyiv map, published. Limits, job times and session times as `.env.example` gives them for a real system.
- **One random password** per system, at least 16 characters, for all accounts.
- Accounts: two residents (one without complaints); one executor, one controller, one portal admin and the platform admin with 2FA already set up, their keys in the private file for typing into an authenticator app; **one more executor without 2FA**, so that the person does the first sign-in and scans the code; one spare resident and one spare executor, in case a limit blocks an account.
- Complaints, all invented, in one district that the executor's unit serves: at least 5 `OPEN`, and at least one each `IN_PROGRESS`, `CLOSED` with evidence, `REJECTED`, reopened, overdue (priority), waiting for moderation, with a hidden text or file, without a unit; one of them followed by the second resident.
- The private file `.cache/try/people.md` (mode 0600) has the addresses of the accounts, the password, the 2FA keys, and the district and category to use. Agents do not open the file of the system that the person uses. For the checks of this slice, scripts read the file of a system made for the check, and print only whether a step passed.

### 4.7 What `files` shows

The system keeps a copy of each uploaded original until `remove` (the product deletes it after processing). `files` prints one line per original: time, format decided by content (`HEIC`, `JPEG`, `PNG`, `WEBP`, `MP4`, `WEBM`), for video the codec and whether it is HDR, size, and whether it holds a location (`present` / `absent`). It never prints a coordinate, a file name or a picture.

### 4.8 What `remove` leaves

Nothing that the tool made: no program, no listening port, no container or volume of its name, no container of the media or map tools that uses its folder, no `.cache/try/`, no certificate of that name in the keychain. It checks each and lists what is left. Containers and volumes are taken by the exact names of this system, never by the shared prefix `msrp-bktest-`; a program is ended only if it carries the mark of this system, because a process number can be used again. If Docker does not answer, the result is `NOT CLEAN`.

If the certificate is still in the keychain, the rest is removed, the last line is `NOT CLEAN`, the commands to remove the certificate are printed and the public certificate file is kept for them. A second `remove` then ends `REMOVED`.

It cannot reach, and lists as reminders: the profile on the phone, a certificate imported into Firefox, the entries in the authenticator app, photos copied to the Mac, browser data.

It leaves the Docker images and `.cache/osm` (the map download, and the tile build folder that every import of Kyiv rewrites, as `test:speed` does). These are not data.

### 4.9 Phone part, iPhone (strike if not needed)

- `phone on` needs a running system and a default network with a private IPv4 address (not a VPN, not a public address); otherwise it is refused. It cannot know whether the network is at home: that is the person's promise (D-03).
- It switches all addresses to `https://<mac-name>.local:<port>`, restarts the services, and listens on the home network address for **four ports only**: citizen web, portal, admin panel, storage. The Mac uses the same addresses; sign in again. Google sign-in is off in this mode.
- On storage, only the three buckets of the system are passed on; every other path, also the storage administration, is refused (in every mode).
- `phone off` closes the four ports and restores `localhost`. `remove` closes them too. **Phone mode ends by itself** one hour after it was switched on, and when the Mac's address changes: the four ports close, the addresses stay as they are until `phone off` or `phone on`. It is never switched on again by itself. `state` shows the mode and the time left.
- The phone installs only the public certificate (AirDrop), switches on full trust, and removes the profile at the end. It does not reach the mailbox: the phone steps use ready accounts.
- macOS may ask whether to accept incoming connections; the person answers.

### 4.10 Phone part, Android (strike if not needed)

No new command, and nothing is opened to the network. The addresses stay `localhost`. The person connects the cable, forwards the printed ports (applications, storage, Google stand-in) from Chrome on the Mac (`chrome://inspect`), and installs the public certificate on the phone. Chrome on the phone only. The mailbox is not forwarded.

BT names this way without a certificate. That needs a second, `http` set of addresses; one set is smaller, and D-04 covers the certificate.

### 4.11 What is open anyway (D-10)

`phone on` and the checklist say this too. With or without phone mode, the seven back-end services of this system, and of the development system, listen on all network interfaces over plain `http`. A device in the same network can call the gateway directly and can give a false client address there. The keys, tokens and passwords of this system are random, and its data is invented except the photos of D-07. Databases, broker, Redis, storage, scanner, mailbox and the Google stand-in listen on `127.0.0.1` only. The virus scanner knows only the test signature.

## 5. Technical design

### 5.1 Parts

A new private test workspace `tests/human` (no new dependency), with the script `try:system` in the root `package.json`. It joins existing parts:

| Need                                     | From                                                                                                                                   |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Containers, services, people, complaints | `SystemWorld`, `Scenario`, `People` of `tools/backup/test/support`                                                                     |
| Kyiv import, checks before start         | as `tests/perf/speed` (`system.ts`, `checks.ts`)                                                                                       |
| Built applications                       | `vite build` with `envDir: false`, for all three, into `.cache/try/build`; the admin panel gets the portal address of the current mode |
| `https`                                  | `startProxy` of `tests/e2e/browsers`, with a new certificate maker                                                                     |
| Google stand-in                          | `tools/google-double`; `identity-service` gets `NODE_EXTRA_CA_CERTS`                                                                   |

One small front program serves the built files (with the SPA fallback), passes `/api` to the gateway and passes storage requests on. It listens on `127.0.0.1` behind the proxy, and replaces any `X-Forwarded-For` of the browser. `vite preview` is not used: its `/api` target can come from `.env`.

### 5.2 Changes of shared test support

Each has a default that keeps today's behaviour:

- `SystemWorld`: a folder of the caller instead of the system's temporary folder.
- `People`: the password of the run; a staff account without 2FA.
- `startProxy`: the hosts to listen on, default loopback only (its test stays).
- `assertOwnTargets`: the exception of 5.3.
- Storage of this system only: versioning on the uploads bucket, so that `files` can read originals.

The services run as detached programs started from source, as `startServices` does; `.env` is not loaded.

### 5.3 The exception to `assertOwnTargets`

Every program gets its settings through the guard, also the detached ones. The guard takes an optional list of public host names (`localhost`, the own `.local` name). Only for `S3_PUBLIC_ENDPOINT`, `TILES_PUBLIC_URL`, `CITIZEN_WEB_URL`, `SERVICE_PORTAL_URL`, `ADMIN_PANEL_URL`, `VITE_SERVICE_PORTAL_URL`, `GOOGLE_ISSUER` and `GOOGLE_CALLBACK_URL` may the host be in that list, with `https` and a port of this run that is not a shared one. Every other address keeps today's rule. Without the list nothing changes.

### 5.4 Data model, contracts, migration

None. Overdue complaints are made by moving the deadline in the disposable database; no status and no log entry is written directly.

### 5.5 Checklist and record (for 9e-2)

- `tests/human/checklist.md`: the steps, in the form `No | Device | Do | Expected | Failed when`, after BA section 4: start and trust; authenticator; phone files; Safari; Firefox; screen reader (D-05); phone (iPhone and Android variants); Ukrainian screens and emails; removal. It names the accounts by role (never a password), the known differences (Option+Tab in Safari, sign-out after 30 minutes, the known remarks W-9 and W-11 and the known screen reader remarks), how to copy originals from the phone without conversion, and the rule of no test run.
- `reviews/human-check.stage1-human-check.md`: made from the form in the checklist. Head: date, device model, versions of macOS, Safari, Firefox, phone system, app name. Per step: `as expected` / `different` / `not done`, one sentence. Files: a table `what was sent | copied original or picked on the phone | format | codec, HDR | size | location`, filled from `files`. An agent writes the person's answers and fills in none itself.
- **Never in the record:** names, the name of the Mac or of a network, passwords, keys, codes, code pictures, links from emails, coordinates, photos. Screenshots only of a failed step, not committed.

### 5.6 Order of work

First the certificate alone: two pages on two `https` ports, one sets a `Secure` `__Host-` cookie and reads from the other. **The person** trusts the certificate and opens the pages in real Safari and in Firefox (and on the phone, if a phone part is built). What depends on the certificate is built only then; the guard, `remove`, `state`, the checks before the start and `files` may be built meanwhile. A failure here goes back to the human. The result is written in the pipeline record.

### 5.7 Checks of the change

The changed support is used by the backup tests, `test:speed` and `test:webkit`: their affected tests run again, after any other test run has ended.

### 5.8 Not proved yet

That Firefox uses the certificate of macOS; that Safari and the iPhone accept the certificate; that the Mac reaches its own `.local` name on the listening addresses; that an Android phone trusts the certificate over the cable. Step 5.6 tries these.

## 6. Non-functional requirements

| Kind                 | Target                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Security: secrets    | The password, 2FA keys and tokens appear in 0 lines of output, logs or tracked files (AC-NFR-01)                                                |
| Security: isolation  | 0 addresses of development or test stacks in any setting; 0 ports of containers or front programs on the network outside phone mode (AC-NFR-02) |
| Security: phone mode | Exactly 4 ports added on the network, 0 after `phone off` (AC-07)                                                                               |
| Reliability          | 0 programs, containers, volumes, ports or files of the tool after `remove` (AC-04)                                                              |

No time or speed target.

## 7. Open items

| ID  | Open                                                  | Effect                                                                                              |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| O-1 | The phone's model and system version (H-1): not named | The phone part is left out here and can follow as a small step of its own, or before launch         |
| O-2 | Who reads the Ukrainian texts (H-6)                   | No criterion of this slice depends on it; the checklist part is written either way. Needed for 9e-2 |

No product change and no shared package is needed.

## 8. As built

Accepted by the human on 2026-12-28. As specified, with these differences:

- `identity-service` runs from its `src/main.dev.ts`. Its usual program refuses every sign-in service but the real Google. No product code changed.
- The server certificate has `localhost`, `127.0.0.1` and `::1`, not the `.local` name of the Mac (4.5): only the phone would need it (S-1).
- `startProxy` has no `hosts` parameter; the phone part was cancelled (slice 9e-1b).
- `remove` waits for a map tool that outlives its import, and names it if it does not end. It does not remove it, because it may belong to another import.
- A failed Docker call of the shared test support no longer repeats the command, which held passwords.
- Tried with macOS 27.3, Safari 27.3, Firefox 162.0.2 and Google Authenticator.
