# Technical analysis: stage1-human-check (slice 9e)

Date: 2026-12-28. Documents and code only: nothing was started, no test was run, `.env` was not read. The business analysis was not read.

Marks: **[code]** read in the repository, **[doc]** official documentation, named, **[assumed]** not proved, has to be tried first.

## Short answer

- **No existing command gives the person a suitable system.** The parts exist: a disposable system with the Kyiv map (`tests/perf`), a kept one with `start`/`stop`/`down` (`tools/backup test:stack`), and an https proxy (`tests/e2e/browsers`). They have to be joined.
- **Recommended:** one new command that builds its own system with **built** applications, and shows it over https. By default only this Mac can reach the https addresses. A separate, explicit switch opens four https ports to the phone for as long as it is needed.
- **iPhone:** local network and a throw-away certificate that the person trusts on the phone. **Android:** USB forwarding, without a certificate and without opening anything new.
- **Split it:** 9e-1 prepares the system and checklist, 9e-2 is the check by the person.
- **No product change is needed to start.** One existing weakness matters: all back-end services listen on all network interfaces, not only on this computer.

## 1. Inputs reviewed

- `docs/app-core/`: `SLICES.md` (9e), `REQUIREMENTS.md` (NFR-01 to NFR-03, CMP-03, AUTH-01, STF-04, STF-05), `TESTING.md`, `SPEED.md`; `docs/PROJECT-SPECIFICATION.md` (3.5, accessibility, 10.5, 11); `docs/specs/stage1-browsers/spec.md`; `reviews/human-review.stage1-media.md`.
- Code: `tests/api/stack`, `tests/e2e/browsers`, `tests/perf`, `tools/backup/test/support`, `tools/google-double`, `infra/`, start files of the services, gateway, cookies, media conversion, TOTP, shared UI, map, Vite configurations.
- `reviews/reconcile.stage1-check.md` is blocked for this agent. D-10 is used only as quoted in the task.
- One read-only look at the listening ports and installed programs of this Mac.

## 2. Requirement → implementation

| Requirement                   | What exists                                                            | Evidence                                           | Status for 9e                                      |
| ----------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------- |
| NFR-01                        | `uk` and `en`; the page language attribute follows the choice          | `packages/i18n/src/index.ts:43-46`                 | Built. Not heard with a screen reader              |
| NFR-02                        | From 360 px; stories and journeys at small sizes                       | spec 10.5                                          | Built. No real phone                               |
| NFR-03                        | Names, live regions, focus rules                                       | section 7                                          | Built. No real screen reader                       |
| CMP-03                        | HEIC, MOV, HEVC and HDR are converted                                  | `container-media-processor.ts`, `formats.ts`       | Built. Phone originals never tried                 |
| AUTH-01                       | Email and password; Google through a stand-in                          | `tools/google-double`                              | Email can be tried. Real Google is left out (D-10) |
| STF-04, STF-05                | TOTP with SHA-1, 6 digits, 30 s; QR code and typed key; recovery codes | `totp.ts`, `two-factor-screens.tsx`, `qr-code.tsx` | Built. No real authenticator app                   |
| A running system for a person | Only parts                                                             | section 5                                          | **Not implemented**                                |

## 3. How the person can reach the system

### 3.1 Safari and Firefox on the Mac

| Question                      | Answer                                                                                                                                                                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Safari on `http://localhost`  | Sign-in cannot work. **[doc]** MDN compatibility data for `Set-Cookie`: Safari does not send `Secure` cookies to `http://localhost`. **[code]** Every session cookie is `__Host-` and `Secure` (`packages/service-kit/src/cookies.ts`)                     |
| Firefox on `http://localhost` | Probably works. **[doc]** Mozilla bugs 1648993 and 1618113: since Firefox 75 localhost counts as secure for `Secure` cookies, on purpose. They say nothing about the `__Host-` prefix **[assumed]**. With https for both browsers this question disappears |
| Is Firefox there?             | It is not in `/Applications`. The person has to install it. The failure in 9d-2 was Playwright's own build                                                                                                                                                 |
| Four addresses                | Three applications and the storage. The storage gives the map, previews, videos and takes uploads directly from the browser. An https page may not use http storage, so it needs https too                                                                 |
| Certificate warning only      | Weak: a page opened past the warning can still fail silently on the storage address, which has no page to accept. Firefox keeps an exception for each port **[assumed]**. The person would report a "broken map" that is our set-up                        |
| Trusting a certificate        | Better. **The present certificate is not good enough:** `certificate.ts` sets no extended key usage. **[doc]** Apple 103769 requires `serverAuth` in it, SHA-2, RSA of at least 2048 bits, and the name in the alternative names                           |
| WebSocket of Vite             | The proxy already passes it on. With built files it is not needed                                                                                                                                                                                          |

### 3.2 What a phone changes

On a phone `localhost` is the phone itself. These values must then name the Mac:

- `CITIZEN_WEB_URL`, `SERVICE_PORTAL_URL`, `ADMIN_PANEL_URL`: links in emails;
- `ALLOWED_ORIGINS`: the gateway refuses changes from any other origin (`csrf.guard.ts`). `ADMIN_PANEL_URL` is added to the list by itself;
- `S3_PUBLIC_ENDPOINT`: upload and file links are **signed for this address**;
- `TILES_PUBLIC_URL`: read at each request (`cities.controller.ts`), so the map need not be imported again;
- `VITE_SERVICE_PORTAL_URL`: built into the admin panel;
- `GOOGLE_*`: leave out. Without a client ID Google is switched off and the button is hidden.

There must be **one set of addresses for the whole run**, set before the data is made: seeded emails keep the address of the moment they were sent. The Mac can open the same addresses.

**Plain http with the address of the Mac does not work at all.** **[doc]** MDN Secure Contexts: a network address over http is not a secure context. The cookies are refused, and `crypto.randomUUID()` in `report-draft.ts:8` is missing there, so the complaint form breaks.

**`__Host-` cookies** need https, path `/` and no domain (MDN). An address or a `.local` name is fine. Cookies do not separate ports, so portal and admin panel share the staff session, as today on localhost.

**Certificate for a phone:**

- iPhone: **[doc]** Apple 102390: install the profile, then switch on full trust in Settings > General > About > Certificate Trust Settings. Apple names only DNS names; an IP address in the certificate works in practice **[assumed]**. The `.local` name of the Mac survives a change of address, but Vite refuses unknown host names unless they are allowed (IP addresses are allowed by default, Vite docs).
- Android: **[doc]** Android "Network security configuration": apps for Android 7 and later do not trust certificates added by the user, unless the app opts in. Chrome does opt in, Firefox does not by default **[assumed]**.

**Safe form:** make a certificate authority for this one run, sign one server certificate and **delete the authority's key at once**. Then nobody can use the phone's trust to sign anything else. Validity: a few days. Only the public certificate goes to the phone, by AirDrop. The person removes the profile at the end; this is a step of the checklist.

### 3.3 Ways compared

| Way                                               | For             | Set-up for the person                          | Opened to the network                          | Verdict                                                                  |
| ------------------------------------------------- | --------------- | ---------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| A. https on this Mac only                         | Safari, Firefox | Trust one certificate, remove it later         | Nothing new                                    | **Use, default**                                                         |
| B. Local network with https                       | iPhone, Android | Install and trust the certificate on the phone | Three applications and the storage, over https | **Use for iPhone, only while needed**                                    |
| C. USB forwarding from Chrome                     | Android only    | Developer options and a cable                  | Nothing new                                    | **Use for Android**                                                      |
| D. iPhone hotspot, with the Mac as its only guest | iPhone          | As B, plus the hotspot                         | As B, but only to these two devices            | **Fallback** when the Wi-Fi is shared or separates devices **[assumed]** |
| E. Certificate warning on the phone, no trust     | both            | Least                                          | As B                                           | No: false failures                                                       |
| F. Tunnel through an outside service              | both            | Little                                         | The whole internet                             | No, unless the human decides it                                          |

For C: **[doc]** Chrome DevTools, "Access local servers": the traffic goes through the cable, and the phone opens `localhost` on the forwarded port. The addresses can then stay `localhost`. `adb` is not installed on this Mac; the page uses Chrome's own screen.

### 3.4 What is open to the network

- **Containers are not.** Database, broker, Redis, storage, scanner and email stub are bound to `127.0.0.1` [code].
- **The proxy is not.** It listens on `127.0.0.1` and `::1` only.
- **The back-end services are.** `app.listen(port)` has no host in all seven. **[doc]** Node `net`: without a host the server accepts connections on all addresses. The port list of today shows `node` on `*:` ports, which fits; I did not check which program it was. The specification says it too (line 698), so the task's "services listen on this computer only" is **not correct**.
- What this means:
  - Internal routes need a service token. In the disposable system the tokens are random. In the API test stack they are fixed texts in the repository (`api-tests-…`).
  - The gateway answers without the proxy, over plain http.
  - `TRUSTED_PROXY_HOPS=1` lets a caller invent an address and so avoid the limits per address.
- **Passwords:** the ready people of the disposable system all have one password that is in the repository. In phone mode it has to be random for each run.
- **Emails:** the stub shows sign-in and reset links of everybody. It stays on the Mac.

## 4. Built files or development server

**Built files are better for a person.**

- The development server reloads the page when an agent edits a file. A complaint draft lives only in the memory of the page (`report-draft.ts`), so it would be lost.
- It loads many single files, so a phone would feel slower than the product.
- Built files are what users get, and they were never tried by a person (spec 10.5).

It is possible without a product change **[code]**. `tests/perf/build-app.mjs` builds the resident application without `.env`, and `map-measure.mjs` serves it with `/api` passed on. The other two applications need the same. `vite preview` is an alternative: it takes over the proxy settings of the server (Vite docs, "Preview options"). To try first: that `VITE_*` values reach a build that uses no `.env`.

## 5. Which system and data

|                                | `env:start` | `tests/api/stack`                      | `tests/perf`                    | `test:stack --system`                           |
| ------------------------------ | ----------- | -------------------------------------- | ------------------------------- | ----------------------------------------------- |
| Separate from development data | **No**      | Own databases, but shared containers   | **Yes**                         | **Yes**                                         |
| Survives test runs of agents   | Yes         | **No: each run deletes its databases** | Yes                             | Yes                                             |
| Kyiv map                       | Yes         | No                                     | **Yes**, from `.cache/osm/kyiv` | No                                              |
| Stays up, stop and start       | Yes         | No                                     | No, removes itself              | **Yes**                                         |
| Addresses for browsers         | localhost   | localhost or https                     | None                            | localhost                                       |
| People and complaints          | None        | Made by tests                          | Yes, 100,000 by script          | Yes, but it ends as an **empty restore target** |

**Recommended base:** `SystemWorld` and `Scenario` of `tools/backup`, with the Kyiv steps of `SpeedSystem` and without the 100,000 complaints.

What stands in the way [code]:

1. `assertOwnTargets` refuses every `*_URL` and `*_ENDPOINT` that is not `127.0.0.1`. It protects the development data. It needs a narrow exception for the **public** addresses only, never for databases or the broker.
2. The proxy and the certificate know only `localhost`.
3. `test:speed` refuses to start while any `msrp-bktest-` container runs. While the person's system is up, that check cannot run.
4. The scanner of this system knows one test signature. For real phone files the normal signatures of the image are better.
5. The system lives in the temporary folder of the Mac. For several days it needs a folder of its own, for example under `.cache/`.
6. `downSystem` removes containers and volumes, but not services, proxy, certificate or folder. "Remove everything with one command" has to add these.

**People:** two residents and one account for each of the four staff roles. Real authenticator apps can take the key by QR code or typing: the format is the common one, and the label is `MSRP` with the email.

- Leave **at least one executor without 2FA**, so that the person does the first sign-in (STF-05).
- Give the keys of the others in a private file, for typing into the app.
- The phone cannot scan its own screen. Scan from the Mac, or copy the key on the phone; the page offers both.

**Complaints:** new, in progress, resolved with evidence, rejected, reopened, overdue, waiting for moderation, hidden text or file, without a unit, and one that can be followed. `Scenario` can already make most of them through the API. Overdue needs a deadline in the past, as described in the deadline test plan.

**Time and sleep:**

- It should be able to stay for several days, with stop and start.
- Sleep pauses it. Staff are signed out after 30 minutes without a request and after 12 hours in any case (`session-policy.ts`), so a slow walk with VoiceOver will meet this. It is correct behaviour and belongs in the checklist.
- After sleep the address of the Mac can change, and the clock of the Docker machine can be behind **[assumed]**. The command should check both and say so.
- A restart of the Mac stops everything. Database and files are in named volumes; broker and Redis are not, so signed-in people and waiting messages are lost.

## 6. Real phone files (CMP-03)

**Never tried with an original:** HEIC, HDR video, turned shots. The person's two files of 2026-12-25 did not look like originals. The two fixtures were made with tools (`services/media-service/test/fixtures/README.md`).

| Try, in this order                                               | Why                                                                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1. iPhone HEIC, upright and turned                               | Main format. Tiles and rotation                                                                    |
| 2. HDR video, upright (HEVC, on iPhone often Dolby Vision)       | Colours after conversion; only an artificial HLG file was tried                                    |
| 3. The largest photo the phone makes                             | The limit is 10 MB. If the phone turns HEIC into JPEG first, the file grows and can pass the limit |
| 4. A 4K video of 15 to 30 seconds                                | 100 MB is reached quickly in 4K. Is the message understandable?                                    |
| 5. Live Photo or Motion Photo, panorama, screenshot              | Extra data in the file; very wide pictures                                                         |
| 6. Slow motion, edited or shortened video                        | Frame rate and trim marks                                                                          |
| 7. A file from cloud storage; leaving the page during the upload | Empty or late files; interrupted upload                                                            |

ProRes, RAW and AVIF are not accepted. A clear refusal is the right result.

**The phone's file picker:** the field accepts several files, names HEIC and MOV explicitly and does not force the camera (`file-check.ts`). **[doc]** Apple 116944: shared media "might automatically be shared in a more compatible format, such as JPEG or H.264". Whether the iPhone sends the original HEIC here is **not known**. So the record must say what really arrived (format, codec, size), read from the technical data. Otherwise "HEIC works" could be claimed after a JPEG was sent. The original is deleted after processing, so this must be read before that or in the picker's options.

**Privacy:** phone originals carry a location and perhaps faces. Use photos made for this purpose. They stay in the disposable system, are removed with it, and never go into `reviews/`.

## 7. Screen reader

**What the code gives:** a title for each page; focus on the heading after a page change; status regions that exist before their text; errors tied to fields; dialogs that keep and return the focus; names for map, zoom buttons, QR code, videos and files; tabs with arrow keys.

**Riskiest places, in order for the person (first on the Mac, then 1 to 4 on the phone):**

1. **Finding an object without the map.** Search, result count, object window. The map itself cannot be read; search and lists replace it.
2. **Sending a complaint with a file.** File state changes are spoken; several at once may run together. Removing a file is not announced (known).
3. **Dialogs, on the phone above all.** Does VoiceOver stay inside, and does the focus return? The phone has no Escape key.
4. **Sign-in and 2FA setup.** Typed key, code field, ten recovery codes, copy message.
5. **Staff card.** Take, close with evidence, reject; conflict messages. After "Refresh" two parts run together (known).
6. **Moderation and the filters** of the staff list.
7. **Admin panel.** Dialogs for categories, departments, routes. "There are no missing routes." may stay silent (known).
8. **Language.** Is Ukrainian read by a Ukrainian voice, and does it change after switching to English?

The first two languages of the check: `uk` in full, `en` for places 1, 2 and 4.

Safari on the Mac reaches links and buttons with Option+Tab by default (spec 10.5). The checklist must say so, or a false defect comes back. An old phone can fail for another reason: `page.tsx` uses `navigator.userActivation`, available in all browsers only since November 2023 (MDN). Ask for the system version first.

## 8. Conflicts and gaps

| No  | Severity | Finding                                                                                                                                           |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-1 | High     | There is no system that a person can use: section 5. The preparation is real work, not a document                                                 |
| T-2 | High     | "Services listen on this computer only" is wrong (3.4). It matters as soon as a phone joins the same network                                      |
| T-3 | High     | The API test stack must not be used: a test run of an agent would delete the person's work                                                        |
| T-4 | High     | The guard `assertOwnTargets` forbids the addresses a phone needs. A careless exception could let a tool reach development data                    |
| T-5 | Medium   | The certificate lacks what Apple requires, and names only `localhost`                                                                             |
| T-6 | Medium   | Email links on the phone: the stub stays on the Mac, so a link has to be sent to the phone by hand. The phone check therefore uses ready accounts |
| T-7 | Medium   | "HEIC works" can be claimed wrongly when the phone converts the file first                                                                        |
| T-8 | Medium   | 9e does not say what happens with defects that are found. Without a limit the slice does not end                                                  |
| T-9 | Low      | "Phone" and the authenticator app are not named: iPhone or Android decides the way                                                                |

## 9. Specification and code

| Place                                    | Statement                                                                   | Finding                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `PROJECT-SPECIFICATION.md:698`           | Services listen on all interfaces                                           | Correct. Rely on it, not on the task text                                                              |
| `docs/specs/stage1-browsers/spec.md:155` | The proxy is limited to this computer because the test passwords are public | True for the proxy, incomplete as protection: the gateway and the services behind it listen everywhere |
| `PROJECT-SPECIFICATION.md` 3.5, 10.5, 11 | No real phone, Safari, Firefox, screen reader, authenticator app            | Correct. To be updated after 9e-2, only for what was really tried                                      |

No other drift was found in this area.

## 10. Regression risks

- `tests/e2e/browsers` (proxy, certificate) is used by `pnpm test:webkit`. Its rule "loopback only" has a test and must stay the default.
- `tools/backup/test/support` is used by the backup tests and `test:speed`. Changes there touch both.
- `tests/api/stack/env.ts` does not need to change.
- Another disposable system uses memory beside test runs of agents. Results of `test:speed` do not count while it is up.
- Opening ports can bring up the macOS question about incoming connections **[assumed]**.

## 11. Product change, tier and split

- **Product change:** none is needed. An optional one is a setting for the listen address in the seven services (question 4).
- **Shared package:** none in `packages/*`. Repairs found in 9e-2 may touch `packages/ui`; then ask first, as in 9d-2.
- **Two slices:**

| Slice                      | Content                                                                                                       | Tier                                              | Size             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------- |
| 9e-1 `stage1-human-system` | Start, stop, status and remove commands; built applications; https; phone mode; people, complaints, checklist | Standard, with a security look at phone mode      | About 9 criteria |
| 9e-2 `stage1-human-check`  | The person goes through the checklist, an agent records the answers                                           | Documents only; repairs go through the usual gate | About 7 criteria |

Criteria to expect for 9e-1: one command starts and names all addresses; a complete removal, also after an interruption; development data unchanged; Mac only by default; phone mode opens exactly four new ports and closes them; Safari signs in, shows the map, uploads and plays a video; every role and complaint state exists; stop and start keep the data; an agent has walked the whole checklist once in advance.

**Order for 9e-1:** first try the certificate in real Safari and on the phone with a plain test page, before anything is built on it.

## 12. Questions for the human

1. **Which phone do you have, and which system version?** Recommended: name it now. An iPhone needs the Wi-Fi way with a certificate; an Android phone needs only a cable.
2. **May the phone reach the test system over your home Wi-Fi for the time of the check?** Recommended: yes, only at home, only while you test, with random passwords. Never on a public or office network. The alternative is the phone's own hotspot. Without either, an iPhone cannot be checked.
3. **May we ask you to trust a throw-away certificate on the Mac and the phone, and to remove it afterwards?** Recommended: yes. Its signing key is deleted at once, so nobody can misuse it. Without it you see warnings, and map or upload can fail for no real reason.
4. **The services can already be reached by other devices in the same network. Change this now?** Recommended: not in 9e. The test system has random keys, and the change touches all seven services. Decide it in 9f, before launch. If you want phone tests on networks you do not trust, it has to come first.
5. **Shall we split 9e into "prepare the system" and "you try it"?** Recommended: yes. You then get a system that was already tried, and your time is not spent on our set-up faults.
6. **Shall you test the built applications instead of the development version?** Recommended: yes. That is what users get, and work of the agents cannot reload your page.
7. **What do we do with what you find?** Recommended: repair at once only what stops you or gives a wrong result, at most five such repairs, then one short recheck. Everything else goes to a list.
8. **Will you install Firefox and an authenticator app yourself?** Recommended: yes, both from the official source, any common authenticator app. Agents do not install programs on your devices.
9. **May we use your real phone photos and videos?** Recommended: only ones made for this check, without people. They stay on this Mac and are deleted with the system.

## 13. Not inspected

How Safari, Firefox and phones really behave; the state of the macOS firewall and the Wi-Fi; memory use of a second system beside test runs; every screen for screen readers (only the shared parts and the riskiest places); help articles; the reconciliation documents.

## 14. Verdict

**MINOR QUESTIONS.** Nothing blocks the work. Questions 1 to 3 decide the way to the phone, question 5 the plan. The Mac part of 9e-1 can start without the answers to 1 and 2.
