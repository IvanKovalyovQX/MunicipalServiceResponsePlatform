# Pipeline: stage1-human-check-system (slice 9e-1)

## Current state

Stage: closed · review 2/3 · acceptance 1/3
Open blocking: none
Next action: none
Waiting for human: no

Tier: Standard. A check by a person; the preparation is test tooling.

- **S1 (2026-12-28).** Both analyses done, no contradiction. Reconciled; 10 questions.
- **Gate 1 (2026-12-28).** "agree": all recommendations and defaults. Phone and reader not named, asked again. 9e split into 9e-1 (this) and 9e-2.
- **Helper of 9d-2 (W-13)** committed separately. Tests with it: complaint 375 twice, media 173 once, all passed.
- **S3.** Risk triage done: Standard, security pass mandatory. Specification being written.
- **S3 done.** 11 criteria (P1 5, P2 6), 3 of them only for a phone. Changed after comparing with the risk list: phone mode ends by itself after one hour and when the address changes; removal by exact names; build and commit written into the record. Open for Gate 2: H-1 (phone), whether the security pass may open the phone mode on the home network.
- **S4.** Test plan started.
- **S4 done.** Test plan: no browser journeys added, security pass, one tester, the complete set once at the end. Its gaps in AC-04 and in spec 4.6 and 5.6 are closed before Gate 2. For Gate 2: the phone (H-1), and the security pass opening the phone mode on the home network without the phone.
- **Gate 2 (2026-12-28).** "approved". No phone named, so, as announced in the question, AC-07 to AC-09 were taken out before locking: 8 criteria, Mac only.
- **S5, step 1 (2026-12-28).** `tests/human` with the certificate maker (3 tests). macOS accepts it by Apple's rules when its authority is given (`security verify-cert -p ssl`), and refuses it without. Names: `localhost`, `127.0.0.1`, `::1`; no `.local` name, because the phone part is left out. The two test pages run on 5473 and 5474 (this computer only) and pass in headless WebKit and Chromium with certificate errors ignored. Waiting for the person: real Safari and Firefox.
- **H-1 answered (2026-12-28), after the lock:** iPhone 15 Pro Max. The locked criteria stay as they are; the iPhone part becomes step 9e-1b before 9e-2, with an approval of its own.
- **Certificate trial (2026-12-28).** Real Safari 27.3 on this Mac: all 5 checks passed, reported by the person and seen in the log of the page. The checks of the second address cannot pass behind a warning. Firefox: open. Guard exception built (`targets.ts`, 9 new tests).
- **Answers.** iPhone 15 Pro Max with the latest iOS; the human reads the Ukrainian texts.
- **S5 done (2026-12-28).** `pnpm try:system start | state | files | remove`, checklist and record form. 80 unit tests, 9 for the guard. First real start: 99 s on battery; map, sign-ins, all complaint states, HEIC, MP4, Google stand-in and picture code tried in headless Chromium that accepts only this certificate. `identity` starts from its `main.dev.ts`, because the usual program refuses every sign-in service but the real Google; no product code changed. `startProxy` was not changed: only the phone part needs other addresses.
- **Review round 1: FAIL**, 0 blockers, 2 majors, 12 minors (backlog). M-1: a failed `docker run` printed the passwords of the containers. M-2: a map tool that outlives an interrupted import was neither waited for nor named. Both repaired with tests.
- **Review round 2: PASS**, 0 blockers, 0 majors, 1 new minor (m-13, backlog).
- **Security pass, round 1: PASS**, 0 blockers, 0 majors, 1 minor (S-1, backlog). The guard refused the agent's `rm` of its scratch folder; the folder waits for the person's answer. A second system had another password than the one before (compared by checksum).
- **Tester, round 1: ACCEPTED**, 0 blockers, 0 majors, 8 minors. Seven were wording of the checklist, repaired at once because the person uses it next; F-5 is in the backlog.
- **Person's part, 2026-12-28:** parts A and B were reported "as expected". The system that was running from 15:49 UTC holds no account, sign-in, 2FA enrolment, used recovery code, complaint or file made after its start (counts in its own databases; `files` lists nothing). AC-02 is therefore **not confirmed**; the person was asked.
- 15:59 UTC: one resident session (Google stand-in, B7) is there, with a search, building pages and an opened complaint form. The staff portal was opened, no sign-in was sent, no 2FA was enrolled: A1 still not confirmed.
- 16:07 UTC: A1 and A2 confirmed by the person and by the system: 2FA enrolled, recovery codes acknowledged, signed out, signed in again with a code of the app. Open: A3, A4, B1 to B6, C.
- 16:15 UTC: the person reports P-1 (staff sign-in seems to open the residents' site) and that the other steps work. In the system: resident session since 15:58 (B7), staff session since 16:06, one complaint with one PNG; no recovery code used, no registration, no complaint taken or resolved, no video. Google Authenticator.
- P-1 withdrawn by the person: another account was still signed in there (the resident of B7). No defect.
- 16:28 UTC: in the system: a second complaint with a video (Google resident, who then deleted the account; the complaint stayed without an author), a complaint with HEIC and MP4 by the spare resident, a sign-in of the spare executor with 2FA. Asked the person: which browser, warnings, map, playing, and what was typed at the refused second step.
- **The person's part ended:** system and certificate removed by the person, checked from outside. AC-04 (c) repeated with a clean keychain: `REMOVED` twice. P-1 tried in a real browser: the sign-ins are separate.
- **S8: accepted by the human on 2026-12-28** ("accept 9e-1, commit locally"), given while the complete set ran and made to depend on its result. The set is green.
