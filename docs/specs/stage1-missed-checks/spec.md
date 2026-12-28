# Specification: stage1-missed-checks (slice 9d-1)

Date: 2026-12-28, code at `c2acb78`. Tier: Standard, with a security pass and an accessibility pass.

Sources: `reviews/ba-business.stage1-missed-checks.md` (BA), `reviews/ba-technical.stage1-missed-checks.md`, `reviews/reconcile.stage1-missed-checks.md`, the locked criteria and the specifications, risk triages and test plans of `stage1-moderation` (6b) and `stage1-admin-reasons` (8b-2), `REQUIREMENTS.md`.

## 1. Goal and user value

Residents, city staff and admins rely on moderation, reopening and the rejection reasons, which were accepted with a part of their planned checks never run. This slice runs those checks on the running system and repairs or records what they find, so that the team knows whether hidden content stays hidden and the screens work for the people who use them.

## 2. Scope

**In scope**

- 6b: AC-43 to AC-54 on the running screens; the help steps of AC-56.
- 6b security: real decisions seen by every role; the real 10 minutes of an old file link (AC-16, AC-35); cache headers of file answers; a second person in the same tab.
- 6b accessibility: the whole keyboard walk (AC-NFR-03), 200% zoom, axe on the running screens.
- 8b-2: the reasons page end to end; the staff rejection form that is open while an admin renames or disables the chosen reason; an email sent after a rename; a narrow accessibility pass.
- Repairs within the limits of section 4.5, and the written record of section 4.4.

**Out of scope**

- 9d-2 (`stage1-browsers`): Firefox, WebKit, stories used in both languages.
- A real screen reader (6b AC-NFR-04) and a real phone (9e). Snapshots, release rules, traceability of 6b (9f).
- New features. Repeating criteria already proven, including 6b AC-01 to AC-42 through the API, speed, log scan, going back one version, and 8b-2 AC-09 and AC-10.
- A new code review of 6b or 8b-2: only the fixes of this slice are reviewed.

## 3. Decisions

Gate 1, 2026-12-28: "agree with all eight recommendations, nobody uses a 6a installation". M-n is the ID in the reconciliation.

| ID   | Source             | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | M-1                | 9d is split: 9d-1 (this slice), then 9d-2 (`stage1-browsers`)                                                                                                                                                                                                                                                                                                                                                                             |
| D-02 | M-2                | Only what was never run and not covered since is checked, as listed in section 2                                                                                                                                                                                                                                                                                                                                                          |
| D-03 | M-3                | 6b AC-41 (P1, upgrade of a 6a installation) is a recorded exception, not a check: nobody uses such an installation                                                                                                                                                                                                                                                                                                                        |
| D-04 | M-4                | Blockers and small majors in the closed steps are repaired here (one application or service; no change of a contract, migration, permission or approved text); minors go to the backlog. One full round and one recheck of the repaired points only. Ask the human when there are more than five blockers and majors together, when a finding returns or when one is still open after the recheck. A larger major is brought to the human |
| D-05 | M-5                | 9d-2: WebKit sign-in over a local `https` address, for the browser tests only. Not used here                                                                                                                                                                                                                                                                                                                                              |
| D-06 | M-6                | 9d-2: the nine main journeys must pass in both browsers, the other eight are recorded. Not used here                                                                                                                                                                                                                                                                                                                                      |
| D-07 | M-7                | 9d-2: every story with actions in `uk` and in `en`, in the usual command. Not used here                                                                                                                                                                                                                                                                                                                                                   |
| D-08 | M-8                | 9d-2: Firefox is allowed to run on this computer; the steps for macOS come with 9d-2. Not used here                                                                                                                                                                                                                                                                                                                                       |
| D-09 | Gate 2, 2026-12-28 | Every download of a stored file says `Cache-Control: no-store`, so that a link older than 10 minutes shows nothing, also in the browser that loaded the file before. Fails today, because stored files carry no cache header; the repair is small and in `media-service` only. A failure is a major                                                                                                                                       |

Also settled in the reconciliation: one acceptance tester for what remains of 6b and 8b-2, plus the security and accessibility passes. `SLICES.md` allows the checks and small repairs of blockers and majors in the closed steps for this slice, although its rule 2 closes them.

## 4. Functional behavior

The expected product behaviour is that of the locked criteria of 6b and 8b-2 and of `REQUIREMENTS.md` (PRV-01 to PRV-04, PRV-06, LIF-07, LIF-09, LIF-10, HIS-04 to HIS-07, ROLE-01, ROLE-02, ADM-08, ADM-10, NOT-03, NFR-01 to NFR-03, DOC-02, DOC-03, DOC-05). This slice adds no product behaviour.

### 4.1 Single checks of the record

| Criterion            | Single checks                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| AC-01                | 6b AC-43, AC-44, AC-45                                                                               |
| AC-02                | 6b AC-47, AC-48, AC-49, AC-50, AC-51, AC-52                                                          |
| AC-03                | 6b AC-46, AC-53, AC-54, AC-NFR-06, S-EXPLORE (3 charters)                                            |
| AC-04                | 6b AC-56 steps, for each of 3 articles in `uk` and `en`                                              |
| AC-05                | S-MARKUP, S-ROLES (10 viewers x states s1 to s5), S-TAB (resident after resident, staff after staff) |
| AC-06                | 6b AC-16 old link, 6b AC-35 old link, S-CACHE                                                        |
| AC-07                | 8b-2 AC-01, AC-03, AC-07 on screen                                                                   |
| AC-08                | 8b-2 AC-02, AC-04, AC-05 open form, AC-05 email, AC-06 open form, AC-08                              |
| AC-NFR-01            | 6b AC-NFR-03, for each of 8 screens                                                                  |
| AC-NFR-02            | 6b AC-NFR-05 zoom, axe and announcements on the running screens of 6b                                |
| AC-NFR-03            | 8b-2 AC-NFR-01                                                                                       |
| AC-09 (entries only) | 6b AC-41 `exception`; 6b AC-NFR-04 is a note, open for 9e, not a result                              |

### 4.2 Test system

- Disposable copies with their own databases, broker space, buckets, ports, accounts and invented data, at most two at a time, the security pass never on the same copy as another pass, with a control page (calls as a chosen person, test clock, fault proxy, stop and start of a service, reading of tables and events, writing only where a referenced criterion prepares its data by hand (6b AC-45, 8b-2 AC-07), the email stub, reset to a fresh seed). Never the shared development data or a shared environment. Files `.env` are not read; credentials come from named test variables and appear in no report.
- The repository has no command for such a copy; earlier slices built the tools outside it. Building them again is part of this slice, and no secret is committed with them.
- A copy sets every address of a database, the broker, Redis, storage and email itself and does not start when one equals that of the development system: a variable that is not set would be taken from `.env` by the services. `pnpm env:start` is not used, because it also publishes map tiles.
- The computer is kept awake during the round. After a sleep the case is repeated.
- Copies are started one after another, at most two at a time (database connections), and not beside `test:api`, `test:e2e` or story runs.
- Decided data is made through the applications' routes or the repository's seed code. If the guard refuses a command, it is reported; it is not worked around.
- 8b-2 reasons cannot be deleted: each tester has an own copy or city, reset before a criterion that counts them.

### 4.3 Where later accepted criteria win

| Later criteria                                   | Effect on the checks                                                                                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7b AC-08                                         | The staff list and card also show "Priority" and the deadline (screens of 6b AC-51, AC-54). This is expected                                                               |
| 7b AC-10                                         | A reopened complaint loses the priority mark and gets a new deadline (screens of 6b AC-49, AC-54)                                                                          |
| 8c-1 AC-01 and the "Help" link on portal screens | The waiting list, lists and card have one more control; it is part of the keyboard walk                                                                                    |
| 8c-1 AC-08                                       | The three complaint articles have more sections and are read in the portal "Help"; 6b AC-56 is walked on the current articles, for the moderation and reopening steps only |
| 8c-2 AC-01                                       | The panel header of the five city pages has a "Help" link; the five city links of 8b-2 AC-02 are unchanged                                                                 |
| 7a                                               | The rejection emails have the texts of 7a; 8b-2 AC-03 and AC-05 decide which reason name they carry                                                                        |

A difference not in this table is a finding, unless the tester names the accepted later criterion that requires it; the record then names it too.

### 4.4 The record

`reviews/checks.stage1-missed-checks.md`, written by the orchestrator from the pass reports: one row per single check of section 4.1 with result, date, commit, pass (acceptance, security, accessibility) and evidence (what was done and seen: status, text on screen, screenshot file, header line, axe output, email subject and body line). Evidence holds no password, token, code or signed link: a link is written without its query string.

| Result      | Meaning                                                     |
| ----------- | ----------------------------------------------------------- |
| `passed`    | Holds as written                                            |
| `repaired`  | Failed, fixed here, the recheck passed                      |
| `backlog`   | A minor (or a major the human moved out), with its ID       |
| `exception` | The human decided that it is not done; their words and date |

A check that could not be run has none of these results: it goes to the human.

### 4.5 Findings, repairs and the end (D-04)

| Class   | Definition (BA 4.3)                                                                                                   | What happens                                                                                                                                              |
| ------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blocker | A P1 criterion of 6b or 8b-2 fails, hidden or personal data gets out, data is lost, a main journey cannot be finished | Repaired here                                                                                                                                             |
| Major   | A P2 criterion fails, or a realistic action gives a wrong result                                                      | Repaired here if small: one application or service, no change of a contract, migration, permission or approved text. A larger one is brought to the human |
| Minor   | Everything else                                                                                                       | `reviews/backlog.stage1-missed-checks.md`, not repaired                                                                                                   |

- Restoring a visibility or access rule that 6b already approved is a repair, not a change of permission. A different rule goes to the human. A repair in visibility, access, sessions or file links is reviewed independently and checked again by the security pass.
- Each repair has a test that fails without it, at the lowest layer that proves it; only the fix is reviewed.
- One full round, then one recheck of the repaired points only, with no new exploring.
- Stop and ask the human: more than five blockers and majors together; a finding returns; one is still open after the recheck.
- Already known and not reported again, unless one breaks a P1 or P2 criterion: 6b backlog B-1 to B-6; 8b-2 backlog B-01 to B-05; 7b O-2 (old success message on the staff card); 8b-1 B-11 ("Reopen" on a closing from before reopening existed).
- The slice ends when every single check has a result and no blocker or major is open without a decision of the human. Zero remarks are not required.

## 5. Technical design

- No planned change of product code, data model, API, events, configuration or migration. No module boundary, public contract or data ownership changes.
- A repair stays in one of `apps/service-portal`, `apps/citizen-web`, `apps/admin-panel`, `complaint-service`, `catalog-service`, `media-service` or `notification-service`, with its tests. Shared packages: OI-03.
- Permissions, cookies, the domain's status rules and the invariants of `app.md` stay as they are.
- Outputs: the record, the backlog file, the pass reports, any repair with its test. After acceptance `ba-spec-update` corrects what `PROJECT-SPECIFICATION.md` says about unchecked behaviour of 6b and 8b-2.
- Rollback: a repair is an ordinary commit that can be reverted; there is no data change.

## 6. Non-functional requirements

| Area          | Target                                                                                                                                                                                     | Criteria               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| Accessibility | Every control of the screens reachable by keyboard, focus never on the body; no horizontal scrolling at 1280 px and 200% zoom (6b) and at 360 px (8b-2); no axe WCAG 2.2 A or AA violation | AC-NFR-01 to AC-NFR-03 |
| Security      | No hidden or undecided content to a viewer without the right; old link refused after 10 minutes; `no-store` on API answers with links                                                      | AC-05, AC-06           |

## 7. Open items

| ID    | Question                                                       | Resolution                                                     |
| ----- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| OI-01 | Which cache behaviour of file downloads is expected?           | Decided at Gate 2 as D-09: repaired before the round           |
| OI-02 | Definitions of the classes; a blocker beyond the repair limits | Those of section 4.5; such a blocker is brought to the human   |
| OI-03 | Repairs in `packages/ui` or `packages/i18n`                    | Brought to the human before they are made                      |
| OI-04 | Charters, markup, texts and announcements                      | In the slice: never run and not covered, so D-02 includes them |

## 8. As built

Accepted by the human on 2026-12-28. All 45 checks have a result in `reviews/checks.stage1-missed-checks.md`: 41 passed, 4 repaired; 6b AC-41 is an exception.

- **D-09:** `media-service`, `s3-storage.ts`: every file link is signed with `response-cache-control=no-store`, so it also covers files stored earlier.
- **A-1:** `citizen-web`, `complaint-pages.tsx`: when the session ends on a page of the resident and the focus is lost, the heading takes it.
- **A-2:** `packages/map/src/map.css`: the focus frame lies inside the map. Agreed by the human as a repair in shared code (OI-03); it covers the staff card, the city map and the district map.
- **A-4:** `admin-panel`, `reasons.tsx`: when the list cannot be read and the button that opened a dialog is gone, the heading takes the focus.
- **Test only:** `tests/api/src/admin-reasons.spec.ts` waits for the receipt email before the rejection.

Nothing else in the product changed: no contract, permission, setting or migration. 13 minors are in `reviews/backlog.stage1-missed-checks.md`.
