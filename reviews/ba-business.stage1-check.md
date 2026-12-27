# Business analysis: stage1-check (slice 9)

Analysis only, 2026-12-27, on `6c00496`. Nothing was started, no suite was run, no product file was changed. Every "proven" below is quoted from an earlier report or test map, not checked again.

**Verdict: BLOCKED as one slice, until the human decides Q-1 (split) and Q-2 to Q-4 (what backup and recovery must show).** With the recommended answers the first part, 9a, can go to specification at once.

**In short**

- NFR-07 is the only requirement with nothing built: no backup, no restore, no schedule.
- NFR-01, NFR-02, NFR-03, NFR-04 and NFR-06 are largely proven, step by step, on one laptop and in Chromium only. NFR-05 was met, but before most of the resident application existed.
- Nobody has yet used a real screen reader, phone, Safari, Firefox, authenticator app or Google account.
- 6b and 8b-2 were accepted with planned checks never run, two of them P1.
- Earlier specifications promise four things "in slice 9" that its row in `SLICES.md` does not name (G-7).

## 1. Inputs reviewed

- `docs/app-core/`: `REQUIREMENTS.md` section 11 and the cited requirements, `SLICES.md`, `TESTING.md`, `README.md`, `app.md`; `ARCHITECTURE.md` by search and sections 10 to 13.
- `docs/PROJECT-SPECIFICATION.md` sections 9 to 12; for 6b the documents of `stage1-moderation`.
- NFR rows of all 15 `traceability.md` files (6b has none), "Not verified" parts of the final checks, ends of the acceptance reports, performance reports (long ones in part), accessibility reports by search, all ten backlogs.
- `tests/perf`, `tests/e2e` (titles, configuration), the Storybook runner, `ci.yml`, `infra/compose`, `scripts`, migrations, `openapi/api.yaml`, and the code of sign-in secrets, buckets and outbox.

**Not inspected:** screens, the content of single stories, the full accessibility reports, whether existing scripts still run on today's code. The technical analyst's report for this slug was not opened. Two broad searches for "backup" and "p95" also returned a few lines from older `ba-technical` and `reconcile` files of other slugs; no finding rests on them.

## 2. Requirement by requirement

### NFR-01 Languages: clear, except "correct Ukrainian"

| | |
|---|---|
| Proven | The Storybook runner opens every story in `uk` and `en` and fails on text of the other language. `complaint-texts.spec.ts` compares texts, `scripts/help.spec.mjs` checks the articles. Emails: `templates.spec.ts` |
| Missing | No native reader has read the interface, emails or 12 help articles (open in nearly every step). The runner cannot see a wrong but Ukrainian word |
| "Done" | A native reader has read a prepared list of all texts; each remark is fixed or has a recorded answer |

### NFR-02 Screens from 360 px: clear on width, silent on height, zoom and appearance

| | |
|---|---|
| Proven | Every story is checked at 360 and 1280 px in both languages for overflow and clipped content. Passes by hand at 360 and 320 px in most steps |
| Missing | Visual snapshots (`TESTING.md` 5, `SLICES.md` rule 6): none exist. 200% zoom for 6b was never checked (AC-NFR-05). 8b-2 was never opened in a browser against the running system. No real phone |
| "Done" | On each page of the three applications, at 360 px, `uk` and `en`: no sideways page scrolling and every control usable. Named blocks have approved snapshots; an unintended change fails the run |

### NFR-03 WCAG 2.2 AA: clear target, not provable by tools alone

| | |
|---|---|
| Proven | axe (A and AA) on every story; keyboard and announcement passes in most steps, with blockers fixed. Announcements were judged from the page structure only |
| Missing | A real screen reader, everywhere. For 6b the complete keyboard walk (AC-NFR-03, P1) and the screen reader (AC-NFR-04, P1). For 8b-2 everything beyond axe |
| "Done" | The main journeys of section 3 completed by ear with one named screen reader and browser; no A or AA failure left without a fix or a recorded exception. This is not "certified WCAG" |

Known exception: the 12-hour session limit (2.2.1).

### NFR-04 95% of reads under 500 ms: ambiguous in volume, load, place and what counts

| | |
|---|---|
| Proven (one laptop, 10 requests at a time, one kind of read at a time) | Map and search on Kyiv: worst p95 83 ms. Complaints with 100,000 rows: residents 52 ms, staff lists and card 36 ms after 7b, moderation list 41 ms. Accounts 17 ms, catalog 40 ms, media 65 ms |
| Missing | (a) 13 of the 38 public `GET` operations have no measurement that I found: six admin panel reads, rejection reasons, one's subscription, a followed complaint, sign-in providers, staff files (two), units of the complaint filter. Two more only redirect to Google. (b) No mixed load: people reading, submitting and searching together, although all services share 100 database connections and a test came to 87-91 (PERF-4 of 7a). (c) 100 simultaneous searches gave p95 630 ms. (d) Map, resident and catalog reads were not measured again after later steps |
| "Done" | A named volume, mix and machine; every read group under 500 ms at p95, measured at the gateway, no errors, no refused connection. Proposed values: Q-5 |

"95% of API read requests" can mean all requests together or each operation. Together, fast reads hide a slow one. All steps so far read it as **each operation**; keep that.

### NFR-05 Map interactive within 3 s on 4G: undefined in the requirement, defined in step 2

| | |
|---|---|
| Definition in use (DF-24, step 2) | Objects are drawn and a click on the map is acted on. 9 Mbit/s down, 1.5 up, 170 ms round trip, empty cache, 360 x 740 |
| Proven | All 10 Kyiv districts: 1.9 to 2.2 s; second method 2.0 to 2.3 s |
| Missing | Stale: measured on 2026-12-24. Since then 29 files of the resident application changed (over 3,100 lines added). Never on a real phone. A processor slowed 4 times gave 2.4 s, but the slowdown did not reach the map worker. "District map" leaves out the city page |
| "Done" | The same definition and profile on today's production build, median of at least 3 loads for each district, each under 3 s. A real phone is an observation, not the pass mark |

### NFR-06 Without analytics or email, complaints still work: clear for email, not applicable for analytics

| | |
|---|---|
| Proven | Submit, close and reject with mail server, `notification-service` and broker stopped; each email arrives once afterwards (7a AC-07). Earlier: step 5 AC-13, 6a AC-37 |
| Missing | One rule is unsaid: a new resident with a password **cannot** submit during an email outage, because AUTH-02 requires a confirmed address |
| Analytics | Does not exist, so nothing can fail. No criterion now; stage 2 must prove it when it adds the service |
| "Done" | Trace to the existing tests, plus the sentence about new residents. No new outage tests |

### NFR-07 Daily backup, quarterly recovery test: ambiguous in every part

| | |
|---|---|
| Proven | Nothing. A search of `infra`, `scripts`, `services` and `docs` finds only notes that backups are unsettled |
| Unsaid | Who runs it without a production environment; what "files" are; how much may be lost and how long recovery may take; where copies lie, who can read them, how long they are kept; what a passed recovery shows |
| "Done" | See below and Q-2 to Q-4 |

What a backup has to hold, from the code:

| Part | Needed? | Why |
|---|---|---|
| Six databases (`geo`, `identity`, `notification`, `catalog`, `media`, `complaint`) | Yes | Sessions are in `identity` too |
| Processed files (`MEDIA_BUCKET`) | Yes | Holds the evidence. Without it a closed complaint has none |
| Uploads (`MEDIA_UPLOAD_BUCKET`) | Recommended: no | Originals still hold location data, which PRV-05 has deleted after processing. Cost: files in processing at that moment are lost |
| Map tiles (`TILES_BUCKET`) | Either | Can be rebuilt by the import. The restored map must open either way |
| `TOTP_ENCRYPTION_KEY` and other secrets | Yes, **kept apart** | Without this key no member of staff can sign in after recovery |
| Redis | No | Used for attempt limits |
| RabbitMQ | Decide | See the third point below |

**Three effects of recovery that the requirement does not mention:**

1. **Deleted accounts come back.** A resident deletes the account on Tuesday; Monday's backup is restored; name, address and link to the complaints exist again, against PRV-07.
2. **Emails can be sent twice.** Events not yet sent at the backup are sent again after recovery, against NOT-07.
3. **Messages under way are lost.** An event is marked as published once the broker has it. If the broker's data is lost, a closing email or an account deletion may never reach the other services.

**A passed recovery, in testable form:** into an empty installation, from the backup and the separately kept secrets only: (1) the number of complaints, log entries, accounts and files equals the count at the backup; (2) every closed complaint shows evidence that opens; (3) a resident and a member of staff with 2FA sign in; (4) a new complaint travels the whole path to the email; (5) the time taken and the age of the data are written down; (6) an incomplete or damaged backup is refused with a clear message.

### The four gaps from accepted steps

| Gap | Assessment | "Done" |
|---|---|---|
| PRT-04 | No defect: one service owns the status, and related behaviour is tested. Only a test naming it is missing. "Without manual synchronisation" does not promise an open page that refreshes itself; as built, the change shows on the next read | One API test titled PRT-04: after take, transfer, reject and close, the resident's next read shows the new status |
| CMP-03 | Needs real phone files. The two supplied on 2026-12-25 did not look like phone originals | Section 3, H-3 |
| AUTH-01 | Google is a local double. Needs a Google project and credentials, which only the owner can create | H-6, or a recorded exception |
| STF-04, STF-05 | Codes were computed by scripts. A real app is a cheap check | H-5 |

## 3. What only a person can do

**Can be automated, so do not ask the human:** width, clipping, axe, keyboard order, snapshots, speed, outage, backup and restore, the ten browser journeys in Playwright's Firefox and WebKit (today only Chromium). WebKit is **not** Safari; it finds many of the same faults earlier.

| ID | Check | Needed | Steps for the person | Closes |
|---|---|---|---|---|
| H-1 | Screen reader, `uk` | VoiceOver on this Mac | Resident: find an object without the map, submit with a photo, hear a failed file, open "My complaints". Staff: sign in, take, close with evidence. Portal admin: one decision. Panel: change a setting, cause one error | NFR-03, 6b AC-NFR-04, F3 |
| H-2 | Real phone | Phone on the same network | District map, object window, submission with the camera, closing in the portal | NFR-02, NFR-05 (observation) |
| H-3 | Phone files | HEIC photo, turned photo, HDR video, location on | Look at the results: colours, right way up, plays, no sound | CMP-03, step 4 AC-15 |
| H-4 | Safari and Firefox | Both on the Mac | The resident path and closing a complaint | NFR-02 |
| H-5 | Authenticator app | Any common app | Scan the code, sign in, sign in with a recovery code | STF-04, STF-05 |
| H-6 | Real Google sign-in | Google project, credentials in `.env` only | New resident, existing resident, cancelled consent | AUTH-01 |
| H-7 | Ukrainian texts | A native reader | Read a prepared list: interface, emails, 12 articles | NFR-01 |

**How it is prepared and recorded**

1. An agent prepares a disposable copy with invented data and one sheet per check: address, account, numbered steps, one expected result per step, and what to listen for. The open screen reader questions of earlier passes go into the sheet of H-1.
2. The person marks each step "as expected", "different" (one sentence) or "not done", with device, system and browser version. An agent never fills in a result.
3. The agent records it in one file, sorts each remark into blocker, later or no defect, and the human confirms.
4. "Not done" becomes a recorded exception with an owner and a latest date, as `TESTING.md` 9 allows.

A phone needs the copy reachable on the local network, while infrastructure ports are bound to this computer and sign-in uses secure cookies. The technical analysis has to say how; do not promise H-2 before that.

**Smallest useful set if time is short:** H-1, H-3, H-5.

## 4. Gaps and conflicts (most important first)

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| G-1 | High | NFR-07 has no implementation, owner, scope or recovery target | Section 2; product specification 11, "Before real users" |
| G-2 | High | Recovery can undo account deletions, repeat emails and lose messages under way. No rule says what is acceptable | PRV-07, NOT-07; `complaint-service` `outbox.ts` lines 35-47 |
| G-3 | High | Planned checks never run in accepted slices. 6b: two independent testers, security and accessibility passes, AC-NFR-03 and AC-NFR-04 (both P1), AC-NFR-05. 8b-2: all acceptance by hand. `SLICES.md` rule 2 closes these steps, `TESTING.md` 9 wants every requirement covered or excepted | `human-review.stage1-moderation.md`; `traceability.md` of 8b-2 |
| G-4 | High | "All blocking checks have passed" cannot be shown as written: the repository has no remote, so CI has never run; there is no Pact Broker or `can-i-deploy` | `git remote -v` is empty; OP-04 |
| G-5 | Medium | "Rollback and database migrations have been tested" holds for 7a and 7b only. Going back is recorded as not verified for 8a-2, 8a-3, 8b-1 and 8b-2; I found no result for 6b and 8a-1 | Acceptance and final checks of these slices |
| G-6 | Medium | NFR-04 was never measured with mixed traffic; NFR-05 is older than most of the application | Section 2 |
| G-7 | Medium | Promised to slice 9 elsewhere, absent from its row: an alert when the deadline job stops, metrics, a limit on followers (emails per closing), a limit on admin changes. `ARCHITECTURE.md` 12 also expects alerts | `stage1-deadline/spec.md` 37, 59, 252; `stage1-emails/spec.md` 280; `stage1-admin-categories/risk.md` 59 |
| G-8 | Medium | "Every story has snapshots" would mean about 2,400 pictures (609 stories in the last recorded run, two widths, two languages). Nobody can approve or maintain that | `pipeline.stage1-help-admin.md`; `TESTING.md` 5 |
| G-9 | Medium | 6b has no `traceability.md`, so its criteria are not mapped to tests like the other 15 | `docs/specs/stage1-moderation/` |
| G-10 | Low | CMP-11 and ROLE-05 are in no list of `SLICES.md`. Both are built and traced; only the list is incomplete | Traceability of steps 5 and 6a |

**Lower priority.** `TESTING.md` 7 and 8 describe nightly runs (the workflow was removed in `8393f4f`), a weekly Stryker run and a "requirement → tests" report; I found none of them in the repository. A clean clone was never tried.

## 5. Task against the product specification and the code

- **New:** backup, recovery, snapshots, mixed load. Section 11 of the specification says that backups are not settled, which matches the code.
- **Already there, reuse:** 10 measuring scripts and a shared data module, width and axe checks on all stories, ten browser journeys, outage tests, disposable copies.
- **Do not rebuild:** NFR-06 tests, the 360 px check, language checks.
- **Drift:** in G-4, G-9, G-10 and the lower-priority notes the documents promise more than exists; the code is right about today. Whether to build it or correct the documents is a human decision. The figures in section 9 of the specification are true for their date only.

## 6. Open remarks that belong in the stage check

| Group | Remarks | Why now |
|---|---|---|
| Status messages perhaps not read aloud | Sign-in F3, routes B-08, categories B-14 and B-16, deadline O-1 | One theme in shared components, on many screens. **Listen first (H-1), then fix only what is really silent** |
| Capacity | Emails PERF-4 (connections); script faults NP-1 to NP-3 and PERF-1 to PERF-3, only in scripts that are used again | They decide whether the numbers can be trusted |
| Tests that fail now and then | Deadline M-1, B-1, B-2, B-3; settings B-06, B-07 | A stage cannot show "all passed" with known unstable tests. M-1 breaks at the next `complaint-service` migration |
| Needs a recorded exception | Departments B-05: an approval beside a deletion can still give somebody a closed unit, against ADM-06 | Accepted in its slice; the stage record must name it |

**Can wait:** all remaining remarks, including help page layout (B-04 to B-07), words broken at 200% text, search and filters on "Routes", older success messages, web addresses in names, and further moderation points. I saw no open remark rated Critical or High. **Before launch, not in this stage check:** a limit on public searches (OI-01), CSP and HSTS, retention, erasure of illegal content, legal status.

## 7. Proposed split

One slice would exceed 12 criteria several times over and mixes five themes.

| Order | Slice | Result in one line | Requirements | Limits |
|---|---|---|---|---|
| **9a** | `stage1-recovery` | From one backup, an empty installation shows every complaint with its evidence again, and going back one version is tried | NFR-07; release rule on rollback and migrations | About 10 criteria. No application, no service logic expected. **Critical** tier: personal data |
| **9b** | `stage1-speed` | One command shows that all reads and the district map keep their limits under everyday mixed load | NFR-04, NFR-05; NFR-06 traced; PRT-04 test | About 8 criteria. Tests and scripts; product code only if a limit is missed |
| **9c** | `stage1-missed-checks` | The checks skipped in 6b and 8b-2 are done, and the main journeys pass in Firefox and WebKit | NFR-02, NFR-03 | About 8 criteria. Checks; each defect is a separate small fix |
| **9d** | `stage1-human-check` | A person has used the product with a screen reader, phone, Safari, Firefox and an authenticator app, and every result is written down | NFR-01, NFR-02, NFR-03, CMP-03, AUTH-01, STF-04, STF-05 | One criterion per check, 7 to 9. Fixes touch one application at a time |
| **9e** | `stage1-close` | The look of the main screens is protected by snapshots, and one page shows each release rule as met or excepted | NFR-02 (appearance), `TESTING.md` 9 | About 7 criteria |

**9a first.** It is the only requirement with nothing built, the loss would be permanent, it depends on no other part, and it holds the hardest decisions. 9b follows because a missed limit could mean changes in code, which the later checks should already see. 9c comes before 9d so that the person does not find what a machine or tester can. Snapshots come last: taken earlier, every fix from 9c and 9d would force new pictures.

**Start now, beside 9a:** the human's answers on devices, the Google project and a native reader (Q-7).

"At most 2 services and 1 application" fits changes to the product. 9b to 9e **check** all applications; I read the limit as applying to what is changed. Confirm with Q-1.

## 8. Decisions for the human

**Q-1. Split slice 9 into 9a to 9e, in this order?**
A. Yes. B. Three slices: recovery; speed; all screen checks with snapshots. C. One slice.
**Recommended: A.** B gives a third slice above 12 criteria. C breaks the size rule.

**Q-2. What does "daily backup" mean while there is no production environment?**
A. Build and try backup and recovery now; the daily schedule is documented and switched on with production, as a recorded exception. B. Also run it daily on the development computer. C. Move NFR-07 to the launch.
**Recommended: A.** B protects only invented data. C leaves the biggest risk untested. With A the first recovery test is this slice; the next is due by the end of March 2027 and needs a named person.

**Q-3. How much may be lost, and how long may recovery take?**
A. Up to 24 hours of data, as "daily" implies; recovery time is measured now and a limit set before launch. B. Set a limit now, for example 4 hours. C. Less than 24 hours of loss, which needs continuous copying.
**Recommended: A.** C is more than the requirement asks.

**Q-4. What about people who deleted their account after the backup, and other effects of recovery?**
A. Write the rule now: deletions made after the backup are repeated before the system opens again. The procedure has this step, and the means to know them later is a launch condition. Possible repeated or missing emails are accepted and documented. B. Build a separate record of deletions now. C. Accept that such accounts return.
**Recommended: A**, as long as no real resident uses the system; B before the first one does. C breaks PRV-07. Also confirm: copies are encrypted, secrets are kept apart, unprocessed uploads are left out, and copies are kept 30 days until the lawyer's answer on retention.

**Q-5. Under which conditions must reads stay under 500 ms?**
A. 100,000 complaints, the Kyiv map, 30 requests at a time in a realistic mix with some submissions, on this computer; each kind of read counts for itself. B. As before: 10 at a time, one kind of read. C. Wait for production-like hardware.
**Recommended: A**, recorded as "local, not a promise about production". The introduction of section 11 still requires a measurement before launch. The figure of 30 is my proposal, taken from an earlier mixed test; say so if you expect more people.

**Q-6. Run the checks that were skipped in 6b and 8b-2?**
A. Yes, only those recorded as never run; the code is not reviewed again. B. Only the two P1 checks of 6b. C. Record all as exceptions.
**Recommended: A.** Moderation decides what the public sees and was never tried by an independent tester. This needs your word because `SLICES.md` rule 2 closes accepted steps.

**Q-7. Which checks can you do or arrange, and when?** (H-1 to H-7)
A. All seven. B. H-1 to H-5 and H-7 now; real Google sign-in recorded as an exception until launch. C. Only H-1, H-3 and H-5.
**Recommended: B.** Google needs a project in the owner's name. Please name the phone, and who reads the Ukrainian texts.

**Q-8. How many screens get snapshots?**
A. The blocks listed in `TESTING.md` 5 that exist in stage 1, plus one per main page: a list of at most 60 stories, about 240 pictures. B. All 609, about 2,400 pictures. C. None.
**Recommended: A.** It narrows the wording of `TESTING.md` 5, which is then corrected.

**Q-9. What replaces the CI run and `can-i-deploy` for closing the stage?**
A. One full local run from a clean clone, with the results kept, and a recorded exception until launch. B. Put the repository on a server and let CI run. C. Set up a Pact Broker as well.
**Recommended: A.** It also closes "clean clone never tried". B publishes the code to a service, so only you can decide it.

**Q-10. The four promises of G-7 (stopped-job alert, metrics, follower limit, admin change limit)?**
A. Move all four to a written "before launch" list. B. Build the alert for a stopped deadline job now, move the others. C. Build all.
**Recommended: A.** Without production nobody receives an alert, and none is in NFR-01 to NFR-07. Consequence: until then a stopped job shows only in the log.

## 9. Readiness

| Part | Ready? | Waits for |
|---|---|---|
| 9a | After the answers | Q-1 to Q-4 |
| 9b | After the answers | Q-1, Q-5 |
| 9c | After the answers | Q-1, Q-6 |
| 9d | After the answers | Q-1, Q-7 |
| 9e | After the answers | Q-1, Q-8, Q-9 |

**Verdict: BLOCKED** as one slice; **MINOR QUESTIONS** for 9a once the split is agreed. Q-10 blocks nothing.
