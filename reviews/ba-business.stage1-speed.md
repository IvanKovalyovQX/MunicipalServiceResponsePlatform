# Business analysis: stage1-speed (slice 9c)

Date: 2026-12-27. Lens: requirements. Mode: analysis only; nothing was started or measured.

**Verdict: MINOR QUESTIONS.** The limits are clear and the product probably meets them, but "all reads" is not true of today's scripts: **18 of the 36 reads that count are measured by a script in the repository, 5 were measured once by hand, 13 never.** One slice of 11 criteria is enough; no split is needed.

## 1. Inputs

- Task text with D-7 and D-8. `reviews/reconcile.stage1-check.md` is closed to this agent by the pipeline guard, so both decisions are taken from the task text; `docs/specs/stage1-backup/spec.md:33-34` repeats them briefly and agrees.
- `docs/app-core`: `REQUIREMENTS.md`, `TESTING.md`, `SLICES.md`, `README.md`, parts of `ARCHITECTURE.md`. `docs/PROJECT-SPECIFICATION.md` (sections on residents, outages, performance).
- `packages/contracts/openapi/api.yaml` (all operations), `internal.yaml` (list of reads), `tests/api/src/permissions/matrix.ts` (who may read what).
- `tests/perf`: the seven scripts that measure reads or the map, and the shared data module. Of the emails and overdue scripts only the beginning; of the submission script nothing beyond its header line.
- Accepted criteria, traceability and performance reports of the steps that cite NFR-04, NFR-05, NFR-06 or PRT-04, and the tests named in section 2.

## 2. Requirement quality

| Requirement                    | Assessment                                    | Reason                                                                                                                                                                                 |
| ------------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-04                         | Ambiguous                                     | "95% of API read requests" can mean all requests together or each read. "File downloads" is not defined. Load and volume are settled by D-8                                            |
| NFR-05                         | Ambiguous                                     | Connection is settled (D-7). "Interactive", the device, the districts and the number of tries are not in the requirement; only DF-24 and AC-NFR-02 of `stage1-map-objects` define them |
| NFR-06                         | Clear for email; not applicable for analytics | Analytics does not exist before stage 2                                                                                                                                                |
| PRT-04                         | Clear as built                                | `PROJECT-SPECIFICATION.md:174`: the resident sees the change **on the next read**. The requirement does not say that an open page changes by itself                                    |
| "One command" (`SLICES.md:48`) | Incomplete                                    | Not said: what it prepares, on which data it may run, what it prints, how it says "failed"                                                                                             |

### NFR-06: existing evidence is enough

| Situation                                                                                         | Evidence                                                                      |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Submitting while events cannot be sent                                                            | `services/complaint-service/test/integration/service/broker-outage.spec.ts`   |
| Closing in the same situation                                                                     | `services/complaint-service/test/integration/faults/close-outages.spec.ts:90` |
| Emails arrive once after an outage of mail server and broker                                      | `services/notification-service/test/integration/complaint-retry.spec.ts:35`   |
| All together: mail server, `notification-service` and broker stopped; submitted, closed, rejected | By a tester, `reviews/test-a.stage1-emails.md:22` (AC-07 PASS)                |

Two limits to write beside the trace: the analytics half is open until stage 2; and a new resident with a password cannot submit during an email outage, because the address must first be confirmed (AUTH-02).

### PRT-04: evidence is nearly enough

| Change                       | Does a test read it as the resident?                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Closed                       | Yes, through the whole system: `tests/api/src/staff-close.spec.ts:23`                                                                              |
| Rejected                     | Yes: `services/complaint-service/test/integration/service/staff/reject.spec.ts:13`, `tests/api/src/admin-reasons.spec.ts:104`                      |
| Taken, returned, transferred | I found no test in which staff act and the resident then reads the new state. `history.spec.ts:62` only shows that a saved "in progress" is listed |

No test title names PRT-04 (`SLICES.md:97`). See Q-7.

## 3. Which reads count

The contract has 38 `GET` operations. Proposed rule: **a read is a `GET` of the public API that answers with data.** That leaves 36. It does not matter whether the answer contains links to files.

Not counted:

| What                                                  | Why                                                                        |
| ----------------------------------------------------- | -------------------------------------------------------------------------- |
| Photos, videos, previews                              | File downloads: the browser gets them from the file storage by a link      |
| Map tiles                                             | Also files from the storage. They count in NFR-05                          |
| Files of the three applications                       | Not the API. For the resident application they count in NFR-05             |
| `GET /auth/google`, `GET /auth/google/callback`       | They only send the browser on, and the second waits for Google             |
| 9 `GET` operations between services (`internal.yaml`) | Nobody outside calls them. Those behind a public read are part of its time |

**State today:** S = a script in `tests/perf` measures it. H = measured once by hand, in a report only. N = never measured, as far as I found.

| Who may read                      | Reads (without `/api/v1`)                                                                                      | State |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----- |
| **Guest**, and so everybody (13)  | `/objects/search`, `/objects/{id}`, `/objects/{id}/segments`, `/objects/{id}/nearby`                           | S     |
|                                   | `/objects/{id}/complaints`, `/complaints/{id}`                                                                 | S     |
|                                   | `/cities/{id}/categories`, `/cities/{id}/units`, `/cities/{id}/limits`                                         | S     |
|                                   | `/cities`, `/cities/{id}/districts`                                                                            | H     |
|                                   | `/cities/{id}/rejection-reasons`, `/auth/providers`                                                            | **N** |
| **Resident** (8)                  | `/me/complaints`, `/me/complaints/{id}`, `/me/similar-complaints`, `/media`, `/media/{id}`                     | S     |
|                                   | `/me`                                                                                                          | H     |
|                                   | `/complaints/{id}/subscription`, `/me/followed-complaints/{id}`                                                | **N** |
| **All staff** (4)                 | `/staff/complaints`, `/staff/complaints/{id}`                                                                  | S     |
|                                   | `/staff/me`                                                                                                    | H     |
|                                   | `/staff/complaints/units`                                                                                      | **N** |
| **Executor** only (2)             | `/staff/media`, `/staff/media/{id}`                                                                            | **N** |
| **Portal admin** only (1)         | `/staff/moderation`                                                                                            | S     |
| **Portal and platform admin** (2) | `/staff/accounts`                                                                                              | S     |
|                                   | `/staff/access-requests`                                                                                       | H     |
| **Platform admin** only (6)       | `/admin/cities/{id}/categories`, `/departments`, `/routing-rules`, `/units`, `/settings`, `/rejection-reasons` | **N** |

Totals: S 18, H 5, N 13. The task names five roles; there is a sixth, the **controller**, who reads the complaint list and card of a whole city. No script signs in as a controller. The list of a portal admin covers the same city, so this is a small risk, but it should be said in the record.

## 4. Gaps and conflicts (main list)

| #    | Severity | Finding                                                                                                                                                                                                                                                                                                                                          | Evidence                                                         |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| G-1  | High     | **"All reads" and "with the existing scripts" do not fit together.** 18 of 36 reads have no script. D-8 can only be met if scripts are extended                                                                                                                                                                                                  | Section 3                                                        |
| G-2  | High     | **The mix of 30 has no script and no definition.** The only mix so far was run by hand, with five kinds of map reads. Not decided: which reads, in what shares, whether the 500 ms limit applies                                                                                                                                                 | `reviews/nfr-performance.stage1-map-objects.md`, "Mixed traffic" |
| G-3  | High     | **Nobody has said what happens when a limit is missed.** `TESTING.md` 7 makes the NFR-04 load test blocking before a release; `SLICES.md` does not say whether 9c repairs the product                                                                                                                                                            | `TESTING.md:157`                                                 |
| G-4  | High     | **One command could touch working data.** The complaint scripts refuse a database that is not disposable, but `media-reads.mjs` uses the database `media` by default, the one of development, and writes and deletes there. The complaint scripts leave their data behind                                                                        | `complaint-data.mjs`, `connect`; `media-reads.mjs`               |
| G-5  | High     | **The scripts need different starting states.** The moderation script demands an empty complaint database and 100,000 complaints that all wait; the resident and staff scripts each add 100,000 of another composition. The map needs Kyiv, while the test stack holds only invented cities. "100,000 complaints" does not say which composition | Script headers; `tests/api/stack/prepare.ts`                     |
| G-6  | Medium   | **An empty or easy answer could pass.** `map-reads.mjs` does not check that something was found, and measures a short street instead of the one with most sections (finding PERF-2, still in the code)                                                                                                                                           | `map-reads.mjs`; `nfr-performance.stage1-map-objects.md`, PERF-2 |
| G-7  | Medium   | **The map result is out of date.** It was measured on 2026-12-24 (1.9 to 2.2 s). Four later commits changed the resident application or the map                                                                                                                                                                                                  | `git log -- apps/citizen-web packages/map`                       |
| G-8  | Medium   | **The map pass rule is softer than the requirement.** The script takes the middle of three loads, so one load above 3 s goes unnoticed. The requirement names no share of loads                                                                                                                                                                  | `map-open.mjs`, `median`                                         |
| G-9  | Medium   | **NFR-05 has no place in the release rules.** `TESTING.md` 7 asks before a release only for NFR-04, and does not say who runs it, with which command, or where the result is kept                                                                                                                                                                | `TESTING.md:157`                                                 |
| G-10 | Medium   | **"Before launch" and "on this computer" are different promises.** `REQUIREMENTS.md` section 11 wants load measurements before launch. A result from one laptop is evidence for stage 1, not for the real servers. The record must say so                                                                                                        | `REQUIREMENTS.md`, section 11; D-8                               |

### Lower-priority notes

- Wrong or refused answers: the scripts count them as errors and fail. Keep this; a quick error must not count as a quick read.
- The number of requests differs (100 or 200 for each read). One number, 200, makes results comparable.
- The weak connection of 1.6 Mbit/s is in no document I read except the task text. Its upload speed and delay are not given; proposed: the same 1.5 Mbit/s and 170 ms.
- The map script uses a phone-sized window on a computer's processor. A slow phone was only approximated earlier (2.2 to 2.4 s). A real phone is slice 9e.
- 100 identical searches at the same moment gave 630 ms. That is above the agreed load, so it is not a failure; it belongs to "before launch", with the missing limit on searches.
- `services/complaint-service/test/integration/faults/unfinished.spec.ts:118` is titled NFR-05 but tests recovery after a crash. A report "requirement to tests" would count it wrongly.
- `.claude/CLAUDE.md` still says that `docs/PROJECT-SPECIFICATION.md` does not exist yet. It does.

## 5. Task against the specification and the code

| Point                | Finding                                                                                                                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New                  | One command, the mix of 30, 18 reads in scripts, the weak connection, a kept record                                                                                                                                                                         |
| Already there, reuse | The seven scripts, the shared data module, the clean test stack, the definition DF-24                                                                                                                                                                       |
| Do not rebuild       | NFR-06 tests; submission, email and overdue measurements (these are not reads)                                                                                                                                                                              |
| Drift                | `PROJECT-SPECIFICATION.md:593` gives true figures for their dates, but does not say that 13 reads were never measured or that the map figure is older than most of the resident application. The code is right; the text needs new figures after this slice |
| Drift                | `SLICES.md:97` calls PRT-04 uncovered, while the specification describes it in line 174. The specification is right; the gap line can be closed with the trace                                                                                              |

## 6. Decisions needed

**Q-1. What must stay under half a second?**
A. Each kind of read on its own: of 200 requests for it, at least 190 are faster than 500 ms.
B. All requests together.
**Recommended: A.** All accepted steps did it this way. With B, many quick answers can hide one slow screen. Either way the 36 reads of section 3 count, and files, map tiles and the two Google redirects do not.

**Q-2. What is "a mix of 30", and does the limit apply to it?**
A. 30 requests are always under way, spread over all 36 reads, only reading. Each read must still keep the 500 ms.
B. The same, but the result is only written down.
C. Submitting and closing run beside the reads as well.
**Recommended: A.** It is the closest to a busy day and still a clear yes or no. B could show a slow system and still pass. C tests more than NFR-04 asks and is better done on the real servers.

**Q-3. When do we call the district map "interactive"?**
A. As accepted in step 2: buildings and streets are drawn, and the first tap is answered, which means the map moves closer.
B. Only when a building has been tapped and its window is open.
**Recommended: A.** It keeps results comparable. A district opens too far out to choose a building, so B always includes a second tap and the person's own time. You can check A yourself: open a district address, tap as soon as shapes appear, and see the map move closer.
It covers all ten Kyiv districts, opened directly by address, in a phone-sized window (360 x 740). The page of the whole city is not included.

**Q-4. How many tries, and which one counts?**
A. Five loads for each district; the middle one must be within 3 s, and the slowest is written down.
B. Three loads, the middle one counts (as today).
C. Every load must be within 3 s.
**Recommended: A.** One disturbance on the computer does not spoil the result, and a slow load is still seen. C is stricter but can fail for reasons outside the product.

**Q-5. What if a limit is missed?**
A. The command says "failed". A small repair inside one service or the resident application is made in this slice. Anything larger comes back to you with the figures.
B. Only write it down.
C. Always repair it here, whatever it takes.
**Recommended: A.** B would leave a rule that blocks a release open. C has no end that can be planned. The limit itself is never changed to get a pass.

**Q-6. Who runs it, when, and what remains?**
A. The person who prepares a release runs it by hand before every release, on a computer that is otherwise idle. The result goes into one page in `docs/app-core`: date, version, computer, amount of data, every figure, passed or failed. `TESTING.md` 7 then names the command and also NFR-05.
B. The same, but the result stays only in `reviews/`.
C. Automatically every night.
**Recommended: A.** It matches how going back one version is recorded. C needs a permanent build computer, which does not exist yet and would give other figures.

**Q-7. PRT-04: only point to existing tests, or add one?**
A. Point to them, and add one short test: staff take, return and transfer a complaint, and the resident's next look shows it.
B. Only point to them, and write down that these three changes have no such test.
**Recommended: A.** It closes the gap for good at little cost. B is enough if you want this slice to contain measurements only.

**Taken as given unless you object:**

- D-8 allows existing scripts to be extended and missing reads to be added; otherwise "all reads" cannot be met (G-1).
- The command prepares its own data and never uses working data (G-4).
- "100,000 complaints" is the total while a read is measured. The moderation list keeps its hardest case, in which all of them wait.

## 7. Proposed slice: 11 criteria

| #   | Criterion (short)                                                                                                                                                                                                                                         | Source                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 1   | One documented command prepares its data, measures the reads and the map, prints one summary, and ends with "passed" or "failed" that a program can also read                                                                                             | `SLICES.md`            |
| 2   | It uses only data made for it. It refuses to start on working data, and working data is the same before and after                                                                                                                                         | G-4                    |
| 3   | With 100,000 complaints and Kyiv, each of the 36 reads is requested 200 times, 10 at a time, by a role that may read it. For each, at least 95% are under 500 ms and there is no error                                                                    | NFR-04, D-8            |
| 4   | The complaint list is measured for executor, portal admin and platform admin; first and tenth page for the long lists; the known heavy cases stay (each filter, common search words, the street with most sections, the card with 6 files and 50 entries) | NFR-04                 |
| 5   | With a mix of 30 over all 36 reads, each read keeps the same limit, without errors or refused database connections                                                                                                                                        | NFR-04, D-8, Q-2       |
| 6   | A read that is in the contract but not in the measurement makes the command fail and is named; so does an answer that is empty where data is expected                                                                                                     | G-1, G-6               |
| 7   | On the agreed 4G, with an empty cache and today's production build, each of the ten Kyiv districts is interactive within 3 s                                                                                                                              | NFR-05, D-7, Q-3, Q-4  |
| 8   | The same is measured at 1.6 Mbit/s and written down; it cannot make the command fail                                                                                                                                                                      | D-7                    |
| 9   | A made-up slow read, and a map that does not answer a tap, each make the command fail                                                                                                                                                                     | Proof that it can fail |
| 10  | The record of one full run is kept with the facts of Q-6 and says that it is no proof for the real servers. `TESTING.md` 7 names command, person, time and record                                                                                         | Q-6, G-9, G-10         |
| 11  | NFR-06 and PRT-04 are traced to named tests, with the stated limits; PRT-04 as decided in Q-7. The two lines in `SLICES.md` and the specification are updated                                                                                             | NFR-06, PRT-04         |

**If more is needed** (for example, a larger repair after a missed limit), split along the two requirements: first the reads (1 to 6, 9 to 11), then the map (7, 8 and its part of 1, 9 and 10). I do not recommend splitting now.

**Must stay out:** analytics and exports (stage 2); map editor, documentation editor and audit log (stage 3); production-like hardware, long or growing load, a limit on searches, metrics and alerts (before launch); a real phone (9e); other browsers (9d); speed of uploading, converting, submitting and emails; new speed features without a missed limit.

## 8. Top risks

1. A pass that proves less than it says: missing reads, empty answers, old map figures (criteria 3, 6, 7).
2. Working data changed by a measuring script (criterion 2).
3. The slice grows without an end if a limit is missed (Q-5).
4. Results that change with the state of the computer, such as battery or other programs (Q-4, Q-6).
5. A laptop result later taken as a promise for the real servers (criterion 10).

## 9. Not inspected

The reconciliation document (closed to this agent) and the other analyst's report (not read). Service code and database queries behind the 13 unmeasured reads. Whether all scripts still run after the later slices. Free memory and time needed for a full run. The older performance reports in full; the 13 "never" are those I found in no script and in no performance report by search.
