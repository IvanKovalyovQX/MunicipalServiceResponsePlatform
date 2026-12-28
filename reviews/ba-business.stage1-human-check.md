# Business analysis: stage1-human-check (slice 9e)

Date: 2026-12-28. Documents and code only: nothing was started, no test was run, `.env` was not read.

**In short**

- One person can do the indispensable part in about 2 hours, in two sittings. With the phone and all Ukrainian texts it is about 3.5 hours. These are estimates from the number of steps, not measured.
- **The start is not ready yet.** Safari needs a test copy over `https` that stays open; today that exists only inside `pnpm test:webkit`. An iPhone cannot reach the test copy at all. Firefox is not in the Applications folder of this computer.
- The authenticator app and the phone's photos need **no** network connection between phone and computer. They can be done whatever happens with the phone test.
- The screen reader closes open parts of **four P1 criteria in four slices**, not only the one of 6b that the documents name.
- Real Google sign-in is out of 9e, so AUTH-01 stays partly verified after it.

## 1. Inputs reviewed

- Task; `SLICES.md`, `REQUIREMENTS.md` (cited IDs), `TESTING.md`, `README.md`; `PROJECT-SPECIFICATION.md` 3.5, 10, 11, 12.
- `reviews/`: human reviews, checks, acceptance and accessibility reports, backlogs (by search; the human reviews of media, sign-in, map objects, moderation, queue, complaints, 9d-1 and 9d-2 in full). Earlier business analyses of slice 9 and 9d.
- `docs/specs/*`: criteria, traceability, risk charters and test plans by search; `stage1-browsers/spec.md` in most parts.
- Code: `cookies.ts`, Vite settings, `docker-compose.yml`, `.env.example`, `tests/e2e/browsers`, `tests/api/stack/env.ts`, `totp.ts`, `file-check.ts`, `day-field.tsx` by search, size of the Ukrainian texts.

**Limits of independence and access.** The hook does not let this agent read `reviews/reconcile.*`, so D-10 is used as quoted in the task and in `SLICES.md`. My first broad search also printed single lines from `reconcile.*` and `ba-technical.*` files of **earlier** slices, before I excluded both. The technical analysis of 9e was not read, and no finding below rests on those lines.

**Not inspected:** the full test reports of each tester, the help articles' content, the product's behaviour in any browser.

## 2. Requirement quality

| Requirement                             | As a check for 9e                                     | Assessment                                                                                                 |
| --------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| NFR-01 (`uk`, `en`)                     | A native reader finds the Ukrainian correct and clear | **Ambiguous.** The requirement asks for two languages, not for quality. "Correct" needs a rule (section 5) |
| NFR-02 (from 360 px)                    | Usable on a real phone                                | Clear for width, proved by stories. "Usable" on a phone needs named steps                                  |
| NFR-03 (WCAG 2.2 AA)                    | Heard with a screen reader                            | One person cannot prove AA. **Testable only** as the listed steps with what must be heard                  |
| CMP-03 (formats)                        | HEIC, HDR and turned files of a real phone            | Clear. "Looks natural" (stage1-media AC-15) is a person's judgement, on purpose                            |
| AUTH-01 (Google, or email and password) | Email and password in real browsers                   | **Only half testable:** real Google is put off (C-1)                                                       |
| STF-04, STF-05 (2FA, recovery codes)    | A real app on a real phone                            | Clear and testable                                                                                         |
| The row itself: "A person has tried it" |                                                       | **Not testable as written:** no steps, no result, no end. Sections 4 and 5 propose them                    |

## 3. What was put off to a person

Priority is that of the open criterion; "none" means a remark without a criterion.

### 3.1 Still open, needs a person

| ID   | Check                                                                                                                                                                                                                         | Source                                                                                              | Priority                                                                      | Part                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------- |
| P-01 | Screen reader: waiting list, decision, reopening                                                                                                                                                                              | 6b AC-NFR-04; `human-review.stage1-moderation.md`                                                   | **P1**                                                                        | D                    |
| P-02 | Screen reader: object window, form, files, sending, own complaints, in `uk`                                                                                                                                                   | stage1-complaints AC-NFR-05                                                                         | **P1**                                                                        | D                    |
| P-03 | Screen reader: queue, take, close, refusal                                                                                                                                                                                    | stage1-queue AC-NFR-04                                                                              | **P1**                                                                        | D                    |
| P-04 | Screen reader: search results, "nothing found", object window                                                                                                                                                                 | stage1-map-objects AC-NFR-04 (announcements), risk 3.3 item 6                                       | **P1**; the criterion names axe and keyboard, the risk list the screen reader | D                    |
| P-05 | Screen reader: sign-in and 2FA                                                                                                                                                                                                | stage1-sign-in AC-NFR-05                                                                            | P2                                                                            | D                    |
| P-06 | Doubts that only listening settles: short messages that appear together with their area (F3, A11Y-4, routes B-08); two messages at once on the staff card (7b O-1, queue); messages on the settings page when the focus moves | accessibility reports of sign-in, complaints, routes, settings, queue; `backlog.stage1-deadline.md` | Low                                                                           | D, listen on the way |
| P-07 | HEIC photo, turned photo, HDR video of a real phone: colours, upright, whole, plays, no sound                                                                                                                                 | stage1-media AC-15; `SLICES.md` "Gaps"                                                              | **P1**                                                                        | E                    |
| P-08 | Real authenticator app, recovery code                                                                                                                                                                                         | `human-review.stage1-sign-in.md`; sign-in risk charter 5; `SLICES.md` "Gaps"                        | STF-04, STF-05, no criterion of its own                                       | A                    |
| P-09 | Real Safari: sign-in, map, upload, video, calendar window of the date filter                                                                                                                                                  | sign-in spec 5.6; `checks.stage1-browsers.md` "Not proved"                                          | none                                                                          | B                    |
| P-10 | Firefox: the same path                                                                                                                                                                                                        | stage1-browsers D-05                                                                                | none; **no automated run exists**, so this is the only proof                  | C                    |
| P-11 | Real phone: map by finger, object window, form with camera, closing a complaint                                                                                                                                               | human reviews of map objects, queue; risk charters of map objects 3, complaints 1, queue 1          | none                                                                          | F                    |
| P-12 | Broken connection on a phone while sending                                                                                                                                                                                    | complaints risk charter 1, queue 1, moderation 4                                                    | none                                                                          | F, one step          |
| P-13 | Ukrainian interface, emails and help by a native reader                                                                                                                                                                       | named in nearly every slice; belonged to no slice before D-10                                       | NFR-01                                                                        | G                    |
| P-14 | Real 200% browser zoom                                                                                                                                                                                                        | `human-review.stage1-missed-checks.md`                                                              | P2; a stand-in passed in 9d-1                                                 | B, one step          |

### 3.2 Covered since, do not repeat

| Check                                                                                                       | Covered by                                           |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Complete keyboard walk of moderation and reopening; focus frame on maps                                     | 9d-1                                                 |
| 200% zoom of the 6b screens, by a 640 px window at double scale                                             | 9d-1; only the real zoom of a browser is left (P-14) |
| Old links after the real 10 minutes; help steps for moderation on running screens; the reasons page by hand | 9d-1                                                 |
| The 17 journeys in the engine of Safari, sign-in over `https`; typed dates in the filters                   | 9d-2. This is not real Safari                        |
| Actions of all stories in English                                                                           | 9d-2                                                 |
| Going back one version; Escape key                                                                          | 9b-2; 8c-2                                           |

### 3.3 Needs no person

An agent can do these; none is a condition of 9e: a clean clone; `pnpm infra:down` and `infra:up` with real names; choosing a unit with arrow keys (seen on the way in B); that location and device data are gone from the results (a program can read this, section 6); two instances under load; slow disk or database.

### 3.4 Before launch, in no part of 9e

Real Google sign-in (decided); real mail programs; other screen readers (NVDA, TalkBack, VoiceOver on a phone); browsers on Windows; `https` of a real installation; production servers; CI; more than 200 followers; HEIC at 50 MB; forced colours. The first five need an entry in the "Before launch" list of `SLICES.md`: today it names Google and CI only (G-8).

## 4. The list for one person

An agent prepares accounts, complaints in the right state and one sheet for each part. The person marks each step **as expected**, **different** (one sentence) or **not done**. All complaints are invented.

**Failed, for every part:** the step cannot be finished; something personal or hidden is visible; typed text or a file is lost; the page says something untrue. Anything only ugly or awkward is written down but is not a failure.

### 4.1 Indispensable for stage 1: about 2 hours

**Sitting 1, about 70 minutes, without the screen reader**

| Part                 | Minutes | Device                           | What                                                                                                                                                                                                                                                                                                                                              | Expected                                                                      | Also failed when                                                                                 |
| -------------------- | ------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **0. Start**         | 10      | Mac                              | Open the three addresses; note versions of macOS, Safari, Firefox, the app and the phone                                                                                                                                                                                                                                                          | All pages open                                                                |                                                                                                  |
| **A. Authenticator** | 10      | Mac, any phone with a common app | 1. First sign-in of a new employee, scan the code. 2. Sign in with the code. 3. Save the recovery codes, sign in with one. 4. Use the same recovery code again                                                                                                                                                                                    | 1. The app shows "MSRP" and the test address. 2. and 3. Signed in. 4. Refused | The app does not take the picture, or a correct code is refused                                  |
| **E. Phone files**   | 15      | Phone, Mac                       | Copy three originals to the Mac: a HEIC photo, one with the phone turned, an HDR video of 10 to 20 s. Send them in a complaint, open the results                                                                                                                                                                                                  | Right way up, whole, natural colours; the video plays and is silent           | A file is refused although it keeps the limits, or is turned, cut off or clearly wrong in colour |
| **B. Safari**        | 20      | Mac                              | 1. Register, confirm from the test mailbox, sign in. 2. Find a building on the map, submit with a photo and a video. 3. Employee: filter by date with the calendar, choose a unit with the arrow keys, take, close with a photo. 4. Resident: see the evidence, play the video. 5. One admin page. 6. Zoom to 200% on the form and the staff card | Every step ends; the map is drawn; nothing needs sideways scrolling at 200%   | Sign-in does not hold, the map stays empty, the file does not go, the video does not play        |
| **C. Firefox**       | 15      | Mac                              | Steps 1 to 5 of B, with other accounts                                                                                                                                                                                                                                                                                                            | The same                                                                      | The same                                                                                         |

**Sitting 2, about 45 minutes, screen reader (part D)**

VoiceOver on the Mac, in Safari, in Ukrainian; the sheet starts with five keys and how to switch it off. First 5 minutes to get used to it. A Ukrainian voice has to be installed first.

| Step | Minutes | What                                                                                                                                               | Must be heard                                                                                              |
| ---- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| D1   | 5       | Employee signs in with the code, once with a wrong one                                                                                             | Names of the fields; the error                                                                             |
| D2   | 15      | Resident: search with no result, then with one; open an object; form with one refused and one good file; a field error; send; open "My complaints" | Number of results, "nothing found", state of each file, the error with its field, success, status in words |
| D3   | 12      | Employee: queue, take, close with a photo; one refused action                                                                                      | Buttons that differ by complaint number; "priority" as a word; the result once                             |
| D4   | 8       | Portal admin decides one complaint; the author reopens a resolved one                                                                              | What "Show" and "Hide" belong to; hidden and reopened as words; the result once                            |

_Failed:_ a control without a name; an error or result that is not heard; no way on. _Not a failure:_ a message heard twice, a clumsy order of words. A person who does not use a screen reader every day may take own unfamiliarity for a fault: such a step is repeated once with the agent's hint before it counts.

### 4.2 Now if the means are there, otherwise before launch

| Part                                    | Minutes | Device                                              | What                                                                                                                                                                                                                                                                                    | Expected                                                                           | Failed when                                                                                                       |
| --------------------------------------- | ------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **F. Phone**                            | 25      | A real phone, `https` test copy on the home network | 1. District map: move, zoom, tap a building and its neighbour. 2. Submit with a photo taken on the spot. 3. Flight mode while a file is going, then back. 4. Employee closes a complaint with a photo. 5. Turn the phone. 6. Watch how long the map takes: an observation, no pass mark | The right building opens; text and files survive the break; one complaint, not two | Wrong object cannot be avoided, a button cannot be reached, text lost, complaint twice or "failed" although saved |
| **G1. Ukrainian: interface and emails** | 30      | Any, a prepared list                                | About 4,100 words of screens, and the emails                                                                                                                                                                                                                                            | Correct, one word for one thing, clear for a resident                              | A text says something wrong or cannot be understood                                                               |
| **G2. Ukrainian: 12 help articles**     | 40      | the same                                            | About 5,300 words                                                                                                                                                                                                                                                                       | the same; the known pair "строк" and "термін" (B-07) gets a decision               | the same                                                                                                          |

**Why these can wait:** nobody uses the product yet, width and touch were tried with a simulated phone, and a wording mistake harms nobody before the first resident. **Why part 4.1 cannot:** it holds the open P1 criteria, the two requirements that nobody has ever tried with the real thing (STF-04, STF-05), and Firefox, which nothing else covers. `TESTING.md` 5 and 7 require the screen reader check before a release.

**If only one hour is available:** 0, A, E and D2. The slice then stays open for the rest.

## 5. Findings, and when 9e is accepted

### 5.1 What happens with a finding

D-01 of `stage1-browsers/spec.md` fits, with three additions for a person's check.

| Found                                                                                                                     | What happens                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Blocker:** a main step cannot be finished; personal or hidden data visible; data lost; or a P1 criterion of 3.1 not met | Repaired in 9e, with a test that fails without the repair where a test can show it                                                                                                       |
| **Major:** a realistic action gives a wrong or untrue result                                                              | Repaired in 9e if it stays in one application or service and changes no contract, migration, permission or approved text. Otherwise ask                                                  |
| Repair in a shared package (`packages/*`)                                                                                 | Ask first. **Addition 1:** likely here, because the doubts of P-06 sit in shared parts                                                                                                   |
| Cookies or sign-in                                                                                                        | Never without the human's word                                                                                                                                                           |
| **Addition 2: a wrong Ukrainian text.** D-01 excludes approved texts                                                      | The corrected wording is agreed by the human in one list, and changed together with help articles and tests that quote it. Only wrong or misleading texts now; style goes to the backlog |
| **Addition 3: only one browser or VoiceOver itself behaves so**                                                           | Repaired if a user cannot finish. Otherwise backlog, with the browser version                                                                                                            |
| Minor, or already in a backlog                                                                                            | `reviews/backlog.stage1-human-check.md`; known remarks are printed on the sheet, so nobody reports them again                                                                            |

- More than five blockers and majors together: stop and ask, as in D-01.
- **The person repeats only the failed step**, once. For a spoken message a test proves the markup, not the voice, so this repeat cannot be replaced by a test.
- The agent proposes the severity, **the human decides it**. An agent never fills in a result for the person.

### 5.2 When 9e is accepted

1. Every step of 4.1 has a result given by the person.
2. No blocker or major is open.
3. Every part not done has a recorded exception: what, why, who, latest date. No phone or no reader: parts F, G1, G2 become exceptions "before the first resident", and 9e **can** be accepted.
4. **Part D cannot be excepted quietly.** Without it four P1 criteria stay open and `TESTING.md` 7 is not met; the human may still accept, but 9f must then list it as an open release condition.
5. AUTH-01 stays "partly verified", with real Google as the exception (C-1).
6. The record never says "works on phones" or "accessible": it names device, versions and steps.

## 6. Data and privacy

| Topic                         | Rule proposed                                                                                                                                                  | Why                                                                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Which system**              | A disposable test copy, never the development system                                                                                                           | A sent complaint cannot be deleted, and attached files are never deleted (spec 3.5; `human-review.stage1-complaints.md`). In the development system they would also go into every backup |
| **No tests beside it**        | No test run while a person works                                                                                                                               | Test runs use the same databases and empty them (`tests/api/stack`)                                                                                                                      |
| **Photos**                    | New photos of something neutral: a wall, a bench, a tree. No faces, number plates, documents, home. Location switched on, but **not taken at home or at work** | `TESTING.md` 6 forbids real personal data in tests; location is needed to see that it is removed (PRV-05)                                                                                |
| **Who sees the photos**       | The person looks. An agent runs a program on the files that prints only "location: present or absent", never the coordinates, and does not open the pictures   | A picture opened by an agent leaves the computer to the AI service. A place is personal data                                                                                             |
| **Afterwards**                | The person deletes the copies on the Mac; the agent removes the test copy with its files and says so in the record                                             | The product deletes only the original it received, not the copy in a folder                                                                                                              |
| **Authenticator**             | Test employee with an `example.test` address. After the check delete the "MSRP" entry from the app; some apps copy entries to a cloud                          | The code picture is a secret                                                                                                                                                             |
| **Accounts**                  | Invented names and `example.test` addresses, given by the agent. No own email, password or phone number. Do not let the browser save the passwords             | The test passwords are public in the repository                                                                                                                                          |
| **Phone on the home network** | Only at home, only for part F, closed afterwards; never in a public Wi-Fi                                                                                      | The test copy has publicly known passwords                                                                                                                                               |
| **Certificate on the phone**  | If one is installed, remove it the same day                                                                                                                    | A trusted test certificate weakens the phone                                                                                                                                             |

**Never in the record or a screenshot:** the code picture or its text key, recovery codes, six-digit codes, links from emails, passwords, coordinates, own name, address, number or phone notifications, names of home networks, other browser tabs, the phone photos themselves. Written down are the step, the result, one sentence, and device model and versions. Screenshots only for a failed step, of the page alone; by default they are **not** committed.

## 7. Gaps and conflicts

| ID  | Severity | Finding                                                                                                                                                                                                           | Evidence                                                                              | Proposal                                                                                      |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| G-1 | **High** | **Safari cannot be tried on the usual local address, and no `https` copy stays open for a person.** The session cookies need `https` in WebKit; the runner stops its proxy and removes its certificate at the end | `cookies.ts`; `stage1-browsers/spec.md` 5.1; `tests/e2e/browsers/run.ts`              | A prepared copy that stays open is a condition for sitting 1. The technical analysis says how |
| G-2 | **High** | **A phone cannot reach the product.** Storage is bound to this computer, links and tiles are signed for `localhost`, and the `https` proxy is closed to the network on purpose                                    | `docker-compose.yml`; `.env.example`; `proxy.ts`; its test for AC-06                  | Part F depends on it. Do not promise it; do E without it (Q-1)                                |
| G-3 | **High** | **"A person has tried it" has no end and no pass mark**                                                                                                                                                           | `SLICES.md` row 9e                                                                    | Sections 4 and 5                                                                              |
| C-1 | Medium   | The row cites AUTH-01, whose missing part is real Google sign-in, and "Before launch" puts exactly this off                                                                                                       | `SLICES.md` row 9e, "Gaps", "Before launch"                                           | 9e cites AUTH-01 for email and password only; the exception goes to 9f                        |
| C-2 | Medium   | Real phone photos are needed, real personal data is forbidden in tests                                                                                                                                            | CMP-03, AC-15; `TESTING.md` 6                                                         | Neutral photos, section 6                                                                     |
| C-3 | Medium   | D-01 forbids changing approved texts, while part G exists to find wrong ones                                                                                                                                      | `stage1-browsers/spec.md` D-01                                                        | Addition 2 in 5.1                                                                             |
| G-4 | Medium   | **More P1 criteria wait for a screen reader than the documents say.** The later documents name 6b AC-NFR-04 only; the P1 criteria of complaints and queue ask for it too and were accepted without it             | `nfr-accessibility.stage1-complaints.md` ("NOT RUN"), `.stage1-queue.md`; section 3.1 | One sitting covers all; the record names all of them                                          |
| G-5 | Medium   | Firefox is not in the Applications folder; Playwright's Firefox did not start here either. The person must install it                                                                                             | folder listing; `stage1-browsers/spec.md` 4.8                                         | A person installs it from the official site before sitting 1                                  |
| G-6 | Medium   | Two different things are called "phone files": originals copied to the Mac, and files picked on the phone, which the phone may convert before sending. Only the first is sure to test HEIC                        | `file-check.ts`; AC-15                                                                | E proves CMP-03, F proves the picker                                                          |
| G-8 | Medium   | Real mail programs, other screen readers, Windows browsers and `https` of a real installation are named "not verified" and stand in no list                                                                       | `SLICES.md` "Before launch"; spec 11                                                  | Add them there at the end of 9e                                                               |

**Lower priority**

- L-1. The product specification says that nobody has looked at HEIC and HDR; one plain photo and video were supplied in December and playback was never confirmed. Part E replaces that.
- L-2. The session warning after 25 minutes (`human-review.stage1-sign-in.md`) was tried by agents; the person may meet it in sitting 2. The sheet should say so.
- L-3. Known differences for the sheet: Option+Tab in Safari; select lists 23 px high (W-9); two-digit year in a date filter (W-11).
- L-4. Attempt limits (5 wrong sign-ins in 15 minutes, 3 registrations an hour for an address) can block a person who repeats steps. Spare accounts are needed.

## 8. Task against specification and implementation

| Axis                              | Result                                                                                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task not in the specification     | Nothing new for the product. The specification announces 9e in sections 1 and 11. A native reader is in section 11 but not in the `SLICES.md` row; D-10 added it             |
| Overlap                           | Parts B and D repeat paths that automated tests and 9d walked. Wanted: the new thing is the real browser, voice and eye. Everything in 3.2 stays out                         |
| Implementation of what is checked | Present: 2FA with a code picture (issuer "MSRP", 6 digits), HEIC and MOV in the file picker, both languages. Not present: a secure copy that stays open, access for a phone  |
| Drift 1                           | `checks.stage1-missed-checks.md` line 54 calls 6b AC-NFR-04 "a real phone". The criterion asks for a **screen reader**; the criterion is right. The new record should say so |
| Drift 2                           | Specification 10.5 and `checks.stage1-browsers.md` agree with the runner in the code. No drift found                                                                         |
| After 9e                          | Update section 11, first point and "Not verified by anyone", by what was really done; `SLICES.md` "Gaps" for CMP-03, STF-04, STF-05                                          |

**Draft criteria:** one for each part (0 with A, B, C, D, E, F, G), one for the record and privacy, one for findings and exceptions: about 9, within the limit of 12. Parts F and G are written so that "exception recorded" is a valid result.

## 9. Questions for the human

Decided, not asked again: Google later; Firefox by a person; the owner does the checks.

**Q-1. Which phone do you have, and is it all right to open the test copy to it in your home network for about half an hour?**
A. Yes, name the model. B. Do the authenticator and the phone photos now, the phone browser before launch.
**Recommended: A if the technical preparation turns out small, otherwise B.** The authenticator and the photos work in both cases. With B the record says that no real phone has opened the product.

**Q-2. Who reads the Ukrainian texts: are you a native reader yourself?**
A. You. B. Somebody you name. C. Nobody now, exception until launch.
**Recommended: A or B for screens and emails now (30 minutes), the 12 help articles before launch (40 minutes).** Residents see the screens and emails first. Somebody else needs only a list of texts, no access to the system.

**Q-3. Will you do the screen reader part yourself, about 45 minutes with a guide?**
A. Yes. B. Somebody who uses one every day does it. C. Later.
**Recommended: A now, and B once before launch.** You will hear missing names and messages; only a daily user can say whether it is comfortable. With C four important criteria stay open.

**Q-4. May wrong Ukrainian texts be corrected in this slice?**
A. Wrong or misleading ones now, after you approve one list; style later. B. All later. C. All now.
**Recommended: A.** The present rule for repairs excludes approved texts, so this needs your word.

**Q-5. May 9e be accepted if the phone or the Ukrainian reading is not done?**
A. Yes, each with a written exception: owner, and "before the first resident". B. No, 9e waits.
**Recommended: A.** Nobody uses the product yet, and the slice should not wait for a device. The screen reader, Safari, Firefox, the authenticator and the phone photos are not part of this permission.

**Defaults, unless you object:** two sittings; a disposable test copy; neutral photos taken away from home; agents check the files by program and do not look at the pictures; screenshots only of failures and not committed; you install Firefox; repairs as in 9d-2.

## 10. Readiness

**MINOR QUESTIONS.** No requirement has to change. The criteria can be written after Q-1 to Q-5. The person must not start before the secure copy (G-1) has been tried by an agent; G-2 decides only part F.
