# Tester report: stage1-human-check-system (slice 9e-1), round 1

**Verdict: ACCEPTED.** 0 blockers, 0 majors, 8 minor findings.

## 1. Build and environment

- This Mac, 2026-12-28, commit `3090a51` with uncommitted changes of the slice.
- Three systems: one made for me, one full `start` of my own (97 s), one `start` interrupted with Ctrl+C.
- Headless Chromium that accepts only the key of the system's certificate. Not Safari, not Firefox, no keychain trust.
- All accounts and data invented. No suite was rerun.

## 2. Validation: the checklist walked (C-1)

| Part     | Done                                                       | Result and friction                                                                                                                                                                                      |
| -------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0        | 0.1, 0.6 (form exists)                                     | `RUNNING`, addresses and paths printed. 0.2 to 0.5 need the person                                                                                                                                       |
| A1 to A4 | All, second system                                         | Key shown beside the picture code, 10 recovery codes, a new code accepted, a recovery code accepted once and refused the second time. Scan by a real app not tried                                       |
| E2 to E4 | With `heic-tiled.heic`, `mov-hdr.mov` and a generated JPEG | All ready, complaint sent, photos shown, the video plays. E1 needs a phone                                                                                                                               |
| B1       | Yes                                                        | Registration, link from the mailbox, password asked again, sign-in holds after reload                                                                                                                    |
| B2       | Partly                                                     | District map drawn; the building is found by search; complaint sent with photo (video covered by E2)                                                                                                     |
| B3       | Yes                                                        | Date filter, unit chosen by arrow key (two options), take, resolve with a photo and confirm                                                                                                              |
| B4       | Yes, with friction (F-1)                                   | Public page shows evidence and the video plays, signed out                                                                                                                                               |
| B5       | Yes                                                        | Platform admin signs in and opens a city page                                                                                                                                                            |
| B6       | Approximated by a 640 px window                            | Complaint form and staff card: no sideways scroll                                                                                                                                                        |
| B7       | Yes                                                        | Stand-in over `https`, fields are filled in already, "Continue" signs in                                                                                                                                 |
| C        | Sign-in of spare resident and spare executor               | Both work; the spare executor sees the queue. C1 to C4 not walked again                                                                                                                                  |
| D        | Existence only                                             | Wrong recovery code message, "Nothing found", text file refused, empty description error, priority in the queue, show and hide on complaint 100010, reopen offered on resolved complaints. All reachable |
| G2       | Mailbox read                                               | See F-2. Links in all emails are `https` with the printed addresses                                                                                                                                      |

`files` against what was sent: HEIC, location present; JPEG, absent; MOV, `hevc`, `HDR`, location present. Times and order match, no name and no coordinate. A fresh system lists no file.

No `http` or `ws` request from any application page. The only console errors and 4xx answers were the expected 401 before sign-in and on a used recovery code.

## 3. Impact regression

The diff touches test tooling and the root `package.json` only; no product code. The affected user workflows are the four commands of the tool (section 4). The backup, speed and WebKit suites that share the support code are covered by the recorded runs, not by me.

## 4. Removal and failures (C-2)

| Case                                                        | Observed                                                                                                                          | Result                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `remove` of a used system                                   | `REMOVED`, exit 0. From outside: no program, `msrp-bktest` container or volume, `.cache/try` or `MSRP try` certificate            | PASS                                  |
| Second `start`                                              | `NOT STARTED`, exit 1, same programs still running                                                                                | PASS                                  |
| Unknown argument (`remove --force`)                         | Usage line, exit 2, nothing changed                                                                                               | PASS                                  |
| Redis container of the system stopped                       | `state`: `BROKEN`, container named, exit 1                                                                                        | PASS                                  |
| `DOCKER_HOST` pointing nowhere                              | `state` `BROKEN`, `start` `NOT STARTED`, `remove` `NOT CLEAN`; all non-zero. `remove` ended the programs, the 6 containers stayed | PASS, F-5                             |
| `remove` after that                                         | `REMOVED`; a second `remove` also `REMOVED`; `state` `NOT THERE`                                                                  | PASS                                  |
| SIGINT to the process group while complaints were filled in | `NOT STARTED` after 1 s, nothing left                                                                                             | PASS                                  |
| Others' things                                              | 33 containers and 265 volumes, the same counts before the second system and at the end                                            | No sign of anything of others touched |

No false `REMOVED` was seen.

## 5. Secrets, files, documents (C-3)

- Output of `start`, `remove`, `state` and the failure cases: 0 finds of the password, the 2FA keys and the two storage keys.
- First system: 8 distinct secrets (password, 2FA keys, storage keys, secrets read from the running programs) searched in 2805 files (tracked and untracked repository files, logs, built files, the system's `home` and `tmp`). The only finds: the two storage keys in `.cache/try/tmp/bktest-*/src/bin/environments`, inside the 0700 folder, ignored by git, removed by `remove`. Not a failure of AC-NFR-01.
- Logs: no email address, token or session cookie matched.
- Built files: no development address, machine name or home path.
- `.cache/try` 0700; private file, notes, keys and logs 0600.
- Checklist and record form against spec 5.5: all parts present (phone part is a stated placeholder), columns and head as specified, every checklist step has a row in the form, person steps marked "**you**".

## 6. AC cross-check

| AC                           | Result                              | Evidence or limit                                                                                                                                                                                                                        |
| ---------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01                        | PASS                                | `RUNNING`, exit 0, printed items, `https` everywhere, reset link `https` (first system)                                                                                                                                                  |
| AC-02                        | NOT RUN                             | The person's. Not recorded as passed                                                                                                                                                                                                     |
| AC-03                        | PASS (accounts); states partly seen | All accounts of 4.6 sign in, the new executor is asked for 2FA. Open, in progress, rejected, resolved, reopened, priority, moderation seen in the applications; follow and hidden text by email and listing; "without a unit" not opened |
| AC-04 (a)                    | PASS                                | Section 4                                                                                                                                                                                                                                |
| AC-04 (b)                    | NOT RUN                             | The person's                                                                                                                                                                                                                             |
| AC-04 (c)                    | NOT RUN                             | `SIGKILL` not repeated; recorded run R-4                                                                                                                                                                                                 |
| AC-04 (d)                    | PASS                                | Section 4                                                                                                                                                                                                                                |
| AC-05 (a), (b), (c)          | PASS                                | Section 4                                                                                                                                                                                                                                |
| AC-05 (d), (e), `test:speed` | NOT RUN                             | Recorded runs                                                                                                                                                                                                                            |
| AC-06                        | PASS                                | Walk above, HEIC and JPEG lines. F-2 is the one named thing that is not there after `start`                                                                                                                                              |
| AC-NFR-01                    | PASS in what was searched           | Recovery codes not searched in files; second password not compared; authority key not checked                                                                                                                                            |
| AC-NFR-02                    | NOT RUN                             | Recorded runs                                                                                                                                                                                                                            |

## 7. Findings (all minor)

| ID  | Step                    | Steps to see it                                                      | Expected and actual                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-1 | B4, C4                  | Signed out, try to "open the resolved complaint of the private file" | The private file gives a number and an ID, and calls it `CLOSED`, not resolved. Public lists and pages show no number, the only link to a page is the category title, and the video is not in "Show evidence". After B3 there are two resolved entries and only one has the video. The person can find it by trying; say how: search the building, click the category title of the entry with the video, or open `<residents address>/complaints/<ID>` |
| F-2 | G2                      | After `start`, look in the mailbox for "new password"                | No such email exists in a fresh system (checked directly after my `start`: received, rejected, resolved, followed, access approved, confirm address). No step asks for "Forgot your password?". The person may skip reading that email; add the request to B1 or G2                                                                                                                                                                                    |
| F-3 | D2                      | In Safari, "Choose files", pick the text file                        | Not observed, needs Safari: the field has an `accept` list, so the macOS dialog is expected to grey out a `.txt`. The headless browser bypasses the dialog and shows the refusal. A file renamed to `.jpg`, or dropping the step's text file, would be needed                                                                                                                                                                                          |
| F-4 | 0.3, 0.5                | Open the private file or import the certificate by a file dialog     | Both are under `.cache`, a hidden folder; the checklist does not say to press Command+Shift+. or how to open the path                                                                                                                                                                                                                                                                                                                                  |
| F-5 | `remove` with no Docker | See section 4                                                        | Ends `NOT CLEAN` with reasons, but does not say "start Docker and run `remove` again". Afterwards `state` says "its start did not end", which is not what happened                                                                                                                                                                                                                                                                                     |
| F-6 | 0.6 and "How to answer" | Look for where to write                                              | Neither the checklist nor the output of `start` names `reviews/human-check.stage1-human-check.md`                                                                                                                                                                                                                                                                                                                                                      |
| F-7 | B2                      | "find the building on the map"                                       | The building has no address and no label on the map; the way to it is the search field ("вулиця ..., NN"), with many near-identical results told apart by district and "(n of m)"                                                                                                                                                                                                                                                                      |
| F-8 | C1                      | "Steps B1 to B5 again"                                               | C1 does not say to invent a different address from B1                                                                                                                                                                                                                                                                                                                                                                                                  |

## 8. Product defects outside this slice

None found. Observation only: public complaint lists and the public complaint page show no complaint number.

## 9. SPEC-ISSUEs

None new. G-10 of the test plan is answered: `files` names a phone's video `MOV`, which spec 4.7 does not list.

## 10. Not checked

Real Safari and Firefox, certificate trust, an authenticator app, a phone, a screen reader; the Ukrainian wording; C-4; resolve without a photo, saving the moderation decision and submitting a reopening (only offered controls seen); C1 to C4 in full; R1 to R4 with a trusted certificate; `SIGKILL`, busy port, missing map file, hanging Docker.

## 11. State left behind

- No system runs. Last command: `pnpm try:system remove`, `TRY SYSTEM: REMOVED`, exit 0.
- `reviews/human-check.stage1-human-check.md` has the "Built:" line of my `start` (written by the tool); the next `start` replaces it.
- No other repository file was changed by me besides this report.
- In `/private/tmp/claude-501/s/779546237886/scratchpad/tester`: I first made helper files by shell. The guard hook then blocked an in-place edit and a deletion, so later scripts ran from standard input and nothing was deleted. Left there: `newkey` (mode 0600) and `a1.png` (picture code), a 2FA key of the first, removed system; both useless now and safe to delete.
