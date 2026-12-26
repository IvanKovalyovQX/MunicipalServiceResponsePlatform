# Security pass (narrow): stage1-admin-categories, round 1

**Verdict: ACCEPTED.** 0 blockers, 0 majors, 3 minors.

Target: the disposable copy `copy-l` (gateway 4800, catalog 4805, complaint 4807, panel 4875, portal 4874, residents 4873), working tree against `bec1d2e`. Product code was read only. Probe scripts: `/private/tmp/claude-501/s/779546237886/scratchpad/sec`.

## Results

| Check | Result | Evidence |
|---|---|---|
| Five admin routes: guest, resident, resident cookie under the staff name, forged cookie, never-signed-in (`n1`, challenge only), second admin before 2FA | PASS | 401 on all |
| Executor, controller, portal admin | PASS | 403 `FORBIDDEN` on all |
| Signed-out (old cookie replayed) and blocked platform admin | PASS | 401 on all five; the blocked one also gets 401 at login |
| Missing header; missing, foreign, `null`, look-alike, other-scheme and other-port `Origin`; `Referer` only; form content types | PASS | 403 `CSRF_REJECTED`; preflight from a foreign origin 404 with no CORS headers |
| Catalog and audit rows after the role and CSRF refusals | PASS | unchanged |
| Directly at catalog-service: no token, each of the 12 service tokens without an assertion, each non-gateway token with an admin assertion, assertion without token | PASS | 401 on all |
| Directly at catalog-service with the gateway token and: resident; executor, controller, portal admin; admin assertion for another audience; tampered role; unsigned; changed expiry | PASS | resident 401; other staff roles 403; the other four 401; control with a real admin assertion 200 |
| Internal read at complaint-service | PASS | 200 `no-store` only with `COMPLAINT_CATALOG_TOKEN`; 401 with none, every other token, and the gateway token plus resident, admin or executor assertion; 404 through the gateway, also by traversal forms |
| The new token elsewhere | PASS | every other complaint-service controller route 401 (health is open); catalog-service and identity-service 401 |
| Odd forms: other methods, trailing slash, letter case, `%66`, upper-case ID, `%00`, `%2f`, `//`, `..` | PASS | 404 or 400; accepted variants run the same checks (guest 401) |
| Extra fields (`id`, `cityId`, `code`, `position`, `disabledAt`, `__proto__`, others), wrong types | PASS | 400 |
| Department of another city (POST and PUT), city B category given a city A department | PASS | 400 `departmentId INVALID` |
| `version` missing, 0, negative, fraction, text, boolean, huge, repeated, stale; extra query parameters | PASS | 400 or 409 `VERSION_CONFLICT` |
| Delete of an enabled category, early delete, delete of a category with a complaint | PASS | 409 (second run shows `disabledAt` and `complaints`) |
| 200 KB, 2 MB, deep and broken JSON, bad content encoding, list `limit` and `cursor` | PASS | 413 or 400 |
| NUL, BEL, ESC, DEL, C1, lone surrogate | PASS | 400; newline, CR/LF and tab become a space |
| Markup in names and examples: panel list, edit form, disable dialog, resident category list in the submission form, resident complaint page, staff complaint page and history | PASS | shown as literal text; no injected element, no script dialog |
| Emails "received" and "rejected" (complaint 100012) | PASS | HTML escaped; the text part carries the name literally (see m-3) |
| Cookie flags | PASS | `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`; sign-out sends `Max-Age=0` |
| Caching of admin answers | PASS | successful answers `Cache-Control: no-store` |
| Return address after sign-in | PASS | `//host`, `/\host`, `https:`, `javascript:`, dot segments, encoded and tab forms all become `/` (`toPanelPath` called in the browser) |
| Session ended in another application | PASS | sign-out from the portal, then "Edit" in the panel: sign-in screen with the "session has ended" text; Back shows no data |
| Logs of the copy | PASS | 12 files: no `@example.test` address, test password, configured token or secret, session cookie, assertion, recovery code, probe complaint text or probe category text |
| Audit log | PASS | my created, disabled and deleted changes recorded once each with the signed-in admin's ID; a no-op save, a duplicate name and a delete of an enabled category add no row; `UPDATE`, `DELETE`, `TRUNCATE` refused by the database |

AC-02: the API, internal-read and CSRF parts PASS. Its "No access" screen for executor, controller and portal admin was NOT RUN here (UI, acceptance testers). AC-11: the parts above PASS; `enabled` and `updated` rows, `routes` contents and the failed-audit-write rollback were not re-checked here.

## Findings (all minor, all new with this slice)

**m-1. A name made only of invisible characters is accepted.**
Reproduction: `POST /api/v1/admin/cities/{cityId}/categories` with `name.uk` = two U+200B gives 201, and the resident form then lists an entry with no visible name. By the same rule (`services/catalog-service/src/domain/category-texts.ts` refuses only `Cc` and `Cs`, and the duplicate key keeps format characters), an invisible character inside a copy of an existing name would pass the duplicate check (read from code, not run). Examples use the same rule (code, not run). Only a platform admin can do this. Suggested fix: refuse or strip format characters (`\p{Cf}`) before the length and duplicate checks.

**m-2. Bidirectional control characters are accepted.**
`a<U+202E>gnp.exe` is stored and shown, and can reorder the text around it. Platform admin only. Same fix as m-1.

**m-3. A web address in a category name reaches the plain-text part of emails as written.**
A name containing `http://evil.test` appears there, where mail clients usually make it a link. The HTML part is escaped and not linked. Only a platform admin can set it. No change needed unless names should refuse addresses.

## Seen, existed before this slice
- The development servers of the applications send no `Content-Security-Policy` or frame protection (the portal the same as the panel). To settle for production hosting.
- Refusals produced by the gateway itself (401) carry no `Cache-Control`.

## Not checked
- Production hosting and TLS; dependency and static scans; ZAP.
- Rate limit for admin writes (not in this slice, DF-12); load.
- Sign-in of identity-service beyond the session states above; password recovery from the panel.
- Races between deletion and submission (AC-09, left to the automated tests).
- Staff portal transfer drop-down with a markup name (history and complaint page were checked).
- Google or Diia resident sessions.

## Left in the copy
- The category with the markup name in City A, **disabled**, kept because complaint 100012 (REJECTED, description `SECMARK-7788`) is in its history.
- Account `sec-admin2@example.test`, platform admin, **blocked**.
- My other test categories were deleted (their audit rows stay). Root's recovery codes were not used.
- `/private/tmp/claude-501/s/779546237886/scratchpad/sec/sessions.json` holds session cookies of the test accounts; removing it was blocked by the pipeline guard.
