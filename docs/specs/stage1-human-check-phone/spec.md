# Specification: stage1-human-check-phone (slice 9e-1b)

**Goal.** The system of 9e-1 can be opened to the person's iPhone in the home Wi-Fi, for one hour at a time, and closed again.

Analysis, decisions (H-1, H-3, H-4, H-10) and reasons: `reviews/reconcile.stage1-human-check.md` and `docs/specs/stage1-human-check-system/spec.md` 4.5, 4.9 and 4.11. This file holds only what is new.

**Tier:** Standard, with a mandatory security pass: the tool opens ports to a network. No product code, no rule of sign-in, no migration, no contract. If one of them has to change: stop and ask.

## Behaviour

- `pnpm try:system phone on | phone off`. Every other argument is refused.
- **`phone on`** needs a `RUNNING` system and a default network with a private IPv4 address (10/8, 172.16/12, 192.168/16) that is not a VPN's. It switches all addresses to `https://<mac-name>.local:<port>`, restarts the services with them and opens the four ports on that address. The Mac uses the same addresses; everybody signs in again. Google sign-in is off. It cannot know whether the network is the home one: that is the person's promise.
- **It ends** with `phone off`, with `remove`, after one hour, and when the Mac no longer has the address. In the last two cases only the ports close; `state` says so, and `phone off` brings `localhost` back.
- An error half way goes back to `localhost`; if that fails too, the verdict is `BROKEN` and `remove` is named.
- macOS may ask whether to accept connections. The person answers.
- The iPhone gets only the public certificate, by AirDrop. Emails are read on the Mac.

## Technical design

- `certificate.ts`: the server certificate also has the Mac's `.local` name (S-1 of the backlog of 9e-1).
- `tests/e2e/browsers/proxy.ts`: a route may name further addresses to listen on. Without it nothing changes: loopback only, and the existing test stays.
- `front.ts` stays one program. The process itself holds the end of the hour and looks every 10 seconds whether the address is still there. A second program that must not fail would be weaker.
- The builds: the residents' application and the portal use relative addresses. The link of the admin panel to the portal is built in and stays `localhost` in phone mode; it is said in the checklist.
- The notes hold the mode, the end and the name; they lie in the private folder.
- Guard: the `.local` name goes into the list of public hosts of 9e-1. The rule itself does not change.

## Not in this slice

Android; the phone steps of 9e-2 beyond AC-05; services that listen on all addresses (H-10, 9f); the minors of 9e-1 other than S-1.

## As built

Filled in at Stage 9.
