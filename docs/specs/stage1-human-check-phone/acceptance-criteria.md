# Acceptance criteria: stage1-human-check-phone (slice 9e-1b)

From the draft in `docs/specs/stage1-human-check-system/phone-later.md`, whose AC-07 is split into AC-01 to AC-04 so that each can be judged alone. AC-08 is AC-05 here. The Android part is dropped: the phone is an iPhone 15 Pro Max.

"The four ports" are residents' application, staff portal, admin panel and storage.

**AC-01** (P1) ← NFR-02, D-03, D-10

- Given a running system on a network where the Mac has a private IPv4 address
- When `pnpm try:system phone on` runs and the listening ports are compared with those before
- Then exactly four ports are new on that one address, and none on `0.0.0.0`, `::`, a VPN or a Docker address; it prints `https://<mac-name>.local:<port>` addresses, the time when the mode ends, the path of the public certificate and that the back-end services can be reached from the network too; over the printed addresses the three applications open, a sign-in works, the map tiles and a signed file link answer, all without a certificate error for a client that trusts only this certificate; the last line is `TRY SYSTEM: PHONE ON`, exit code 0

**AC-02** (P1) ← D-03, D-10, NFR-07

- Given phone mode on
- When the Mac's network address is asked
- Then the mailbox, databases, broker, Redis, scanner, the storage's own port and the Google stand-in do not answer there; on the storage port only the three buckets of the system are passed on and `/minio/` is refused; the applications offer no Google button; a file outside a build is refused as in 9e-1

**AC-03** (P1) ← D-03

- Given phone mode on
- When (a) `phone off` runs, (b) `remove` runs, (c) one hour has passed since `phone on` (tried with a shorter time), (d) the Mac's address changes (tried with a stand-in for the list of addresses)
- Then each time none of the four ports listens on the network address any more; after (a) the addresses are `localhost` again, a sign-in and a file link work there, and the last line is `TRY SYSTEM: PHONE OFF`; after (b) the result is that of 9e-1; after (c) and (d) nothing but `phone on` opens them again, also not `state`

**AC-04** (P2) ← D-03, D-11

- Given (a) no system; (b) a system that is not `RUNNING`; (c) no default network with a private IPv4 address, or only a VPN; (d) phone mode already on; (e) an error half way
- When `phone on` runs
- Then (a) to (c) are refused with the reason and an exit code that is not 0, and open nothing; (d) starts the hour anew and opens nothing more; (e) closes what it opened and says so

**AC-05** (P2) (person) ← NFR-02, CMP-03, D-03, D-04

- Given phone mode on, at home, and the certificate installed and fully trusted on the iPhone
- When the person opens the residents' application and the staff portal in Safari on the iPhone, signs in as resident and as executor, opens the map and sends a complaint with a photo taken on the spot; then `phone off` runs; then the person removes the certificate
- Then no certificate warning appears while it is trusted, the sign-in holds after a reload, the map is drawn and moves with the fingers, and the photo is uploaded and shown; after `phone off` the addresses do not open on the iPhone; the certificate is gone from the iPhone's settings

**AC-06** (P2) ← NFR-02

- Given the checklist `tests/human/checklist.md`
- When its part F is walked in a headless browser with a phone's size against a system in phone mode
- Then every account, complaint and page that it names exists; it says how to install, trust and remove the certificate on an iPhone, that this is done only at home, what stays reachable in the network, and which steps only the person can do; the record form has the same steps; `state` shows the mode and the minutes that are left

**AC-NFR-01** (P1) ← NFR-07, D-04

- Given a system made for the check, before, during and after phone mode
- When output, logs, tracked files, the certificate and the settings of the programs are searched
- Then no password, key, token or code is in the output, the logs or tracked files; the output of the phone command is the only place outside `.cache/try` with the Mac's name and address, and neither is in a file of the repository; the guard lets the `.local` name of this Mac through only for the public addresses, with `https` and a port of this system, and still refuses it for databases, broker, Redis and inner addresses

Counts: P1 4, P2 3. Person: AC-05.
