# Security pass: stage1-missed-checks (slice 9d-1), round 1

**Verdict: ACCEPTED. Blockers 0, majors 0, minors 1.**

- Date: 2026-12-28 (copy clock), about 09:55 to 10:09 UTC.
- Code: `c2acb78` plus the uncommitted D-09 repair (`services/media-service/src/infrastructure/s3-storage.ts`, `test/integration/links.spec.ts`).
- System: disposable copy, residents `localhost:8573`, staff portal `localhost:8574`, control page `localhost:8590`. Invented data. Headless Chromium 159, one browser context per person.
- Data: made through the applications and the control page. The decisions for s1 to s5 were prepared through the control page's API actions. The hiding of f1 (PA-A) and the rejection of the AC-06 complaint (EX1) were done on the screens.
- The clock was not moved. No service was stopped. No container, `.env` or test suite was used. The tester reports were not read.

## Results

| Check | Priority | Result |
| --- | --- | --- |
| AC-05 S-MARKUP | P2 | passed |
| AC-05 S-ROLES | P1 | passed |
| AC-05 S-TAB | P1 | passed, with minor F-1 |
| AC-06 6b AC-16 old link | P1 | passed |
| AC-06 6b AC-35 old link | P1 | passed |
| AC-06 S-CACHE (D-09) | P2 | passed |

## Evidence

### S-MARKUP: passed

The last reopening reason of s4 ends with `<b>MARKER-9003</b><img src=x>`. On the own page (R1) and on the card (EX1, CO-A, PA-A, PL) that string appears once as typed characters. No `b` element with the marker and no `img[src="x"]` exists, and no request for `x` was made.

### S-ROLES: passed

Complaint numbers: s1 100005, s2 100006, s3 100007, s4 100008, s5 100009.

What each viewer did: residents and the guest opened the public page, the own-page address and the object window, then the same session read the public, own, followed, subscription, object history, similar and own-list answers. The similar list was read by the session, not through the report dialog. Staff opened the card and read the card answer, an unknown-ID card answer and the public answer. Answers and screen texts were searched for the markers and file IDs of each state.

| Viewer | s1 waiting | s2 text and f1 hidden | s3 evidence hidden | s4 reopened twice | s5 followed, rejected |
| --- | --- | --- | --- | --- | --- |
| guest | 200, no text or file | 200, f2 only | 200, text and photo; no evidence, no `MARKER-5150` | 200, text, photo, shown evidence of both rounds; no reason | 404; own, followed and subscription 401 |
| R1 (author) | own: text and file, no hidden mark | own: all; text and f1 marked, f2 not | own: all, evidence marked; no `MARKER-5150` | own: all, both rounds, both reasons | own: all, with `MARKER-7777` |
| R2 (follows s5) | as guest; own 404 | as guest | as guest | as guest | public and own 404; subscription 404; subscriber view 200 with id, status, category, dates, time zone, reason name only |
| R3 | as guest; own 404 | as guest | as guest | as guest | 404 on public, own, followed, subscription |
| EX1 | full card | full card, moderator name | full card, `MARKER-5150` | full card, both reasons | full card, `MARKER-7777` |
| EX3 (other unit) | card 404 as unknown ID | same | same | same | same; public 404 |
| CO-A | full card | full card | full card | full card | full card |
| PA-A | full card | full card | full card | full card | full card |
| PA-B (City B) | card 404 as unknown ID | same | same | same | same; public 404 |
| PL | full card | full card | full card | full card | full card |

- The public answer of each state is the same for all ten viewers (links, expiry times and correlation IDs aside). It has no author, number, unit, assignee, deadline, priority, moderation state, version, comment or reason.
- With invalid resident and staff session cookies the public answer of s1 to s5 is the same as without cookies.
- For EX3 and PA-B the card answer equals the unknown-ID answer (correlation ID aside), and the screen says the complaint does not exist or is not available.
- No object history, similar list or own list of guest, R2 or R3 holds s5.

### S-TAB: passed, with minor F-1

| Path | Seen by the second person |
| --- | --- |
| R1 types `MARKER-9002` on s3, all R1 sessions ended, "Send" shows the guest screen, R2 signs in from its link (return path is R1's own page) | "No such complaint"; Back shows the same, then R2's own list. No marker. No R1 data |
| R1 opens own list, s5, s3 and the object window, signs out, R2 signs in, Back to the start | R1's own pages show "no such complaint". No R1 data. "Ваше звернення" appears only on R2's own complaint 100002, not on R1's s3 |
| Positive control for the mark | R2 and R1 opened the same object window: each had the mark on their own complaint only |
| PA-A on s4 chooses "Hide" for text and evidence, types `MARKER-5151`, sessions ended, "Save" goes to sign-in, EX1 signs in in the same tab | Card without the moderation form; no `MARKER-5151` on screen or in answers, also after Back |
| Two tabs: R1 types `MARKER-9002` in tab A, signs out in tab B, R2 signs in there, tab A gets a tab-switch signal | Tab A asks `/me` again and shows "no such complaint". No marker, no R1 text |

Browser storage: residents had empty local and session storage, no IndexedDB, no readable cookie and no cache entry. The staff tab had only `msrp.staff-signed-in` = `1`. Neither marker was stored.

Limit: headless Chromium does not send a visibility change when tabs are switched, so the tab switch was simulated by dispatching `visibilitychange` on the window.

### 6b AC-16 and AC-35 old links: passed

Times (UTC): guest links made 09:57:19 and 09:57:24, expiry 10:07:19 and 10:07:24. All six were loaded, reopened by Back and by address before the limit (200). PA-A hid f1 at 09:58:11; EX1 rejected the followed, reopened complaint at 09:58:33. Old links were reopened from 10:08:15, more than 10 min 45 s after they were made. Storage `Date` 10:08:16 to 10:08:24 matched the host time.

| Old link (without query), bucket `localhost:9000/media-files-z-api/` | Client without a cached copy |
| --- | --- |
| `85fd26ca-.../1/file` (f1 photo) | 403 `AccessDenied`, "Request has expired" |
| `85fd26ca-.../1/preview` | 403, same |
| `6390a78c-.../1/file` (e1) | 403, same |
| `6390a78c-.../1/preview` | 403, same |

- After the hiding no public answer (guest) held f1. After the rejection the public page and subscription of that complaint answered 404 (subscription 401 for the guest) for guest, R2 and R3, with no f1 or e1 link. R2's subscriber view (200) holds neither.
- R1 (own page) and EX1 (card) got new links for f1 and e1; each downloaded with 200 and `no-store`, and the image rendered. They still see the closing comment of the rejected complaint.

### S-CACHE (D-09): passed

| Answer or download | Seen | Header |
| --- | --- | --- |
| `GET /api/v1/complaints/{id}` (residents app), with links | page and direct reads | `no-store` |
| `GET /api/v1/me/complaints/{id}` | page and direct reads | `no-store` |
| `GET /api/v1/staff/complaints/{id}` | page and direct reads | `no-store` |
| `GET /api/v1/media/{id}` (uploader, unattached file) | 200 with a preview link | `no-store` |
| Photo file, photo preview | 200 | `no-store` |
| Video file | 200 and 206 | `no-store` |
| Video preview, uploader's own preview, evidence file and preview | 200 | `no-store` |

Every new link carries `response-cache-control=no-store` in its query.

Old links in the browser that had loaded them (same context, no request interception):

| Link | Back after expiry | By address after expiry |
| --- | --- | --- |
| f1 photo, f1 preview | 403, no picture | 403 |
| video file, video preview | 403, no video | 403 |
| e1 file, e1 preview | 403, no picture | 403 |

The video links belong to the complaint whose video stayed shown: they expired like the others.

Positive control: in the same browser, a test image served once with `Last-Modified` and no `Cache-Control`, then refused, was still shown by Back from the cache (200, image rendered). The same image with `no-store` showed "refused" (403). So this browser would have shown a stored copy. The control server was a throwaway `python3` process of this pass on `127.0.0.1:8697` with a 90 s self-exit.

Limit: the browser was run by Playwright, which normally switches off the back/forward page cache. The HTTP cache was active, as the control shows.

Map tiles (`*.pmtiles`) are cached for a year. They are not stored complaint files and are outside D-09.

## Findings

### F-1 (minor): a second open window keeps the first person's page after another person signs in

- Where: residents app, own complaint page with the reopening form.
- Steps: R1 opens the own page of a closed complaint in tab A and types a reason. In tab B R1 signs out and R2 signs in. Without a visibility change (for example two windows side by side), press "Send" in tab A.
- Expected: tab A notices that the person has changed and drops R1's page and text.
- Actual: `POST /complaints/{id}/reopen` answers 404 (nothing is saved and nothing new is disclosed). Tab A shows "Сталася помилка. Спробуйте ще раз." and keeps R1's page and typed text on screen. It did not ask `/me` again in the following 6 s.
- Why minor: the content was already on that screen. A normal tab switch sends a visibility change, after which the page is cleared (seen with the simulated signal). `risk.md` 3.1 item 4 already notes that the other tab learns of a sign-out only when it asks again.
- To decide: if S-TAB and 6b AC-53 are meant to cover two windows that are both visible, this is a failure of S-TAB and the class needs the human.
- Possible fix: ask `/me` again when a resident action answers 404.

## Not run or not covered

- A real tab switch or two visible windows with real focus events (headless; see S-TAB).
- Back/forward page cache behaviour of a normal, non-automated browser.
- Files older than a few minutes before their first load (`test-plan.md` suggests 2 hours).
- The similar list through the report dialog; a former subscriber; the admin panel as a viewer.
- Events and service logs for markers (6b AC-33 leaves this to automated tests).
- Everything outside AC-05 and AC-06.

## Environment notes

- The pipeline guard refused two shell commands: a `sed -i` edit of my own helper script in the scratchpad, and an `rm` of my own screenshot there (with it the whole command line). Neither was worked around: calls were then made with inline `curl`, and the files remain in `/private/tmp/claude-501/s/779546237886/scratchpad/`. They hold no password, code or signed link.
- Ending R1's sessions also ended the control page's R1 session, so one control upload answered 401; a new resident r4 was used.
- State left in the copy: complaints 100003 to 100009 (100003 with f1 hidden, 100004 and 100009 rejected), resident r4, one unattached upload. Clock, services, city and settings unchanged.
