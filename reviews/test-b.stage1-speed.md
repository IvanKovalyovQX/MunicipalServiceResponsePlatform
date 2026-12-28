# Acceptance, tester B: stage1-speed (slice 9c), round 1, targeted rerun

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. Minors: 7.

## 1. What was checked

- Date 2026-12-28, working tree on `4f272ec` with uncommitted changes.
- Documents and files only. No application, browser, `pnpm test:speed` or containers were started, and no `.env` was read. `docker ps -a`, `ps` and a listing of the temporary folder were read to see the present state.
- Command claims were checked against the sources of the command (`tests/perf/speed/`, `tools/backup/test/support/`), by reading, not by running.
- Record compared: `.cache/speed/2026-12-28T08-17-15-120Z/record.md`.

## 2. AC-08: PASS

| Point | Result | Evidence |
|---|---|---|
| Figures of section 3 equal the record | PASS | `diff` of all table rows (140 lines, spacing of the columns normalised): no difference. Other text: the only difference is `Verdict: \`SPEED: PASSED\`` against `SPEED: PASSED` |
| Nothing measured or measuring changed after the run | PASS | `find apps services packages tests/perf tools/backup/test/support infra package.json turbo.json pnpm-lock.yaml pnpm-workspace.yaml -newer <08:17:15 UTC>` (the start of the run, not only the writing of the record), without `node_modules` and `.turbo`: empty |
| Date, commit, uncommitted changes, computer, power, load, amounts of data | PASS | First table of section 3 |
| Every read, every district, slowest load of each | PASS | 36 distinct operations alone (with variants), 36 rows in the mix, 10 districts with a "Slowest" column |
| Peak of connections beside 100 and 105; time of each stage; verdict | PASS | 77 / 100 / 105; nine stages; `SPEED: PASSED` |
| This computer only, no proof for real servers, what the mix does not exercise | PASS | Section 2 |
| No password, token, cookie or address | PASS | `grep` of `SPEED.md` for these words and for email addresses: no match; the record is the same text |
| `TESTING.md` section 7 | PASS | Names the person, `pnpm test:speed` by hand before each release, NFR-04 and NFR-05, `SPEED.md` |

Figures and verdict agree: highest p95 alone 266.3 ms and in the mix 302 ms (limit 500 ms), errors 0 everywhere, at least 200 requests for every read, highest "Usable" 2.19 s (limit 3 s). The weak connection (5.23 to 6.69 s) is over 3 s, and section 2 says it is only written down. Stage times add up to about five minutes, as section 1 says.

## 3. AC-09, document part: PASS

| Claim in `traceability.md` | Test exists with that title | Shows it |
|---|:-:|---|
| Take, return, transfer: `status-seen.spec.ts` | Yes | Yes. The own page reads OPEN, IN_PROGRESS, OPEN, IN_PROGRESS, OPEN; the resident only reads |
| Close: `staff-close.spec.ts`, AC-28 | Yes | Yes. `own.status` is `CLOSED` |
| Reject: `admin-reasons.spec.ts`, AC-03 | Yes | Yes for what is written (the author reads the rejection reason). See R6 |
| NFR-06 submit while the broker is down: `broker-outage.spec.ts` | Yes | Yes. 201, no event, then one event after the broker is back |
| NFR-06 emails arrive once: `complaint-retry.spec.ts` | Yes | Yes. Broker and mail server down, then 3 and 2 emails. The events are published by the test |
| NFR-06 complaints stay public: `dependency-down.spec.ts` | Yes | Reading only, with `identity-service` stopped and a stand-in for `complaint-service`. See R5 |
| Analytics stage 2; API-16 gap for 9f | n/a | Both written |

The API test itself was not run here; it is recorded separately.

## 4. As the person who prepares a release

- **Start to end:** can be followed. The commands are real: `test:speed` (root), `infra:up` (root), `perf-tests exec playwright install chromium` (package and binary present), `backup test:stack down <name>` (script present; the name `speed-<8>` passes its check; it removes the six containers, including the scanner, and both volumes). The exit codes in the table equal `verdictOf`. The image names and the map files are there as described.
- **Failed run:** clear for a missed limit. Less clear for a failure before anything is measured (R2).
- **Killed run:** the removal command works. The statement about how the person learns of leftovers is wrong for a computer that went off (R1).
- **Proof about real servers:** hard to mistake when `SPEED.md` is read: section 2 starts with "This computer only" and names the open load measurement. See R4 for `TESTING.md`.
- Present state: no `msrp-bktest-*` container or volume and no process of a run is left.

## 5. Defects (all minor, none blocks)

**R1. minor, `SPEED.md` section 1, killed run.** "If the run was killed, or the computer went off, its containers can be left. The next run then refuses to start and names one of them." `checkDocker` (`tests/perf/speed/checks.ts`) asks `docker ps` without `-a`, so it sees running containers only. The containers are started without a restart policy, so after the computer went off they are stopped: the next run does not refuse, and the stopped containers and the two volumes (100,000 complaints) stay unnoticed and use Docker space. Expected: the page tells the person to look with `docker ps -a` after such a case, without waiting for a refusal. For a killed command with containers still running the sentence is right. Found by reading, not reproduced.

**R2. minor, `SPEED.md` section 1, record after a run.** "Then copy `.cache/speed/<run>/record.md` into section 3" reads as true for every last line. A run stopped with Ctrl+C, or failed in the checks or the preparation, writes no record (`cli.ts`); only the lines on the screen remain. A `PARTIAL` run writes a record that must not go into section 3, and the page does not say so here.

**R3. minor, `SPEED.md` sections 1 and 4.** "add the run before it to section 4" does not say what to add (the whole record of about 150 lines, or date, commit and verdict). Section 4 has no form to follow.

**R4. minor, `TESTING.md` section 7.** The table still lists "load test for NFR-04" as blocking before release, and the paragraph below says `pnpm test:speed` is run "for NFR-04". A reader can take one for the other. `SPEED.md` section 2 says the load measurement is still open; `TESTING.md` does not.

**R5. minor, `traceability.md`, NFR-06.** NFR-06 says complaints "can still be submitted and closed". No listed test closes a complaint while email is unavailable; the third test shows only reading. The gap is written as "API-16" alone. Expected: say that closing during an email failure is not traced (API-16 in `TESTING.md`). The AC asks for this wording, so it passes.

**R6. minor, `traceability.md`, PRT-04 reject.** The named test asserts the rejection reason on the own page, not the status `REJECTED`.

**R7. minor, `SPEED.md`, a release result and the tree.** The recorded run is "4f272ec, with uncommitted changes", so it names no commit that holds what was measured, and the page does not ask for a run on a committed tree before a release.

## 6. SPEC-ISSUEs

None.

## 7. NOT RUN

- `pnpm test:speed`, the removal command and the recovery after a killed or failed run: excluded by the task (documents only).
- `status-seen.spec.ts` and the other named tests: not run by this tester.
- All other AC: outside this rerun.
- Whether service processes on the host survive a forced kill of the command: not checked. The page speaks only of containers and folders.
