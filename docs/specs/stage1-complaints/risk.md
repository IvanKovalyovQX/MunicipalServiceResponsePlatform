# Risk triage: stage1-complaints

**Tier:** critical. Written while the spec was being written, without reading it or any acceptance criteria. Based on the reconciliation (X-1, X-2, Q-1 to Q-8, agreed 2026-12-25), both BA reviews, `docs/app-core/`, `docs/PROJECT-SPECIFICATION.md` and the code. Code reading only: nothing was run.

Scope: part A is the service (`complaint-service`, additions to catalog, media and gateway); part B is the resident's screens. Staff actions, moderation and reopening are step 6; emails and the overdue job are step 7.

References: "tech" = `reviews/ba-technical.stage1-complaints.md`.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | Resident routes, owner-only reads, a public page without a session (Q-6), new catalog credential, internal media calls, subscriptions by complaint ID |
| `pii` | yes | Free text, photos, author link; PRV-01, PRV-02, PRV-07; `LogEntry.actor` in `domain/transitions.ts` carries the resident's ID |
| `money` | no | Nothing billed. The daily limit (CMP-10) is an abuse guard (2.4) |
| `data-integrity` | yes | New database and migration, append-only log, attach and release across services, idempotency, new consumers |
| `external-input` | yes | Description, IDs, cursors, `Idempotency-Key`; files arrive through the step 4 pipeline |
| `perf` | yes | Public history on every object window, two-group cursor, calls to geo, catalog and media under a 5 s gateway limit (`api-gateway/src/upstream.ts`) |
| `ui` | yes | Form with upload, two tabs, "My complaints", complaint page, deletion text (part B) |
| `public-contract` | yes | Complaint API, `GET /cities/{id}/limits`, `GET /media` and `/staff/media`, internal catalog read, `complaint.created.v1`, new consumers |

## 2. Failure scenarios

"Silent" means no user or log shows it. "Permanent" means it cannot be repaired afterwards.

### 2.1 Silent or permanent

| # | Scenario | Why | Check that should catch it |
|---|---|---|---|
| S1 | The resident's ID, description or another personal value gets into `complaint_log` (actor or payload) | Permanent: entries are never changed (invariant 7), so PRV-07 fails for ever | Database constraint (no `actor_id` for a resident); search of log rows for the ID and a text marker; update, delete and truncate refused |
| S2 | Files of a saved complaint are released: recovery runs beside the save or a retry, or a lost commit answer is read as "not saved" | Permanent: deleted after 24 hours while the complaint still lists them | Release only under the attempt's lock and after proving that no complaint exists; crash and lost-answer test at every step, then move `Clock` past 24 hours |
| S3 | Release overtakes a slow attach (`decideRelease` answers `LEAVE`, media keeps no trace) | Silent: files stay attached to no complaint for ever | Recovery waits longer than any request can live, or verifies with `query`; test with a delayed attach |
| S4 | A submission or subscription is saved after `citizen.deleted.v1` was applied (an assertion lives 60 s; a repeated attach answers `ALREADY` for an erased owner) | Silent and permanent: a dead account stays linked | Erased-account marker under a lock, as media does; both orders, held at a barrier, for submit and `PUT` subscription |
| S5 | Deletion misses a place: complaint, attempt and idempotency rows, subscriptions, daily-count data, outbox payloads, logs that pair account and complaint IDs | Silent; logs and published outbox rows stay | Delete an account, then search every table, queue and log for its ID |
| S6 | Events are lost or blocked: the identity or media relay does not declare the complaint queue; a handler that always fails holds the one-at-a-time queue without end | Silent: deletions wait behind a media event; files stay "processing" | Publisher-first start test; every event type, unknown file, repeat and reverse order; a failing file event must not hold a deletion unnoticed |
| S7 | `media.ready` or `failed` arrives between attach and save, or a later write puts `PROCESSING` back | Silent: the status never ends | Attempt rows with file IDs committed before attach; a final state wins |
| S8 | Wrong routing: a category of another city, city or district taken from the client, a catalog error read as "no route" | Silent: the complaint waits unrouted until step 6 | City and district from the object; category checked against that city; an outage refuses and saves nothing |
| S9 | Wrong stored facts: `due_at` from a wrong unit or a constant, missing name or address snapshot, `moderation_status` not `PENDING` | Permanent (SLA-05), or a disclosure | Values asserted with changed city settings; snapshot read after rename, hide and city disable |
| S10 | The log entry or `complaint.created.v1` is not written with the complaint; the event carries author or text, or reaches `notification.events` | Silent until step 7 or stage 2 | Fault between writes; exact event schema; binding list asserted |

### 2.2 Disclosure

| # | Scenario | Check that should catch it |
|---|---|---|
| D1 | Public history, page or similar list returns text, file or preview links, number, author, unit or due date | Exact closed schema for each public answer; marker values searched in every body; rows with pending, approved, hidden-text and hidden-file states set up in tests (PRV-02, PRV-06) |
| D2 | `links` is asked for report files of an unapproved complaint, or for hidden evidence | Table test of which IDs are sent to media, by viewer and state |
| D3 | A rejected complaint is visible publicly, or its answer differs from an unknown ID (HIS-07) | Same body and status on history, page, similar list and subscription |
| D4 | Another resident reads `/me/complaints/{id}` or lists or removes files; `objectId`, cursor or ID widens "my" lists | Matrix: other resident, staff session, guest, unconfirmed email; the same 404 for foreign and unknown |
| D5 | Public answers differ for the author or a subscriber (a cookie read on a public route), or are cached | Identical bytes with and without a session; `no-store` |
| D6 | The internal catalog read is reachable through the gateway or accepts another caller's credential; the limits route exposes other settings or unpublished cities | Extend `gateway-bypass.spec.ts`; each token opens only its routes |
| D7 | Description, signed links or `Idempotency-Key` in logs, problem details or events (invariant 8) | Log scan with a description marker, database and dependency outages included |

### 2.3 Submission integrity

| # | Scenario | Check that should catch it |
|---|---|---|
| I1 | A retry after 502 or time-out makes a second complaint: the form takes a new key, or the gateway drops the header | Lost-answer test through the gateway; `HttpClient` and `pass-on.ts` send the key; same key while the form is open |
| I2 | A key is shared between residents, or reused with other content and answered with the first complaint | Two accounts, one key; changed text, category, object and files |
| I3 | A repeat is judged by the daily limit, category or file checks before being recognised | Repeat of the 10th; repeat after the category is disabled |
| I4 | Parallel submissions pass the limit, or the day is counted in UTC | 11 in parallel; days of 23 and 25 hours at the city's midnight with `Clock` |
| I5 | The same files in two parallel submissions; the refusal of one releases the files of the other | Parallel test with the same file IDs and different keys |
| I6 | `UPLOADING` or `FAILED` files accepted (`submit.ts` ignores the status), or refused without naming the file | Domain table test; each media refusal mapped to a file |
| I7 | Text that the database cannot store (NUL, lone surrogate) fails after attach | Validated before any call; 9, 10, 2000 and 2001 characters with emoji and spaces |

### 2.4 Resources and abuse

| # | Scenario | Check that should catch it |
|---|---|---|
| E1 | Geo, catalog, query and attach, up to 3 s each, exceed the gateway's 5 s: saved but shown as failed | One shared time budget; slow-dependency test |
| E2 | History calls media once per closed complaint (`links` takes one complaint) | Count the calls per page; history stays readable with media down |
| E3 | Refused submissions, or subscribe and unsubscribe, repeated without bound | No requirement limits the request rate: decide or waive |
| E4 | Stale attempts pile up or recovery stops | Recovery runs after a restart; old attempts are visible |
| E5 | A city value of `max_photos` + `max_videos` above 30 breaks every full submission | Test the value; bound it (step 8) |

## 3. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, pii, external-input | 3.1 |
| performance | yes | perf, data-integrity | 3.2 |
| accessibility | yes | ui | 3.3 |

### 3.1 Security

Local or test stack only; invented text and coordinates.

1. D1-D7 on the real answers, through the gateway and directly against the service.
2. S1, S4, S5: account deletion with a submission and a subscription in flight, then a search of databases, queues and logs.
3. IDOR and CSRF on every new route, including `GET /media` and `/staff/media` (own unattached files only).
4. Input: oversized and malformed body, IDs, cursor, key and text; markup in the description shown as text on every screen; the sign-in return path through the form.
5. Upload from the browser: no signed policy or link left in logs, addresses or browser storage.

Password, 2FA and file decoder testing are not needed: unchanged since steps 2 and 4.

### 3.2 Performance

One machine, test stack; record its size. Not a production capacity claim. The requirements give no data volume, so the report must state the seeded one.

1. NFR-04: 95% of reads under 500 ms, excluding file downloads, for public history (first and a late page), similar complaints, complaint page, "My complaints", own page, limits and `GET /media`; seed one object with hundreds of complaints inside a large total. Check the query plans.
2. Submission time with 6 files, under parallel load and with one slow dependency, against the 5 s gateway limit (E1). NFR-04 covers reads only.
3. Calls to media per page (E2).
4. NFR-05 (map interactive within 3 s on 4G) not worse: bundle growth and the history request when a window opens.

### 3.3 Accessibility

WCAG 2.2 AA (NFR-03), 360 px (NFR-02), `uk` and `en` (NFR-01).

1. Keyboard and screen reader: object window tabs, category with examples, file picker, progress, processing and failure of each file, remove, submit.
2. Errors tied to fields and announced; text and files kept (CMP-04, Q-2); daily limit and outage messages.
3. Focus after the success message and the return to the district map (CMP-07, CMP-08); Escape, Back and unsaved text; return after sign-in (AUTH-05).
4. Statuses, empty states and similar complaints not shown by colour alone; reflow and target size; long Ukrainian text.
5. Text alternatives for resident photos, evidence and silent video.
6. axe on every new story, the states of TESTING section 5, and a manual pass.

## 4. Missing NFR criteria

Not compared with `acceptance-criteria.md`. Each of these needs an `AC-NFR-*` criterion or an explicit waiver.

1. No resident identifier or complaint text in the complaint log, events or service logs (S1, D7).
2. No link to a deleted account, whatever the order of events (S4, S5).
3. A crash or lost answer at any point of submission loses no file of a saved complaint and leaves none attached without one (S2, S3).
4. Events are not lost before the first start, and a failing file event does not silently stop deletions (S6).
5. Public answers are identical for everybody and hold only the agreed fields (D1, D5).
6. NFR-04 for the new reads, with the data volume and machine named.
7. A submission time bound that fits the gateway limit.
8. History and own lists work while geo, catalog, media, identity and RabbitMQ are down (tech 3.4).
9. WCAG 2.2 AA, 360 px and both languages on the new screens.
10. An upgrade of an existing installation keeps data, queues, sign-in emails and file deletion.
11. Test suites leave development databases, queues and buckets unchanged.

SPEC-ISSUE candidates:

- How the form knows that a complaint is the resident's own or already joined, if the public answer is the same for everybody (CMP-06, Q-6).
- What is answered for the same key with other content, and for a key repeated while the first request still runs; how long keys are kept.
- How long recovery waits before it releases, and what a retry gets meanwhile.
- Request rate limits for submission and subscription (E3).
- Unsubscribing from a complaint that was later closed or rejected must stay possible.
- What the public page shows when all files have failed.
- No release to residents before steps 6 and 7: CMP-07 promises an email that is not sent, and nothing can be moderated.

## 5. Regression scope

| Existing behaviour | How it can break | Guard |
|---|---|---|
| Sign-in emails, account deletion, file removal | Relays of identity and media gain a queue; existing names and arguments must not change | Identity, notification and media suites; upgrade on the existing RabbitMQ volume |
| Gateway | New upstream; `/objects/{id}/complaints` and `/cities/{id}/limits` share prefixes with geo and catalog | Gateway tests, permission matrix, bypass test |
| Object window, map, return path | Tabs and form change focus, Back and Escape (`object-dialog.tsx`) | Stories and existing citizen-web tests |
| Catalog access | Fourth credential; the start refuses equal tokens | Catalog integration tests and env set-up |
| Log scan | Fixed list of services and secrets (`log-scan.spec.ts`) | Add the complaint log, its tokens and database |
| Start and CI | New database, migration filter, port, `.env` values, contract order in `turbo.json`, 15-minute integration job | `pnpm env:start` on current volumes and on a clean clone |

Run the full gate, `integration`, `contract`, `api`, `storybook` and `e2e` included, plus one manual upgrade.

## 6. Exploratory charters

1. Explore the form on a real phone at 360 px over a throttled, interrupted network with large HEIC and video files, to discover lost text, duplicate complaints, used-up upload places and a "failed" message for a saved complaint.
2. Explore one complaint address with two accounts and a guest window (history, similar list, copied links, Back after sign-out), to discover what one person sees of another's text, files or ownership.
3. Explore killing `complaint-service`, media, catalog and RabbitMQ during submission, then waiting past recovery, to discover vanished files, endless "processing" and misleading messages.
4. Explore deleting an account while a form is open and a submission runs on another device, then reading the database, queues and logs, to discover anything that still points to the person.
5. Explore the whole resident path by keyboard and screen reader in Ukrainian, with a failed file, a disabled category and the daily limit reached, to discover dead ends and unclear messages that axe does not see.
