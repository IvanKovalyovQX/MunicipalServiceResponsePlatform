# Reconciliation: stage1-human-check (slice 9e)

Sources: `ba-business.stage1-human-check.md`, `ba-technical.stage1-human-check.md` (both: minor questions), written independently on 2026-12-28.

## Agreed

- One person tries it; agents prepare the system, the data and a checklist, and record the answers. No planned product change, no shared package.
- No existing command gives a suitable system. The test stack loses its data with every test run; the development system keeps complaints that cannot be deleted. A disposable one with its own command is needed.
- Safari needs `https`. Firefox is not installed. Services answer the phone only after a change of the set-up.
- Agents do not open the person's photos; no codes, keys or QR pictures in the record.
- Real Google sign-in stays put off (D-10 of the stage check): AUTH-01 needs an exception in 9f.

## Only one of them

- Business: the screen reader is needed by P1 criteria of several slices, not only 6b. Times: about 70 min, 45 min and 95 min (estimates).
- Technical: seven services listen on every network interface of this computer (`app.listen(port)`); the certificate of 9d-2 does not meet Apple's rules and has to be tried in real Safari first; a phone may send JPEG instead of HEIC, so the record says what arrived.

## Contradictions

None. Business would put the phone's browser off if its preparation is large; technical describes a small way. Settled with H-2 and H-3.

## Decisions

| ID   | Question                                                                     | Recommended                                                                                              | Human                                                            |
| ---- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| H-1  | Which phone and system version                                               | to be named                                                                                              | iPhone 15 Pro Max (named after the approval of 9e-1; latest iOS) |
| H-2  | Split into 9e-1 (prepare) and 9e-2 (try)                                     | yes                                                                                                      | as recommended                                                   |
| H-3  | iPhone: may it reach the disposable system over the home Wi-Fi while testing | yes, at home only; Android: by cable                                                                     | as recommended                                                   |
| H-4  | Trust a throw-away certificate on Mac and phone, remove it afterwards        | yes                                                                                                      | as recommended                                                   |
| H-5  | The person does the screen reader part with a guide                          | yes, and a daily user before launch                                                                      | as recommended                                                   |
| H-6  | Who reads the Ukrainian texts; may wrong ones be corrected                   | screens and emails now, help before launch; wrong ones after one approved list                           | as recommended; the human reads them                             |
| H-7  | Own photos and videos from the phone                                         | yes, made for this, no people, no home; deleted with the system                                          | as recommended                                                   |
| H-8  | What happens with findings                                                   | repair what stops the person or gives a wrong result, at most five, one recheck; the rest to the backlog | as recommended                                                   |
| H-9  | Accept 9e without the phone's browser or the Ukrainian reading               | yes, with a written exception "before the first resident"; not without the rest                          | as recommended                                                   |
| H-10 | Stop other devices from reaching the services on this computer               | decide in 9f, before launch                                                                              | as recommended                                                   |

**Defaults:** the built applications, not the development server; the person installs Firefox and an authenticator app from the official sources; no test run while the person works; tier Standard, with a security pass on the phone mode.

Answered by the human on 2026-12-28: "agree" to the recommendations and defaults. The phone (H-1) and the reader (H-6) were not named; asked again. Until then the part for the Mac is prepared and the part for the phone is kept separate.

**Slices:** 9e-1 `stage1-human-check-system` (one command starts and removes a system for a person, with checklist), 9e-2 `stage1-human-check` (the person tries it).

The phone was named on 2026-12-28 after the criteria of 9e-1 had been locked for the Mac only. The iPhone part follows as a step of its own before 9e-2, from the draft `docs/specs/stage1-human-check-system/phone-later.md`; the Android part is dropped.
