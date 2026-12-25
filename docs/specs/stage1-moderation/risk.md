# Risk triage: stage1-moderation, delivery 6b

**Tier:** critical. Written while the spec was being written, without reading it or any acceptance criteria. Based on the reconciliation (Q-1 to Q-7, agreed 2026-12-25), both BA reviews, `docs/app-core/app.md`, the 6a reports and targeted code reading. Nothing was run.

Scope: moderation by the portal admin (text and each file, later changes, hiding evidence, log); reopening by the author within a window fixed at closing; evidence of all rounds; a subscriber's view of a rejected complaint; "Your complaint" in the object history (browser side); link to the object.

References: "tech" = `reviews/ba-technical.stage1-moderation.md`, "bus" = `reviews/ba-business.stage1-moderation.md`, "rec" = `reviews/reconcile.stage1-moderation.md`.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | First portal-admin-only decision; resident command `reopen`; subscriber-only read (tech 4) |
| `pii` | yes | This delivery decides what text, photos and video of residents and staff become public; reopening reason and hiding comment are permanent |
| `money` | no | Nothing billed or metered |
| `data-integrity` | yes | Migration (`moderation_version`, `reopen_until`), races with file events, closing and account deletion; evidence of several rounds |
| `external-input` | yes | Reopening reason, hiding comment, file IDs and versions in the decision, moderation cursor |
| `perf` | yes | Waiting list over 100,000 complaints all `PENDING` (tech MT-9); files of all rounds on public pages |
| `ui` | yes | Moderation list and form, reopening form, public notes, subscriber view, mark and link |
| `public-contract` | yes | New routes and fields, `REOPEN_WINDOW_EXPIRED`, `complaint.reopened.v1`, spec 4.8 of step 5 superseded (tech C-8) |

## 2. Failure scenarios

"Silent" means no user or log shows it. "Permanent" means it cannot be repaired afterwards.

### 2.1 Silent or permanent

| # | Scenario | Check that should catch it |
|---|---|---|
| S1 | A file becomes `READY` after the decision and is public unseen (`applyFile` takes no complaint lock; `publicFiles` shows every ready file once not `PENDING`) | Refuse the decision while a resident file is `PROCESSING`; file event held at a barrier in both orders; a decision that does not name a ready file is refused |
| S2 | Hidden content reaches the public by another path: history `evidenceCount`, earlier rounds, similar complaints, the subscriber view, links for hidden IDs | Table of state x viewer x route; marker text and known media IDs searched in every answer; no link asked from media for a hidden file |
| S3 | A new round or a change to `visibility.ts` shows evidence of an abandoned closing, or hides or drops evidence of an earlier one (`provesClosing` knows only the current number) | Close, reopen, close, reopen, reject: exact files, comments and log per round and viewer. Run the release job and move `Clock` past 24 h: no saved evidence is released |
| S4 | **More than 100 files on one complaint**: `readLinks` sends all IDs in one call, media accepts 100 (`internal.yaml` `MediaLinksRequest`), and the number of rounds has no limit. Public page, own page and card then show no files for ever | Batch the calls (or bound the rounds); test with 101 and more files. Also the response size and the gateway time limit |
| S5 | A reopened and then rejected complaint stays public in part: history, evidence, public page, similar list, subscription | Q-1: every public route answers as for an unknown ID; author and staff still see all rounds, although `authorFiles` now shows evidence only when `CLOSED` |
| S6 | A late or repeated reopen undoes a later closing, or a repeat is refused although saved (the 6a lookup matches `actor_id`; a resident's entry has none) | State the author saw is sent; lost answer, double click, two tabs, repeat after take, after a second closing and after the window ended |
| S7 | Reopening races account deletion: author or reason text written after erasure, or status changed by an erased account | Both orders held at a barrier; lock order resident, then complaint |
| S8 | A moderation decision and close, transfer, reject or reopen overwrite each other, or raise `version` and make work fail | Own version and own column update; each pair in parallel; `moderate` entry must not use `payload.version` (tech C-5) |
| S9 | Comment, reason or text enters an event, an outbox row or a service log | Exact closed schema of `complaint.reopened.v1`; marker search in outbox, queues, logs |
| S10 | The end of the window moves after it was shown, or old complaints get an invented one | `reopen_until` written at closing; setting changed afterwards; 6a closing without it uses the present setting and shows no date; no constant in the migration |

### 2.2 Authorization and disclosure

| # | Scenario | Check that should catch it |
|---|---|---|
| D1 | Executor, controller, platform admin or a resident decides or hides; a portal admin of another city does, or learns that the complaint exists | Every role x route; unknown and foreign give the same 404; CSRF |
| D2 | A file ID of another complaint is accepted in a decision; a hidden evidence decision changes a resident's file or the reverse; hiding evidence saved without a comment | Negative bodies: foreign, unknown, duplicate, missing comment, `REJECTED` |
| D3 | Somebody else reopens, or the answer tells apart foreign, deleted and unknown | 404 for all three, also for a subscriber |
| D4 | Subscriber view answers a non-subscriber or guest, carries the rejection comment, text, files or staff names, or lets a guest tell rejected from unknown | Exact closed DTO; guest, non-subscriber, subscriber who left, other city switched off; byte comparison of the public 404 |
| D5 | The mark "Your complaint" enters the public answer, or stays for the next person in the same tab; cached subscriber or own data survives sign-out | Public answer identical for guest and author; sign out, sign in as another resident, Back |
| D6 | Author learns the reason or person behind a hiding, or staff names; the public learns why something is hidden | Own DTO has a flag only; notes of Q-4 only |

### 2.3 Actions, data, start and screens

| # | Scenario | Check that should catch it |
|---|---|---|
| I1 | Public note is untrue: "after moderation" for hidden text, a note for failed or absent files, none for one hidden file | Table of text x files x evidence, each hidden, shown, failed, processing |
| I2 | Second moderator overwrites the first; a repeat adds a second log entry; a decision returns to `PENDING` | Two admins at once; lost answer |
| I3 | "Your complaint" missing: own list and history are paged in different orders, so one page of `/me/complaints?objectId=` is not enough | More own complaints on one object than one page |
| I4 | Reopened complaint in an inactive unit cannot be worked, or is lost in a switched-off city | Q-5: same unit; admin and controller see it; take, close, transfer |
| I5 | Reopened complaint keeps assignee, priority, closing comment on the row or old deadline; catalog down falls back to a constant | Assert every field; 502 and nothing saved |
| I6 | Portal shows `reopen` as "Waiting" without the reason; `toChangeEvent` or `staffRefusal` answers 500 for the new action or error | Route tests per refusal; history story |
| E1 | Upgrade from 6a fails or changes data; old pages open during the upgrade | See section 5 |
| E2 | Focus lost when the decided row leaves the list, the reopen button disappears or a note replaces a gallery | Story per state asserting the focused element |
| E3 | Session ends while the reason or comment is typed: lost, or given to the next person | Expiry during each form |

## 3. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, pii, external-input | 3.1 |
| performance | yes | perf, data-integrity | 3.2 |
| accessibility | yes | ui | 3.3 |

Run on isolated copies with invented data. **Start copies one after the other** (four at once build the same map cache). **Test scripts send only the project's own credentials, named one by one, never the whole shell environment.** If the guard hook refuses a command (in 6a it refused a script that set the moderation state), report it as not covered; do not work around it. Make decided data through the application's routes or the repository's own seed code.

### 3.1 Security

1. Matrix of state x viewer x route on real answers, through the gateway and directly: text, hidden file, hidden evidence, earlier round, reopened, rejected after reopening (S2, S5, D1 to D6).
2. A file still processing at the decision; a decision racing the file event (S1).
3. A link issued before hiding: dies within 10 minutes; no new one from any route or role other than author and staff; cache headers of the file answers (not checked so far).
4. Reopen: foreign ID, CSRF, stale version, window edge, deleted account; U+0000, lone surrogates, 0, 1, 1000, 1001 characters in reason and comment, markup shown as text.
5. Marker search for text, reason, comment, email and signed links in logs, outbox, queues, browser storage.

### 3.2 Performance

One machine, size and power source stated; no capacity claim. NFR-04: p95 of reads under 500 ms. Seed **100,003 or more complaints, all waiting**, one city holding most of them, about 40,000 resolved.

1. Waiting list: first and a late page, 10 at a time; the same with 99% decided, so only old rare ones wait; query plan uses the new index; no full count.
2. Decision and reopen under load, 10 at a time, with a parallel list reader; connections in use against the limit of 100; catalog paused and reopen inside the 5 s limit.
3. Public page, own page, card and object history with 1, 3 and 20 rounds (20 rounds x 6 files exceeds 100 links, S4); the history calls one public page per resolved complaint shown.
4. Migration and index build time on the seeded volume; residents' reads not worse than 6a; portal and resident bundle size.

### 3.3 Accessibility

WCAG 2.2 AA, 360 px, `uk` and `en`, keyboard and screen reader.

1. Moderation form: each choice has a name that says which text or file it is; "Show everything"; nothing preselected; errors and "another administrator was faster" announced; the disabled decision with its reason.
2. Focus after deciding, hiding, showing again, reopening, refusal and reload (E2).
3. "Hidden" and "Not shown to the public" not by colour or icon alone; rounds of evidence with headings and dates; galleries with distinct names.
4. Reopening end date and `REOPEN_WINDOW_EXPIRED` announced, typed text kept; subscriber view and "Your complaint" mark readable in the list.

## 4. Missing NFR criteria

Not compared with `acceptance-criteria.md`. Each needs an `AC-NFR-*` criterion or an explicit waiver.

1. No content that was not decided as shown is ever public, whatever the order of file events (S1, S2).
2. Every page with evidence works for any number of rounds (S4).
3. Scope on every new route; unknown, foreign and forbidden-to-know alike (D1, D3, D4).
4. No text, reason or comment in events or logs (S9).
5. A repeated decision or reopening is never refused after it was saved and never acts twice (S6, I2).
6. NFR-04 for the waiting list and the pages with rounds, with the volume named.
7. WCAG 2.2 AA with focus, 360 px and both languages for the new screens.
8. Upgrade from 6a keeps data and queues and starts with one command.

SPEC-ISSUE candidates:

- Limit on rounds or files per complaint, or batching (S4).
- Whether showing hidden evidence again needs a comment.
- What the author's page marks on a rejected complaint, where nothing is public.
- Personal data in the permanent hiding comment (the reason has a warning in DF-11): warning or waiver.

Accepted by the human, not to be raised as defects: evidence is public at once and nobody is told of new evidence (DF-6); old links live up to 10 minutes (D-09); a resolved, reopened and rejected complaint leaves the public pages (Q-1).

## 5. Before acceptance: automated tests, upgrade, regression

Must exist and pass at the lowest layer that proves it:

| Layer | What |
|---|---|
| Unit | Visibility table (state x viewer x file, all rounds); window edges with `Clock`, including a clock change; moderation command; repeat of reopen |
| Integration | S1, S6, S7, S8 with barriers; S3 with release job; atomicity of decision, log and reopen with outbox; over 100 files |
| Contract | Closed schemas of every new answer and `complaint.reopened.v1`; problem code |
| API | Permission matrix and `completeness.spec.ts` for new routes and the new target "followed and rejected"; gateway bypass; `public-answers.spec.ts`; `log-scan.spec.ts` |
| Storybook | New forms, notes and states, focus, 360 px |
| E2E | One journey: close, moderate, hide evidence, reopen, close again |

The D-07 and note changes alter existing expectations (`visibility.spec.ts:57`, approved texts). Change them by name in the spec, never to get green.

**Upgrade from 6a** (start from commit `8c279c4` with data, then `pnpm env:start`): complaints in every status, one closed, one rejected, one with a failed and one with a processing file, a submission and a closing attempt unfinished, unsent outbox rows. Check: counts and log unchanged; all except rejected ones are in the waiting list (rejected none); public answers show no more than before until a decision; 6a closings reopen by the present setting; a repeated 6a action still succeeds; second start changes nothing; portal and site loaded before the upgrade do not break.

Regression: staff card schema, stories and pacts; `authorFiles` shared by card and own page; closing (now writes `reopen_until`); upload and evidence release; account deletion; sign-out cache. Run the full gate with `integration`, `contract`, `api`, `storybook` and `e2e`.

## 6. Exploratory charters

1. Explore one complaint with photos and a video in two browsers, hiding and showing items while guest, author and subscriber pages stay open and are reloaded or gone back to, to discover content that stays visible or notes that lie.
2. Explore close and reopen several times with different files, then transfer and reject, reading every role's page, to discover evidence or comments in the wrong round or for the wrong reader.
3. Explore moderation as a portal admin with a long queue, on a phone and by keyboard, to discover how easily the wrong item is published: similar thumbnails, a video not played, the list moving under the pointer.
4. Explore reopening near the end of the window on a slow or cut network, with double taps, two tabs and a session that ends, to discover a lost reason or a wrong success or failure message.
5. Explore one rejected complaint as subscriber, former subscriber, other resident and guest, following old links and the history, to discover more than D-05 allows or a dead end.
6. Explore a shared browser: sign out and in as another resident on object windows and complaint pages, to discover another person's "Your complaint" mark or data.
7. Explore the Ukrainian texts, help and public notes as a resident would read them, to discover wording that suggests why something is hidden or promises what the product does not do.

## 7. Cannot be verified here

- A real phone and camera, a real screen reader, Safari and Firefox, a clean clone, Ukrainian texts by a native reader.
- Production load, several instances, a cold cache.
- Whether moderators judge rightly, and whether the city staffs the role (until then every text stays hidden).
- Copies already saved, cached or shared before content was hidden.
- Notifications about reopening and overdue handling of reopened complaints (step 7).
