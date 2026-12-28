# Test plan and risks: stage1-human-check-phone

| AC        | Layer                | How                                                                                                                                                     | Acceptance |
| --------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| AC-01     | unit, real           | Listeners by U-PHONE with real loopback sockets and a stand-in address list; real: `lsof` before and during, a client that trusts only this certificate | automated  |
| AC-02     | real, security       | Requests to the Mac's own network address                                                                                                               | automated  |
| AC-03     | unit, real           | (c) and (d) with an injected clock and address list; real: (a), (b), and (c) with a short time set by a script, not by an argument                      | automated  |
| AC-04     | unit, real           | Each refusal in unit; (d) once for real                                                                                                                 | automated  |
| AC-05     | person               | iPhone, about 20 minutes                                                                                                                                | ui, person |
| AC-06     | real                 | Headless Chromium with a phone's size and only this key; unit: form and checklist have the same steps                                                   | ui         |
| AC-NFR-01 | unit, real, security | `safety.spec.ts` with the `.local` name; search with planted values                                                                                     | automated  |

E2E budget: 0. Regression: `human-tests` unit, `safety.spec.ts`, `e2e-tests` unit and `pnpm test:webkit` (the shared proxy changes), then the complete set once at the end.

**First step: a trial** of the phone alone, two pages under the `.local` name, before the rest is built. If the iPhone does not accept it, the design goes back to the human. The person does it, about 10 minutes.

| Risk                               | Answer                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| The mode stays open                | Off by default, one hour, held by the program that listens, tested with a short time                                      |
| Somebody else in the network       | Only at home; random passwords and keys; invented data; the seven services are reachable as before (H-10), and it is said |
| The certificate stays on the phone | It is valid for 7 days, its authority's key is deleted; the checklist removes it, AC-05 checks it                         |
| Not provable from the Mac          | Reach and closure from a second device: the person confirms both. A real change of network is tried only with a stand-in  |

**Security pass:** `risk.md` section 3 of 9e-1, points 1 to 4 and 6 to 7 for phone mode. It opens the mode without the phone, in the home network, for minutes; this needs the human's yes at the approval.

Charters for the last look: the Mac asleep during the hour; Wi-Fi off and on; the phone turned while a photo is going.
