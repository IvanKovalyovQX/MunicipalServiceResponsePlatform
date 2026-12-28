# The phone part, taken out of slice 9e-1

No phone was named before the approval on 2026-12-28 (O-1). This is a draft for a later small step, not approved. Behaviour: `spec.md` 4.9 and 4.10; risks: `risk.md`.

## iPhone over home Wi-Fi

**AC-07** (P1) ← D-03, D-10

- Given a running system on a home network with a private IPv4 address
- When `pnpm try:system phone on` runs, the listening ports are compared with those before, and then `phone off` runs
- Then `on` prints `https://<mac-name>.local:<port>` addresses and adds exactly 4 ports on the network address (citizen web, portal, admin panel, storage); over that address the mailbox, databases, broker, Redis and Google stand-in do not answer, the storage path `/minio/` is refused, and no Google button is shown; `off` leaves 0 of the 4 ports and the addresses are `localhost` again; without a private default network `on` is refused with an exit code that is not 0 and opens nothing; `remove` during phone mode also closes the ports; without `phone off` the 4 ports close by themselves one hour after `on` (tried with a shorter time) and when the Mac's network address changes, and nothing but `phone on` opens them again

**AC-08** (P2) (person) ← NFR-02, D-03, D-04

- Given phone mode on, and the certificate installed and fully trusted on the iPhone
- When the person opens the citizen web and the portal, signs in as resident and as executor, opens the map and sends a complaint with a photo taken on the spot
- Then no certificate warning appears, sign-in holds, the map is drawn and the file is uploaded; after the profile is removed the phone shows a warning for the same address

## Android by cable

**AC-09** (P2) (person) ← NFR-02, D-03, D-04

- Given a running system, the Android phone connected by cable, the printed ports forwarded from Chrome on the Mac, and the certificate installed on the phone
- When the person opens the printed citizen web and portal addresses in Chrome on the phone, signs in as resident and as executor, opens the map and sends a complaint with a photo
- Then no certificate warning appears, sign-in holds, the map is drawn and the file is uploaded; no port of the system was opened on the network
