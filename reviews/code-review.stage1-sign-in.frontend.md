# Code review: stage1-sign-in, frontend and notification area

**Current verdict: PASS (Change 1, round 2).** 0 blockers, 0 major, 1 minor open. See "Change 1, round 2" at the end. The original scope passed in round 3. All earlier sections below are unchanged.

# Round 1

**Verdict: CHANGES REQUESTED.** 0 blockers, 2 major, 11 minor.

Scope: `git diff HEAD` and untracked files in `services/notification-service`, `apps/*`, `packages/{ui,i18n,test-kit}`, `tests/{api,e2e}`, `tools/osm-import`, CI, `turbo.json`, root `package.json`, `docs/help`, `ARCHITECTURE.md`, `README.md`. Code of other services was read only to follow a finding.

"Traced" means followed through the code, not reproduced in a running application.

## Major

### M1. A failed Google sign-in shows no error to a resident who is already signed in
`apps/citizen-web/src/account-pages.tsx:21-26, 40`. Traced, high confidence.

- **Scenario:** a signed-in resident chooses "Delete account" and the API answers `REAUTH_REQUIRED`. The page opens `/sign-in?reauth&returnTo=%2Faccount`. They choose Google and cancel, or Google reports an unverified address. Identity redirects to `/sign-in?error=...&returnTo=%2Faccount` (`google.controller.ts:81-88`). The `reauth` marker is gone, so once `/me` has loaded, `me && notice !== 'reauth'` redirects to `/account` and the error disappears.
- **Impact:** AC-21 requires the sign-in page to show an error. A Google-only resident has no password to use instead, so deletion (PRV-07) appears to do nothing.
- **Fix:** redirect a signed-in visitor only when there is no notice: `if (me && !notice)`. Check that the redirect after a successful password sign-in still works. Add a test: I found none that renders `SignInPage` with a session and an error.

### M2. A second portal tab keeps the previous person's staff data after sign-out or a change of user
`apps/service-portal/src/session.ts:17, 59, 69`; `apps/service-portal/src/staff-pages.tsx:26-27`; `packages/ui/src/app/loadable.tsx:19`. Traced, high confidence in the behaviour; the severity is a judgement.

- **Scenario:** admin A has `/staff` open in tab 2 and signs out in tab 1. Only tab 1's cache is cleared. Tab 2 keeps names and work emails on screen, because focus refetch is off for every query, including `/staff/me`. If admin B of another city then signs in in tab 1 and opens "Access requests" in tab 2, A's cached list can be drawn first. If the list refresh fails, `toLoadable` keeps showing A's list, because it prefers old data to the error.
- **Impact:** personal data of staff stays visible after an explicit sign-out on a shared computer. Server permissions still hold. `citizen-web` keeps the default focus refetch with `staleTime: 0` for `/me`.
- **Fix:** refetch only `/staff/me` on focus, put `me.id` in the `REQUESTS` and `ACCOUNTS` keys, and announce sign-out to other tabs (`BroadcastChannel` or a `storage` event).

## Minor

| # | Where | Failure scenario | Fix | Evidence |
|---|---|---|---|---|
| m1 | `apps/citizen-web/src/session.tsx:53`; `apps/service-portal/src/staff-pages.tsx:30` | The answer to the language `PATCH` is written to the cache whenever it arrives. After sign-out it puts the signed-out person's profile back until the next refetch. Two quick switches can be saved in the wrong order, so later emails use the wrong language (AC-77) | Ignore the answer if the session has changed; send language changes one after another | Traced; narrow timing |
| m2 | `apps/citizen-web/src/account-pages.tsx:65` | The email is kept in `history.state`, which survives a reload. On a shared computer "Back" can show it | Keep it in memory | Traced |
| m3 | `services/notification-service/src/infrastructure/identity-client.ts:29`; `application/sender.ts:99` | Any 404 cancels the email for good, and no log line is written. 404 is right for a deleted resident, but a wrong service URL or a proxy error page would silently lose every email | Accept 404 only with the `NOT_FOUND` problem body, and log each cancellation with its IDs | Traced; the misconfiguration case is hypothetical |
| m4 | `tests/api/src/permissions/permissions.spec.ts:102` | For rows without a specific target, an "allowed" cell checks only that the status is not 401 or 403. A 404 or 5xx would pass | Refuse 404 and 5xx, except the deliberate 501 | Read |
| m5 | `tests/api/src/permissions/matrix.ts` | No target is a platform admin, although the spec 5.10 row says "portal or platform admin". Integration covers this for account actions (`staff-admin.spec.ts:97`) and other-city and portal-admin requests (`access-requests.spec.ts`, AC-38); I found no portal-admin decision on a platform-admin request | Add the target | Compared row by row |
| m6 | `tests/api/src/resident.spec.ts:66`; `tests/api/src/staff.spec.ts:75` | "No email arrives" is checked at once, but the outbox polls every 500 ms, so an unwanted email can arrive after the check. For AC-33 the integration test counts requests and does prove it | Wait for a later email to another address first | Read |
| m7 | `tests/api/stack/prepare.ts:19`; `tests/api/src/log-scan.spec.ts:13` | Only `logs/` is deleted. `known-values.log` grows over all runs (322 KB now), so the "each kind was recorded" guard can pass on values from earlier runs | Delete the file in `prepare.ts` | Confirmed on disk |
| m8 | `tests/api/src/cookies-csrf.spec.ts:53, 70` | "Without an origin" sends an empty header instead of none. Line 70 checks a configured constant and cannot fail | Omit the header; remove line 70 | Read |
| m9 | `packages/i18n/src/locales/uk-portal.ts:33, 36` | `Увійти спочатку` reads as "sign in first", not "start sign-in again". The expiry notice also tells every role that an unfinished decision was saved, though executors and controllers make none | `Почати вхід заново`; mention the decision only when there is a draft | Read |
| m10 | `packages/ui/.storybook/test-runner.ts` | AC-NFR-01 and AC-NFR-03 are assigned to Storybook, but no test names them. The runner checks width and axe in both languages, not that the text is in the chosen language, so hard-coded text would pass | Check for Cyrillic in `en`, with a list of data exceptions, and name the criteria in the runner | Read |
| m11 | `tests/api/src/permissions/permissions.spec.ts` | The plan puts AC-59, AC-60 and AC-62 here, but the titles carry only `ROLE-02`; a search by criterion finds nothing in `tests/api/src` | Add the IDs to the titles | Searched |

## Checked, no defect found

- **Delivery:** acknowledgement and backoff, validation before de-duplication, dead-lettering only of unprocessable messages. An upper-case correlation ID would fail the event schema, but the `uuid` outbox column normalises it first.
- **Email injection:** HTML is escaped; recipients and link origins are checked.
- **Return path:** the sanitiser and its tests cover the open-redirect forms I looked for; identity checks the path again.
- **Tokens:** removed from the address bar.
- **Forms and dialogs:** double submission is blocked; focus handling is tested in stories. Not checked with a screen reader.
- **Help articles, README and ARCHITECTURE** match the code I read.
- **CI:** the job order looks workable by reading. The jobs have never run on a clean runner, so this is not proof.

## Criteria to tests

AC-01 to AC-87 each appear in at least one test file. This table covers the criteria I traced in this area; it is not a full list of all 101. Identity-service integration tests belong to the other reviewer: I read only their titles and the bodies of AC-33, AC-38 and AC-59/60.

| Criteria | Planned layer | Test | Can it fail? |
|---|---|---|---|
| AC-74, 75, 76, 87, NFR-11, NFR-13 | integration | `services/notification-service/test/integration/` (`retry`, `dedupe`, `decision-email`, `database-outage`, `entry-points`, `dead-letter`) | Yes, by reading |
| AC-NFR-02 | unit | `services/notification-service/src/domain/templates.spec.ts` | Yes |
| AC-26 | unit | `apps/citizen-web` return-path spec | Yes |
| AC-30 | Storybook | `apps/citizen-web/src/account.stories.tsx:48` | Yes, by reading |
| AC-24, 25, 44 | E2E | `tests/e2e/src/sign-in.spec.ts` | Yes, by reading |
| AC-01, 03, 06, 09, 11, 17, 23 | API | `tests/api/src/resident.spec.ts` | Yes, by reading |
| AC-12, 33 | API | `resident.spec.ts`, `staff.spec.ts` | Partly: m6 |
| AC-31, 35, 38, 39, 43, 46, 54, 58 | API | `tests/api/src/staff.spec.ts` | Yes, by reading |
| AC-59, 60, 62 | API | `permissions.spec.ts` | Refusals yes; allowed cells weak (m4, m5, m11) |
| AC-64, 65 | API | `tests/api/src/separation.spec.ts` | Yes, by reading |
| AC-78, 79 | API | `tests/api/src/email-links.spec.ts` | Yes, by reading |
| AC-NFR-06, 07, 08, 09 | API | `cookies-csrf`, `gateway-bypass`, `log-scan` | Yes, except the parts in m7 and m8 |
| AC-NFR-01, 03 | Storybook | test runner on all stories | Width and axe yes; language no (m10) |
| AC-21 | integration | identity-service | The page behaviour in M1 has no test |
| AC-NFR-04, 05, 14 | acceptance only | none expected | Not applicable |

The E2E suite stays within the critical journeys. A search found no skipped, focused or sleeping tests.

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| Unit tests: notification-service, citizen-web, service-portal, ui, i18n | 187 passed (output read; exit codes not captured) |
| `scripts/*.spec.mjs` | 5 passed, 0 failed (exit code not captured) |
| Typecheck of 9 packages in this area | Exit 0 |
| ESLint and Prettier on the repository | Exit 0 |

Not run: integration, contract, API, E2E and Storybook suites, build, CI jobs, and any check in a real browser. The pact consumer specs of the two applications were not fully reviewed.

# Round 2

**Verdict: PASS.** 0 blockers, 0 major, 3 minor open. Both major findings are fixed. The open items do not need to hold up acceptance testing.

Scope: the fixes for the round 1 findings and the code they touch directly. Judged by reading the code, plus the checks below.

## Round 1 findings

| # | Result | Basis |
|---|---|---|
| M1 | Fixed | Any notice now keeps a signed-in resident on the page. Password sign-in still leaves through its own `navigate`, and successful Google sign-in goes straight to the return path. `account-pages.spec.tsx` renders the page with a session and an error; the old condition would have redirected and drawn nothing, so the test can fail |
| M2 | Fixed | `/staff/me` is refetched on focus, list keys hold the person's ID, and other tabs are told about sign-in and sign-out. After sign-out they drop the lists and leave the page; after a change of user they reload the profile. `session.spec.ts` tests the messages between tabs. The focus refetch and the use of the keys by the pages have no test |
| m1 | Fixed | Changes are sent one after another, and an answer is kept only if the same person is still signed in. Tested for the portal, not for `citizen-web` |
| m2 | Fixed | The address is held in memory and cleared on sign-in, sign-out and deletion |
| m3 | Partly fixed | See R1 |
| m4 | Fixed | 401, 403, 404 and 5xx are refused; Diia must be 501; allowed cells with a target must be 200 |
| m5 | Fixed | The platform admin target is added for requests and account actions |
| m6 | Fixed | The check waits for a later email first. Four workers send at once, so strict order is not guaranteed, but registering another account in between makes a miss unlikely |
| m7 | Fixed | `known-values.log` is deleted before each run |
| m8 | Fixed | The request without an origin now uses plain `fetch`; the check that could not fail is gone |
| m9 | Fixed | Both texts are corrected, and the saved decision is mentioned only when there is one |
| m10 | Fixed | Every story is checked for text in the wrong language. Limit: in Ukrainian only two or more Latin words in a row are caught, so a single hard-coded English word would pass |
| m11 | Fixed | Refused cells carry AC-59, AC-60 or AC-62 |

## Open minor findings

**R1. A 404 from another MSRP service still cancels emails for good.** `services/notification-service/src/infrastructure/identity-client.ts:35`; `packages/service-kit/src/problem.ts:24`. Traced.
- **Scenario:** `IDENTITY_SERVICE_URL` points at the gateway or geo-service, or the internal route is renamed in one service only. The shared `ProblemFilter` gives every unknown route a 404 with code `NOT_FOUND`, exactly what the client accepts as "no longer needed". All emails are cancelled, now with an `info` log line. My round 1 suggestion was not enough here. A proxy's own 404 page is handled correctly.
- **Fix:** let identity-service answer 410 for a missing request as well, and retry every 404. This changes the internal contract and its pact.

**R2. A queued language change can be saved for the next person.** `apps/citizen-web/src/session.tsx` and `apps/service-portal/src/session.ts`, `saveLocale`. New with the queue; traced, very narrow timing.
- **Scenario:** A switches language twice on a slow connection, signs out, and B signs in before the first answer arrives. The second change is then sent with B's cookie and sets the language of B's emails.
- **Fix:** remember the person's ID when the change is queued and skip it if somebody else is signed in.

**R3. A tab may ask for sign-in again without saying why.** `apps/service-portal/src/session.ts`, `channel.onmessage`. Traced.
- **Scenario:** A signs out and in again in tab 1, then keeps working in tab 2. The sign-out message removed tab 2's "was signed in" marker and nothing sets it again. When the session expires, tab 2 shows sign-in without the expiry notice or the note about a saved decision. AC-51 still holds, because it asks only for sign-in.
- **Fix:** set the marker when a protected page has loaded the profile.

No defect class recurred, so there is no SKILL-IMPROVEMENT entry.

## Changes to the criteria table

- AC-21: the page behaviour now has a unit test.
- AC-12 and AC-33: the "no email" checks can now fail.
- AC-59, 60, 62: allowed cells are now strict and the IDs are in the titles.
- AC-NFR-01: now checked on every story, with the limit in m10.
- AC-NFR-07 and AC-NFR-09: the weak parts from m7 and m8 are gone.

## Checks run in round 2

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| Unit tests: notification-service 93, citizen-web 44, service-portal 22, ui 30, i18n 4 | 193 passed, exit 0 each |
| Typecheck of notification-service, both applications, ui, i18n, test-kit, api-tests, e2e-tests | Exit 0 each |
| ESLint and Prettier on the repository | Exit 0 |

Not run by me: integration, contract, API, E2E and Storybook suites, build, CI jobs, and any check in a real browser. The changes to `cancelled-link.spec.ts`, the pact consumer spec, `tests/api` and the Storybook runner were therefore only read. Those suites need a green run after these fixes before hand-off.

# Round 3

**Verdict: PASS.** 0 blockers, 0 major, 2 minor open.

Scope: only the changes made after round 2, in both areas. "Backend m6 to m8" are items of the other reviewer's report.

## Changes reviewed

| Item | Result | Basis |
|---|---|---|
| Backend m6, `.env` parsing | Fixed | Values come from Node's parser and the file order is restored. New test for Windows line endings and a comment after a quoted value. I also tried `export`, a multi-line value, an empty value and a repeated name: all read correctly |
| Backend m7, units not loaded | Fixed | An executor without units is shown as "could not be loaded" in requests and in the staff list, in both languages, with a story for the staff list. It is a warning only: the edit form still opens, and refuses an empty choice |
| Backend m8, AC-57 | Fixed | The person now goes through a real setup, and both an old app code and an old recovery code are refused after the new setup. The test can fail, by reading |
| R1, 404 and 410 | Fixed in code | identity-service answers 410 for every "do not send" case; the client cancels only on 410 and retries every other failure. The pact and `cancelled-link.spec.ts` agree. The API description does not, see F1 |
| R2, queued language change | Fixed | The person's ID is compared before the request and before its answer is stored, in both applications. Tested for the portal |
| R3, expiry notice | Fixed | The marker is set when a protected page has the profile. Explicit sign-out still removes it, here and in other tabs. No test |
| Accessibility, field errors | Correct by reading | The live region is always present, is filled only when the focus is already in the invalid field, is emptied on each submit, and is cleared on a language change. It works for text fields, single checkboxes and checkbox groups, because the error ID is always last. The new story can fail. Not checked with a screen reader |
| Accessibility, text size | Correct | `1rem` follows the browser's text size |
| Security headers | Correct | Set before the body parser and the routes, so error answers carry them too; tested for a normal and an unknown route. CSP and HSTS still have to be set where the web applications are hosted, as the security report says |

## Open minor findings

**F1. The internal API description still promises 404.** `packages/contracts/openapi/internal.yaml:32, 42`. Confirmed by reading.
- **Problem:** it lists 404 for an unknown or undecided request, but identity-service now answers 410, and notification-service treats 404 as a fault to retry for 24 hours. Somebody who follows the description would bring R1 back. The project rule is to update the contract first.
- **Fix:** remove both 404 lines, describe 410 as "unknown, undecided, cancelled, used or expired: do not send", and regenerate `internal.ts`. While there, join the two comments above `gone` in `notices.ts`.

**F2. `pnpm lint` fails on the acceptance testers' scripts.** `reviews/acceptance-state/stage1-sign-in/a11y-f1.mjs` and `a11y-layout.mjs`. Confirmed by running: 33 `no-undef` errors, exit 1.
- **Problem:** not caused by the reviewed changes, but the folder is not ignored by Git. If it is committed, the lint step in CI fails. Product and test code is clean.
- **Fix:** delete the scripts after acceptance, or exclude `reviews/` from ESLint as `.prettierignore` already does.

## Checks run in round 3

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| Unit tests: notification-service 93, identity-service 155, api-gateway 83, citizen-web 44, service-portal 22, ui 30, i18n 4 | 431 passed, exit 0 each |
| `scripts/*.spec.mjs` | 7 passed, 0 failed (exit code not captured) |
| Typecheck of those 7 packages and contracts | Exit 0 each |
| Generated contracts match the descriptions | Exit 0 |
| ESLint on `apps services packages tools tests scripts` | Exit 0 |
| ESLint on the whole repository | **Exit 1**, only the two files in F2 |
| Prettier on the repository | Exit 0 |

Not run by me: integration, contract, API, E2E and Storybook suites, and build. The changes to the pact, `cancelled-link.spec.ts`, `staff-admin.spec.ts` and the stories were only read, so these suites need a green run on the final code before sign-off.

# Change 1, round 1

**Verdict: CHANGES REQUESTED.** 0 blockers, 1 major, 5 minor.

Scope: the frontend part of `change-1.md` (AC-03, 06, 08, 19, 88, 89; DF-05, DF-33), and the four style and story files left from the last cycle. Server code was read only to compare time limits. Nothing was tried in a browser.

## Major

### C1. No test proves that the warning appears by itself or that the page closes at the end
`apps/service-portal/src/session-warning.tsx:13-24`. Confirmed by reading and searching all tests.

- **Problem:** this effect holds the timer and the call to `checkSessionEnd`. The unit tests check `phaseAt`, `SessionClock` and `checkSessionEnd` separately. The story `StayedSignedIn` starts the clock when the warning is already due, so no timer is needed.
- **Scenario:** somebody removes the timer or the `checkSessionEnd` call. The warning then never appears during a pause, or an ended session leaves staff data on the screen, and every test stays green. Both are the core of AC-88, which is P1. C2 and C3 are in the same lines.
- **Fix:** add stories or component tests with short times: the warning is absent, then appears without any action; without a choice `getMe` is called and, on a 401, the profile becomes `null`. Check the explanation on the sign-in page through `Protected`.

## Minor

**C2. After the computer sleeps, an ended session can stay on the screen for up to 25 minutes.** `session-warning.tsx:21`. Traced; the browser behaviour is from knowledge, not tested.
- **Scenario:** the page waits for the warning with one timer of up to 25 minutes. On some systems, such as Chrome on macOS and Linux, timers stand still during sleep. After a night the timer still has its remaining time to run, so nothing closes the page. The profile request on returning to the tab usually closes it, but not if the browser sends no visibility event, or the network is not ready and the request fails.
- **Fix:** wait at most about 30 seconds at a time, `Math.min(phase.warnsAt - Date.now(), 30_000)`, and check again on `visibilitychange`.

**C3. If the browser clock is set back, the warning does not come.** `session-clock.ts`, `active`; `session-warning.tsx:21`. Traced.
- **Scenario:** the clock is corrected back by an hour. `activeAt` is then in the future, so later activity is ignored and the warning is planned an hour late. The session ends without a warning. The next successful profile request repairs it. A constantly wrong clock and a jump forward are handled correctly.
- **Fix:** if `Date.now()` is earlier than `activeAt`, ask the server again.

**C4. A late "nobody answered" can close the page of somebody who has just signed in.** `session.ts`, `checkSessionEnd`. Traced, narrow timing.
- **Scenario:** tab 2 reaches the end and its check hangs for up to 10 seconds. Meanwhile somebody signs in in tab 1, and tab 2 loads the new profile. The old check then fails and records the end, so tab 2 goes to sign-in although the session is valid. In the same way, a late success can start the clock with the previous session's times.
- **Fix:** remember which session the check belongs to, for example with a counter raised by `stop` and by each sign-in, and ignore late results.

**C5. The warning can promise an unfinished decision that belongs to somebody else.** `work.tsx`, `hasWork`; `session-warning.tsx`. Traced.
- **Scenario:** A's session ends with a draft open, and B signs in in the same tab. B's warning says "Your unfinished decision is kept", but B has none. A's data is not shown.
- **Fix:** pass the staff ID to `SessionWarning` and look only at that person's work.

**C6. "Send the confirmation email again" may offer only an earlier address.** `apps/citizen-web/src/account-pages.tsx`, `CheckEmailPage`. Traced.
- **Scenario:** somebody registers X in a tab, later tries to sign in with Y, is refused and follows the new link. The page says an email was sent to X, and its button sends only to X. There is no field for Y until a reload. On a shared computer the next visitor sees X. The new link makes this path much more likely.
- **Fix:** always offer the address field on that page, or clear `registered.email` when a sign-in is refused.

## For the human to know, not a defect

Returning to a portal tab sends a profile request, which extends the session. If the warning appeared while the tab was hidden, it closes a moment after the person returns, without a choice. This follows "any request extends the session", but AC-88 does not mention it.

## Checked, no defect found

- **Several tabs:** activity, sign-in and sign-out reach the other tabs. A tab that missed a message asks the server before closing.
- **Limits:** the page never counts an end before the server's, apart from rounding that the one-second reserve covers. The page's own check does not extend a session that has ended.
- **Second dialog:** the warning opens above it, and the focus returns to it.
- **Timers:** cleared on every change and when the page closes.
- **12-hour warning:** offers no extension, is shown once per tab, and appears again in the next session.
- **Sign-in message:** the same for every refusal, in both languages, with a link that keeps the return path. The 429 message is not replaced.
- **Removed reminder:** no unused text or code is left in the files I read.
- **Texts and help:** Ukrainian and English agree with each other and with the button names.
- **Last cycle's files:** `grid-auto-rows` and `1rem` are correct; `OptionsWithLargeText` can fail, by reading.

## Criteria to tests

| Criterion | Planned layer | Test in this area | Can it fail? |
|---|---|---|---|
| AC-03 | API | `tests/api/src/resident.spec.ts:12`; `registration.stories.tsx`, `Confirm` | Yes, by reading |
| AC-06 | integration, API, Storybook | `resident.spec.ts:12` (refusal); `sign-in.stories.tsx`, `WrongPassword` (message and link) | Yes, by reading. The six attempts are in identity-service, not reviewed here |
| AC-08, AC-19 | integration | identity-service | Not reviewed here |
| AC-88 | unit, Storybook | `session-clock.spec.ts`, `session.spec.ts`, `session-warning.stories.tsx` | Time limits, dialog, focus and draft: yes. Appearing and closing: **no** (C1) |
| AC-89 | unit, Storybook | the same files | Yes, by reading |

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| Unit tests: citizen-web 44, service-portal 33, ui 29, i18n 4 | 110 passed, exit 0 each |
| Typecheck of these 4 packages | Exit 0 each |
| ESLint and Prettier on the whole repository | Exit 0. F2 from round 3 is gone |

`@msrp/ui` has 29 unit tests, one fewer than in round 3. The files are not committed, so I could not see which one was removed. `Form` now chooses the special messages itself, so it may be the test of that option in `problem-text`; please confirm.

Not run by me: Storybook, integration, contract, API and E2E suites, and build.

# Change 1, round 2

**Verdict: PASS.** 0 blockers, 0 major, 1 minor open.

Scope: the fixes for C1 to C6. Judged by reading the code, plus the checks below. Nothing was tried in a browser.

| # | Result | Basis |
|---|---|---|
| C1 | Fixed | `EndsWithoutAChoice` renders the real pages. It checks that the warning is absent, that it comes without any new request, and that the page then closes with the explanation. By reading, it fails without the timer or the `checkSessionEnd` call; the developer reports having tried both |
| C2 | Fixed | No wait is longer than 30 seconds, so a page that wakes up checks itself within that time. A separate `visibilitychange` check is not needed. The limit itself has no test |
| C3 | Fixed, with one gap | A clock set back by more than a minute makes the page ask the server, and the answer starts the count again. The detection is tested. See D1 for the case without an answer |
| C4 | Fixed | A failed check closes the page only if the current times have ended. After a sign-in in another tab the times are new or empty, so nothing happens. The test covers both cases and can fail. A late success can still start the clock with old times for a moment; the next check or profile request corrects it, so I accept that |
| C5 | Fixed | The warning looks only at the work of the person who is signed in |
| C6 | Fixed | After a failed sign-in with another address, the remembered one is forgotten and the page offers the address field. The same address stays, so its "Send again" button still works. No automated test, as reported; acceptable for a minor finding |

The missing test in `@msrp/ui` is explained: the option moved into `Form`, and the stories `WrongPassword` and `ConfirmWrongPassword` check the special messages. No coverage was lost.

## Open minor finding

**D1. If the clock was set back and the server does not answer, the page stops counting.** `apps/service-portal/src/session-warning.tsx:20-23`; `session.ts`, `checkSessionEnd`. New, from C3 and C4 together; traced, rare.
- **Scenario:** the browser clock is set back by an hour, and the check that follows fails because of a 502 or a lost connection. By the new clock the session has not ended, so `checkSessionEnd` does nothing. The effect has already returned without a timer, and nothing makes it run again. From then on there is no warning and the page does not close by itself, until another request succeeds or the person returns to the tab.
- **Fix:** set the 30-second timer in this case too, so that the page asks again; or treat a clock that was set back as ended when the check fails. Add a test for a failed check with a clock set back.

This does not need to hold up the retest.

## Criteria to tests

AC-88: appearing by itself and closing with the explanation are now covered by `EndsWithoutAChoice`. The other rows from round 1 stay as they were.

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| Unit tests: citizen-web 44, service-portal 34, ui 29, i18n 4 | 111 passed, exit 0 each |
| Typecheck of these 4 packages | Exit 0 each |
| ESLint and Prettier on the whole repository | Exit 0 |

Not run by me: Storybook, integration, contract, API and E2E suites, and build. C1 depends on a story, so Storybook needs a green run on the final code before sign-off.
