# Business analysis: stage1-sign-in

**Verdict: MINOR QUESTIONS.** Four decisions (section 6) are needed before the acceptance criteria are written. Everything else has a safe default (section 7).

**Tier: critical.** Authentication, personal data and a new public API. This confirms the tier in the pipeline log.

## 1. Inputs reviewed

- Task and scope: `reviews/pipeline.stage1-sign-in.md`.
- `docs/app-core/`: REQUIREMENTS, README, TESTING and app.md in full; ARCHITECTURE sections 1-5 and 8-13.
- `docs/PROJECT-SPECIFICATION.md` does not exist. The baseline is REQUIREMENTS.md and the code.
- Code: `apps/citizen-web/src`, `packages/{ui,i18n,contracts,service-kit}`, `packages/map/src/district-map.tsx`, `services/api-gateway/src`, `services/complaint-service/src/domain`, `services/geo-service/drizzle`, `infra/compose`, CI and root scripts.

Not inspected: OSM import logic, tiles and Pact files. No checks or tests were run. The Stage 1 plan is not in the repository, so "step 6" and "step 8" are taken from the task text.

## 2. Requirement quality and implementation status

No sign-in, account, role, email, event or cache code exists. RabbitMQ, Redis and the email stub run in Docker Compose, but no service uses them.

| ID | Quality | Status | Note |
|---|---|---|---|
| AUTH-01 | Clear | Not implemented | Password rules and session length are not given (defaults 1, 2) |
| AUTH-02 | Ambiguous | Not implemented | Does not say whether an unconfirmed resident can sign in (default 3). The complaint half cannot be tested yet |
| AUTH-03 | Clear, residents only | Not implemented | Staff recovery is not covered (D3). Link lifetime is missing (default 4) |
| AUTH-04 | Clear | Not implemented | The message is in the UI; the API returns `501` |
| AUTH-05 | Clear, only partly testable | Not implemented | There is no clickable object or "Submit" button yet (G5) |
| AUTH-06 | Incomplete | Not implemented | Does not say what happens when one side is unconfirmed (G6) |
| STF-01 | Clear, but blocked by missing data | Not implemented | No list of units exists (G2) |
| STF-02 | Clear | Not implemented | |
| STF-03 | Incomplete | Not implemented | Limits on what the approver can change are not stated (default 9) |
| STF-04 | Incomplete | Not implemented | Does not say how the password is first set (G3) |
| STF-05 | Clear | Not implemented | Loss of the authenticator and codes is not covered (G4) |
| STF-06 | Incomplete | Partly: the complaint domain allows a system release (`transitions.ts:93-96`) | Does not say who may block (G4). The complaint half cannot be shown yet (G5) |
| STF-08 | Clear | Not implemented | Repeat runs are not covered (default 11) |
| ROLE-01, ROLE-02 | Clear | Not implemented | Only identity endpoints can be checked now |
| ROLE-03 | Clear, but blocked by missing data | Not implemented | Depends on units (G2) |
| ROLE-04 | Clear | Not implemented | The same email may exist as a resident and as staff (default 8) |
| PRV-07 | Incomplete | Partly: `authorId` can be null (`complaint.ts:5-6`) | Does not say what is erased or when (default 7) |
| NOT-05 | Clear | Not implemented | A rejected applicant has no staff account to look up (G7) |
| NOT-06 | Ambiguous for this step | Not implemented | Conflicts with one-time links (C1) |
| NOT-07 | Clear | Not implemented | Worded for complaints; the same rule should apply to account emails |
| NOT-08 | Incomplete | Not implemented | The language is stored only in the browser (`main.tsx:10-20`), and `staff` has no language field (default 6) |
| NFR-01 to NFR-03 | Clear | Partly: `uk`/`en` and shared UI exist | Must also cover emails and the 2FA screens |

## 3. Gaps

- **G1. Staff have no application (high).** STF-01, STF-04 and STF-05 describe forms and 2FA setup, and NOT-05 needs a link target. Only `citizen-web` exists; the portal is planned for step 6. See D1.
- **G2. Units do not exist (high).** STF-01, STF-03 and ROLE-03 need units. `catalog-service` owns them and is out of scope. Districts exist (`0000_geo_foundation.sql`), departments do not. See D2.
- **G3. Staff password origin is undefined (high).** The STF-01 form has no password field, and nothing says the work email is verified. Someone could request access with another person's address. AUTH-03 is in the resident section only. See D3.
- **G4. No rule for who blocks staff or resets 2FA (high).** The role table has approval rows but none for blocking, unblocking, changing a role or resetting 2FA. ADM-09 covers staff management only in the admin panel. Without a reset rule, a lost phone and lost codes mean permanent lockout. See D4.
- **G5. Some results cannot be shown in this step (medium).** Record these as deferred, not passed:
  - AUTH-05: the district map has no object selection (`district-map.tsx`). Now: return to the same page, including any object in its address. Later: the object window.
  - AUTH-02: the block on submitting complaints. Now: the confirmed or unconfirmed state is available to other services.
  - STF-06 and PRV-07: `complaint-service` has only a domain model. Now: sessions end, the account is blocked or erased, and the event is delivered. Later: complaints are released or unlinked.
  - ROLE-01 and the complaint, moderation and statistics rows of the role table.
- **G6. Google sign-in when the password account is unconfirmed (medium, security).** An attacker could register a victim's address and wait for the victim to sign in with Google. See default 5.
- **G7. Rejected applicants (medium).** Emails are sent by looking up the address by ID, but a rejected applicant exists only as an access request. The decision email must still reach them.
- **G8. The API and event lists are incomplete (medium).** ARCHITECTURE sections 8-9 have no endpoints for email confirmation, resend, recovery, current user, language, listing access requests, 2FA setup, staff sign-out or blocking. No event covers confirmation or recovery emails.
- **G9. No required API scenarios for most of this step (medium).** TESTING lists only API-15 and API-20. AUTH-02, AUTH-03, AUTH-05, AUTH-06, STF-03, STF-06, STF-08 and NOT-05 need scenarios. AUTH and NOT are also missing from the "must have an automated test" groups; treat them as mandatory here.

## 4. Conflicts

- **C1. NOT-06 against AUTH-02 and AUTH-03 (medium).** NOT-06 says an email link leads to the complaint page and has no sign-in tokens. Confirmation and recovery need a one-time link. Reading used here: NOT-06 covers complaint and decision notices. One-time links may only confirm an address or set a password; they never sign the user in. D3 relies on this reading.
- **C2. Scope against plan order (high).** This step includes staff access, but the application for it arrives in step 6. See D1.
- **C3. Scope against service ownership (high).** This step assigns units, but their owner is out of scope. See D2.
- **C4. Tokens and events (medium).** Invariant 8 forbids tokens and email addresses in events, yet the notification service must send one-time links. The product rule is that no token appears in events or logs. The mechanism is a technical choice.

## 5. Specification and implementation

- **New rules not in REQUIREMENTS.md:** D1-D4 and the section 7 defaults. Record approved ones in the feature spec.
- **Overlap:** none. Reuse the language switch, header, state messages, error format and correlation IDs.
- **Behaviour that changes:** the language choice must also be saved to the account. The gateway handles only public GET requests today.
- **Drift:** the code does not contradict the requirements in this area.
- **Documentation drift:** `docs/app-core/README.md` links to `CLAUDE.md` in its own folder, but the file is `app.md`. `.claude/CLAUDE.md` describes a different repository layout (`playwright/`, `lib/*`). `docs/help/` does not exist.

### What must work in a UI at the end of this step

This assumes option A in D1.

| Who | In a UI now | API or command only for now |
|---|---|---|
| Resident (`citizen-web`) | Register, confirm email and resend, sign in with email or Google (test double), see the Diia message, recover the password, return to the same page, change language, sign out, delete the account | None |
| Staff member (portal) | Request access, set and recover the password, set up 2FA, save recovery codes, sign in with an app code or recovery code, see own role, city and units, sign out | None |
| Approver (portal) | See pending requests, change role, city or units, approve, reject | Block, unblock, reset 2FA, change the role of an approved staff member |
| Platform admin | Same approval screen, for all cities | Creation of the first platform admin (command, STF-08) |

The admin panel is not needed in this step. The complaint queue stays in step 6. API-only actions still need permission tests.

## 6. Decisions needed

**D1. Where do staff request access, set up 2FA and approve requests?**
- A. Create a small `service-portal` now with only the screens above. Step 6 adds the queue to it. **Recommended.**
- B. API only until step 6. This step is smaller, but no real staff member can sign in, email links lead nowhere, and STF-01, STF-04 and STF-05 cannot be accepted by a user.
- C. Portal and admin panel now. This adds an application that nothing in this step needs.

**D2. Which units can be requested and assigned before the catalog exists?**
- A. A fixed starting list: the five departments in REQUIREMENTS 7.3 in every district. The catalog step takes over the same units. **Recommended.** Executors can be approved now, with no re-approval later.
- B. Approve executors only after the catalog step. ROLE-03 and the unit part of STF-01 and STF-03 move out of this step.
- C. Build the catalog's departments and units now. This adds a service that the approved step does not include.

**D3. How does a staff member get and recover a password?**
- A. The approval email has a one-time link to set the password. Recovery uses the same kind of link, and 2FA is still required. **Recommended.** It proves that the person controls the work email. It needs the C1 reading of NOT-06.
- B. The password is entered in the request form. This adds a field to STF-01 and needs a separate email confirmation, or an impostor could be approved.

**D4. Who can block and unblock staff, change their role, and reset lost 2FA?**
- A. The same people who can approve that role: a portal admin for executors and controllers in their city, a platform admin for everyone. **Recommended.** It adds no new level of authority, and a city can act at once.
- B. Platform admin only. Control is tighter, but every lost phone or urgent block waits for one person.

With either option, a 2FA reset ends all sessions and requires a new setup at the next sign-in.

## 7. Defaults (used unless the product owner objects)

1. **Passwords:** 12-128 characters, common passwords refused, no composition rules; pasting and password managers work.
2. **Sessions:** residents 30 days; staff 12 hours or 30 minutes idle, with a 2FA code at every sign-in. A password change ends all other sessions.
3. **Unconfirmed residents** can sign in and see a reminder with "Send again". They cannot submit complaints.
4. **One-time links:** confirmation 24 hours, recovery 1 hour, first staff password 72 hours. Each works once, and a new link cancels the old one. An expired link offers a new one.
5. **Google and an unconfirmed account:** if Google has confirmed the address, the resident gets in, and the unconfirmed account's password and sessions are removed. If Google has not confirmed the address, sign-in is refused.
6. **Email language:** the interface language at registration or request, updated when a signed-in user switches it.
7. **Account deletion:** asks for confirmation and a recent sign-in, takes effect immediately and cannot be undone. Email, password and Google link are erased. The address can be registered again without the old complaints.
8. **Same email:** allowed once as a resident and once as staff, with separate passwords and sessions.
9. **Approval limits:** a portal admin sees and decides only executor and controller requests in their own city, and cannot grant an admin role or another city. An executor needs at least one unit. One staff member has one role.
10. **Requests:** one pending request per email; a new one is allowed after rejection. The first decision wins, and a second approver sees that it is already decided. Rejection can include an optional reason.
11. **First platform admin:** the command refuses to run if an active platform admin exists, never takes a password as an argument, and still requires 2FA. The last active platform admin cannot be blocked.
12. **2FA:** 10 single-use recovery codes, shown once. There is no portal access until setup is finished and the user confirms the codes are saved. A code cannot be used twice.
13. **Neutral responses:** registration, sign-in and access requests also do not reveal whether an email exists. The owner of an already registered address gets an email instead.
14. **Attempt limits:** configurable, start at 10 failures in 15 minutes per account, plus a limit per IP address. The delay is temporary and applies equally to unknown emails.
15. **Email failure** does not block registration or a decision. Retries do not create duplicates; "Send again" is a new email.
16. **Google test double** is not in the production build. Without credentials, the Google button is hidden.
17. **Return address** after sign-in accepts only pages of this application. It survives email confirmation.
18. **Help:** staff access articles in `uk` and `en` go to `docs/help/`. The searchable Help section comes with the catalog.

## 8. Lower-priority notes

- Approvers are not emailed about new requests, because no requirement asks for it. They see the list in the portal.
- "Work email" has no domain rule. Any address is accepted, and the approver judges it.
- No "account deleted" email is planned: the address is erased, and no requirement asks for one.
- Consent text and retention periods, including for rejected requests, are already open in the README's "To clarify before launch". They do not block development but do block real users.

## 9. Readiness

**MINOR QUESTIONS.** After D1-D4 are answered, and if no default is rejected, the acceptance criteria can be written. If D1 is A, the approved plan changes: the portal application starts in this step instead of step 6.
