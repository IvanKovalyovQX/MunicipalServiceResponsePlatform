# MSRP project specification (as built)

This document describes what the Municipal Service Response Platform does **now**. It is not the target product: [REQUIREMENTS.md](app-core/REQUIREMENTS.md) defines required behaviour and wins any conflict, and [ARCHITECTURE.md](app-core/ARCHITECTURE.md) describes the target design. Differences are listed in [Open points](#12-open-points-and-drift), not resolved here.

State on 2026-12-27: stage 0 (foundation) and stage 1 step 1, sign-in (`stage1-sign-in`, including Change 1), step 2, map objects and search (`stage1-map-objects`), step 3, the catalog (`stage1-catalog`), step 4, photos and videos (`stage1-media`), step 5, residents' complaints (`stage1-complaints`), and the first delivery of step 6, staff work on complaints (`stage1-queue`, delivery 6a), are built and accepted, and so are both deliveries of step 7: emails to residents about their complaints (`stage1-emails`, delivery 7a) and overdue complaints becoming a priority (`stage1-deadline`, delivery 7b). Step 8 has seven deliveries, all built and accepted: categories in a new admin panel (`stage1-admin-categories`, delivery 8a-1), departments in it (`stage1-admin-departments`, delivery 8a-2), routes in it (`stage1-admin-routes`, delivery 8a-3), the settings of a city in it (`stage1-admin-settings`, slice 8b-1), the rejection reasons of a city in it (`stage1-admin-reasons`, slice 8b-2), the Help section of the staff portal (`stage1-help-portal`, slice 8c-1) and that of the admin panel (`stage1-help-admin`, slice 8c-2; section 3.14 covers both). Slice 8b-2 was accepted by the human after the code review, without acceptance testing by hand and without its accessibility pass (section 11). One criterion of step 4, AC-15, is only partly verified (section 3.5). Step 7 is complete, so it no longer holds back the release of complaints to residents; open checks of earlier steps (section 11) and the legal questions in [README.md](app-core/README.md#to-clarify-before-launch) remain. Moderation and reopening are delivery 6b.

Delivery 6b was accepted on 2026-12-25 and its description is still to be added, so statements here that it is not built are outdated.

## 1. Overview

| Part                   | What it does now                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `citizen-web`          | Public city and district map with objects, search and object history; submitting and following complaints; resident registration, sign-in, recovery and account       |
| `service-portal`       | Staff access request, sign-in with 2FA, request decisions, staff administration; complaint lists, card and everyday work on complaints; Help with the articles of the person's role (section 3.14) |
| `admin-panel` | Platform administrator only: sign-in with 2FA, choice of a city, categories of complaints (section 3.9), departments (section 3.10), routes (section 3.11), settings of a city (section 3.12), rejection reasons (section 3.13); Help with the articles of the platform admin (section 3.14) |
| `api-gateway`          | Single public entry: forwards listed routes, CSRF check, session check                                           |
| `geo-service`          | Published cities and districts, map objects, search, map releases                                                |
| `identity-service`     | Accounts, access requests, roles, 2FA, sessions, one-time links, attempt limits                                  |
| `catalog-service`      | Categories, departments, units, routes, settings and rejection reasons of each city; public categories, units, limits and enabled rejection reasons; changes of categories, departments, routes, settings and rejection reasons by the platform admin, with an audit log |
| `media-service`        | Upload, scan, conversion and deletion of photos and videos                                             |
| `notification-service` | Sends account, access-decision and complaint emails                                                              |
| `complaint-service`    | Submission, object history, complaint pages, own complaints and subscriptions; staff lists and actions; marks overdue complaints; says whether a category has complaints                                          |
| `tools/osm-import`     | Imports and updates a city from OpenStreetMap, names objects, seeds a test city, publishes map tiles             |
| `tools/google-double`  | Local stand-in for Google in development and tests                                                               |
| Shared packages        | Contracts, UI components (help articles included) and Storybook, map, i18n, service kit, test kit, configuration                          |

Of the slices of stage 1, only the stage check (slice 9) is left to build; moderation and reopening (delivery 6b) are built and not yet described here. Not built: the email to controllers about an exceeded threshold (NOT-04, stage 2); editing email templates in the admin panel (stage 3); the documentation editor (DOC-06, stage 3); help for residents; the overdue threshold (stage 2, with NOT-04); a staff page in the admin panel (ADM-09, stage 3; blocking staff, STF-06, is built in the staff portal); the map editor (stage 3); analytics, SSO, real Diia.

## 2. Public map

Available to everyone without sign-in (A8).

| Requirement    | Built behaviour                                                                                                                                                   | State                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| MAP-01         | `/` opens the default city (configured, otherwise the first one) divided into districts, with names in the interface language                                     | Built                   |
| MAP-02         | Clicking a district, or choosing it in the list, opens `/cities/{cityId}/districts/{districtId}`                                                                  | Built                   |
| MAP-03         | The district map shows buildings, street sections and areas (parks, squares, stops), with a legend; all are clickable. No courtyards until the stage 3 map editor | Built                   |
| MAP-04         | Clicking or tapping an object highlights it and opens a modal window (section 2.3)                                                                                | Built                   |
| MAP-05         | A click takes a building, then an area, then a street section; within one type the smaller object                                                                 | Built                   |
| MAP-06         | Search by address, street, name or former name opens the district and highlights the result (section 2.4)                                                         | Built, see known limits |
| MAP-07         | District list, search, and nearby objects and street sections as lists; objects without an address or name are labelled by the nearest address                    | Built                   |
| MAP-08         | A district page links back to its city. With two or more published cities, city and district pages list them, the current one marked                              | Built                   |
| MAP-09         | The map credits OpenStreetMap contributors                                                                                                                        | Built                   |
| NFR-01, NFR-02 | Interface text is in `uk` (default) and `en`; the language is remembered in the browser; screens of this stage work from 360 px                                   | Built for these screens |

Loading, empty, not-found and error states are shown. The map is replaced by a message only if it cannot be opened at all; a failed tile leaves the map and the selection. The panel, search and object window keep working without the map. The map does not depend on `identity-service`. Every district shows its objects at 360 px.

### 2.1 Public map API

- `GET /api/v1/cities`: active cities with a published map release (name `uk`/`en`, time zone, bounding box, tiles URL).
- `GET /api/v1/cities/{cityId}/districts`: active districts of such a city; 404 otherwise.
- Cursor pagination, `limit` 1 to 100, default 50. Errors are `application/problem+json`.
- `GET /api/v1/objects/search?cityId&q&limit&cursor`: `limit` 1 to 50, default 10. Items are objects or streets (`kind`, ID, type, district, title, detail, section count, bounding box). The cursor belongs to its query; paging ends after 10,000 results. 400 invalid, 404 city unknown, unpublished or disabled, 503 search failed, took over 2 s or the city has old data.
- `GET /api/v1/objects/{id}`: city, district, type, status (`ACTIVE`, `HIDDEN`), title and detail in `uk`/`en`, bounding box. 400 malformed ID; 404 unknown, or city unpublished or disabled.
- `GET /api/v1/objects/{id}/segments`: active sections of that street in that district, `limit` 1 to 200, default 50, with a cursor. 404 also for a non-street.
- `GET /api/v1/objects/{id}/nearby`: up to 20 active objects within 100 m, closest first; empty for a hidden object.
- All are public and read-only, and carry no OSM source or edit data. The gateway answers 502 when `geo-service` fails or does not answer, including an object read that exceeds its database time limit.

### 2.2 City import

- `pnpm map:import <city> [--publish] [--refresh] [--if-missing]`. Without `--publish` the data is staged and a report is printed (counts, buildings without an address, objects outside districts, overlaps, names taken from a distant address, new, renamed and hidden districts). With `--publish` it is merged and new tiles are released in one transaction, after a check that the closest zoom holds every object under its own ID; on failure the live map stays as it was and the command exits non-zero. City configuration exists for Kyiv.
- `pnpm db:seed` publishes a small fictional test city (a second one with `SEED_SECOND_CITY=true`). A local installation therefore lists the test city beside Kyiv.
- Street lines are split at intersections into segments of at most 300 m, widened by road class, and buildings are cut out. Bus and tram stops become circles. An object goes to the district holding most of its area.
- On re-import, buildings and areas are matched by OSM ID, then by outline overlap (at least 50%); street sections by overlap only. Unchanged source data keeps every ID. Missing objects are hidden, not deleted. Rows marked as manually edited are not changed (nothing can set that mark yet).
- Districts are matched by OSM ID, then Ukrainian name, then mutual best boundary overlap of at least 50%, so a renamed district keeps its ID and its units. After a split or merge the part with the largest overlap keeps the ID; staff of a district that disappears are not moved.
- Tiles are PMTiles files, one for the city and one per district, in a publicly readable bucket, versioned by release. They hold IDs and areas, no texts.
- **Names, stored in `uk` and `en`.** English is the OSM English name, otherwise official transliteration. An object without an address or name is labelled by the nearest addressed building, at any distance ("Building without an address (near ...)", "Unnamed street", "Unnamed area"). Named street sections are told apart by crossing streets, then nearest address, then part number. Other objects with the same title in a district are numbered "(1 of 2)" from north to south.
- **Updating an installation.** Each release records a data version. `env:start` and `db:seed` import again a city whose release is older, from the cached download and without a manual report review, keeping object and district IDs. If the update fails, they print a warning with the command to repeat and carry on: the old map and object windows work (titles are the Ukrainian address or the type), search of that city answers 503. A failed first import stops the start.

### 2.3 Objects and the object window

- From zoom 15 a click or tap selects an object; below it, it zooms in around that point. Dragging, pinching and clicking empty space select nothing. The selected object has a dark outline, which stays after the window closes until another is chosen or the district is left.
- The window is modal: title, section detail (named streets), type, district, nearby objects, close button and, for guests, "Sign in", which returns to the same object. It has loading, error with retry, "no such object" and "no longer on the map" (hidden object) states. It also has "Submit a complaint" and the history and own-complaint tabs (section 3.6).
- An object's link is `/cities/{cityId}/districts/{districtId}?object={id}`. A wrong city or district in it is corrected. Close, Escape and Back close the window; choosing a nearby object replaces the history entry.
- `?street={id}` highlights all sections of a street in the district and lists them in the panel, west to east.

### 2.4 Search

- A field on city and district pages searches the current city in Ukrainian and English at once, including generated labels and former street names. It starts on Enter or the button.
- Words match from their beginning, in any order. Letter case, apostrophes, `ґ`/`г`, Latin look-alikes in Cyrillic words, punctuation, house number spelling (`7-В`, `7в`) and street-type words with their abbreviations are equivalent. Typos, district names and cross-city search are not supported.
- A street is one result per district; a street with one section there opens that section. Order: exact house number, streets, objects with their own address or name, generated labels. 10 results, then "Show more"; no total.
- Hidden objects are not found. The query stays out of the page address and logs and is lost on reload.

## 3. Catalog, complaint rules and files

### 3.1 Catalog data

Detail: [catalog feature spec](specs/stage1-catalog/spec.md). `catalog-service` has its own `catalog` database. Every published city, test cities included, gets its own copy once:

- **Categories and departments (ADM-06, section 7.3).** Public amenities, plumbing, electrical, road and repair, in that order, with names and examples in `uk` and `en`. Each category has a main department of the same code. All are enabled at first; a platform admin can change, add and delete categories (section 3.9) and add, rename and delete departments (section 3.10).
- **Units and routes (LIF-01, LIF-02).** A unit of every department in every active district, and a route from each category in that district to the unit of its main department. A platform admin can set, change and remove routes (section 3.11). A missing route is a normal state; a route to an inactive unit counts as none. A new district gets its units and routes automatically, also from categories that an admin added or disabled and for departments that an admin added; a deleted department gets none.
- **Settings.** At first: resolution deadline 336 hours, reopening window 168 hours, 10 complaints per calendar day, 5 photos of 10,485,760 bytes, 1 video of 104,857,600 bytes. A platform admin can change all seven (section 3.12). The database refuses an unknown key or a negative number; the allowed ranges are checked by the admin change only.
- **Rejection reasons (LIF-07).** At first `SPAM`, `NOT_MUNICIPAL`, `DUPLICATE`, `INSUFFICIENT_INFORMATION`, with `uk` and `en` texts; each city has its own list, and a platform admin adds, renames, disables and enables its reasons (section 3.13). The database refuses a code that is not 1 to 64 capital letters, digits or `_`.

IDs of the initial departments and categories are computed (UUIDv5) from the city ID and the code; those that an admin adds have random IDs. Unit IDs are computed from the district ID and the department's code, so all IDs are permanent; unit IDs of the initial departments are the same as before the catalog existed. A unit is **active** when its city is published, its district is active and its department is not deleted. Units are never deleted. A synchronisation never overwrites or recreates data given earlier, including an admin's changes and values changed directly in the database; a deleted category or department and a removed route do not come back.

**Used and not used:** routes and settings apply to complaints (section 3.6), and the file size limits also to uploads (section 3.5). `complaint-service` reads them with the category, district, unit and rejection reasons through the internal `submission-rules` call, and unit names through the internal unit list. The reopening window sets, at closing, the last moment at which the author can reopen (LIF-09, section 3.4). Enabled rejection reasons have a public read (section 3.2), used by the staff rejection form; the platform admin manages them (section 3.13). Of the catalog, categories, departments, routes, the seven numeric settings and rejection reasons can be changed; there are no email templates (stage 3) or overdue threshold (stage 2), so ADM-08 is met only in part.

### 3.2 Public catalog API

- `GET /api/v1/cities/{cityId}/categories`: ID, name and examples in `uk` and `en`, `enabled`; disabled categories are listed too.
- `GET /api/v1/cities/{cityId}/units`: active units only, named "department, district", ordered by district ID and department.
- `GET /api/v1/cities/{cityId}/limits` (CMP-11): `maxPhotos`, `maxPhotoBytes`, `maxVideos`, `maxVideoBytes` (effective sizes, at most 256 MiB) and `complaintsPerDay`; 404 as below, 503 if a setting is missing.
- `GET /api/v1/cities/{cityId}/rejection-reasons`: code and name of the enabled reasons, also for a switched-off city.
- The two lists are public and read-only, with cursor pagination as in section 2.1. 400 for a malformed ID, a bad `limit` or an unknown cursor; 404 for an unknown, disabled or unpublished city; 503 before the first synchronisation or for a city whose districts were never read; 502 when the service does not answer.

### 3.3 Learning cities and districts

The catalog reads the public API of `geo-service` every 60 s (every 5 s until the first success), one run at a time across instances, and answers reads only from its own database. A new, renamed, hidden or returned city or district is reflected within 2 minutes. A renamed district keeps its unit IDs; a district that gets a new ID leaves the old units inactive, and staff are not moved.

A failed, partial or invalid answer changes nothing for what it concerns; one city's failure does not stop the others. A successful answer with no cities or no districts is applied: the units become inactive and return with a later answer. Each city is written in one transaction. The service is ready after its first successful synchronisation; after that readiness needs only its database, also across restarts. The catalog publishes no events (`catalog.changed.v1` comes with its first consumer).

### 3.4 Complaint domain model

The rules of `complaint-service`. Residents use submission (section 3.6) and reopening, and staff their actions (section 3.7).

- **Statuses (LIF-01, LIF-03, LIF-05, LIF-07 to LIF-09):** `OPEN`, `IN_PROGRESS`, `CLOSED`, `REJECTED`. `take` (`OPEN` to `IN_PROGRESS`), `release` (back to `OPEN`; assignee or system), `return` (the same by a portal admin, with a comment), `transfer` (to `OPEN`; new category or district, or neither for an unrouted complaint that now has a unit, and a comment; deadline kept), `reject` (from `OPEN` or `IN_PROGRESS`; listed reason and comment), `transfer` and `reject` of an `IN_PROGRESS` complaint only by its assignee or a portal admin (ROLE-05), `close` (from `IN_PROGRESS`; assignee only), `reopen` (from `CLOSED`; author only; within the window, the last instant included). Every other transition is refused.
- **Reopening (LIF-09, SLA-04).** The author reopens their own closed complaint with a reason. The last moment is fixed at closing from the city's reopening window and shown to the author; a later change of the setting does not move it. A complaint closed before reopening was introduced has none and follows the present setting. The complaint is `OPEN` again in the same unit without an assignee, with a new deadline and no priority.
- **Evidence (LIF-05, LIF-06):** closing needs at least one evidence file, every file `READY` and owned by the assignee, within the count limits. A comment is optional.
- **Submission (CMP-02, CMP-03, CMP-10):** description of 10 to 2000 characters after trimming, an enabled category, at least one `PROCESSING` or `READY` photo or video owned by the author, count limits and a daily limit. File size and format are checked by `media-service`.
- **Unrouted (LIF-02):** a complaint without a unit is `OPEN` and cannot be taken. It is in the "Unrouted" list (section 3.7).
- **Deadline (SLA-01, SLA-02, SLA-04):** set from settings at submission and reopening; overdue from the exact deadline; `markOverdue` sets the priority once, run by a job (section 3.8).
- **Log and concurrency (LIF-04, LIF-10):** each change returns a log entry, and each action of a person described here raises a version, while becoming a priority does not; a stale version is refused. The log is stored append-only; a resident's entry holds no ID.
- Limits, windows and reasons are passed in as settings; the description length is a constant.

The model checks who may do an action (author, assignee, portal admin, system); the checks of role, city and unit are made by the service around it (section 3.7).

### 3.5 Photos and videos

Detail: [media feature spec](specs/stage1-media/spec.md). Residents send files from the complaint form (section 3.6), executors from the closing form of a complaint (section 3.7). `media-service` has its own `media` database and two private buckets (uploads, results).

**Who (ROLE-02).** A resident with a confirmed email (`/api/v1/media/...`) and an executor (`/api/v1/staff/media/...`). Guests get 401; an unconfirmed resident, controllers and administrators get 403 on their own prefix. A file belongs to one account; another account's, an unknown or a removed file answers 404.

| Operation              | Behaviour                                                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST …/uploads`       | `kind` (`PHOTO`, `VIDEO`), `size`, and for a resident `cityId`. 201 with the file ID and a form that uploads straight to storage: one key, exactly `size` bytes, 15 minutes |
| `POST …/{id}/complete` | Starts processing; 409 if nothing was uploaded; repeating it returns the current state                                                                                      |
| `GET …/{id}`           | Kind, status, size, whether attached, reason, expiry, and a 10-minute preview link for an own `READY` unattached file. No link to the full file or to the upload            |
| `GET /api/v1/media`, `GET /api/v1/staff/media` | Own files that are not attached, removed or expired, newest first, with their city (residents and executors) |
| `DELETE …/{id}`        | Removes an unattached file and stops its processing; 409 for an attached one                                                                                                |

- **Upload limits.** The size limit is the city's setting at the time of the request (initially 10 MB photo, 100 MB video; section 3.12), never above 256 MiB; over it is 422 `MEDIA_LIMIT_EXCEEDED`. An account has at most 30 unattached files, then 429 with `Retry-After`; a removed file keeps its place until its form expires. The photo and video counts of CMP-03 are applied when a complaint is submitted, not at upload. A resident needs a published, active city (400 otherwise); an executor can also upload for a switched-off city.
- **Formats (CMP-03).** Decided by the content, never by a name. Photos: JPEG, PNG, WebP, HEIC. Video: MP4, MOV, WebM with H.264, HEVC, VP8, VP9 or AV1. At most 100 megapixels; at most 4096 by 2160 in either orientation and 300 whole seconds.
- **Statuses.** `UPLOADING`, `PROCESSING`, then `READY` or `FAILED`, both final. Reasons: `TOO_LARGE`, `UNSUPPORTED_FORMAT`, `TOO_LONG`, `DAMAGED`, `UNSAFE`, `PROCESSING_FAILED`. No email and no penalty follow.
- **Processing.** The service reads the upload once, scans the whole copy with ClamAV, then checks the type and converts in a container without a network, one per file. A photo becomes an upright sRGB JPEG of at most 4096 px; a video an MP4 (H.264, at most 1080p and 60 frames a second, HDR tone-mapped) without sound; each gets a JPEG preview of at most 480 px. Nothing is enlarged.
- **Privacy (PRV-05).** Results carry no location, time, device or other tag of the source. The original is deleted once the file is `READY` or `FAILED`; a failed file keeps only its record.
- **Retries.** A file is never `READY` without a completed scan. While the scanner, storage or Docker is away it stays `PROCESSING` and is retried every 30 s without using up its 3 attempts; 24 hours after completion it fails. Photos and videos have separate workers, and accounts take turns. The time limits of 60 s (photo) and 20 min (video) apply to the conversion container.
- **Deletion.** An unattached file is removed 24 hours after the upload request (up to an hour later, at the hourly cleanup). A deleted resident account loses its unattached files; attached files stay without an owner (PRV-07). Attached files are never deleted. Records are kept, and only objects that the database knows are deleted.

**Internal calls**, with a credential of their own and not routed by the gateway. `complaint-service` uses all four, for residents' files and for staff evidence.

- `attachments`: 1 to 30 `PROCESSING` or `READY` files of one owner and city to one complaint (`REPORT` by a resident, `EVIDENCE` with a closure number by staff), all or nothing; a repeat changes nothing.
- `releases`: undoes an attachment whose complaint or closure was not saved; the files get 24 hours. The caller must do this, or the files stay for ever. For evidence it happens only after the complaint has been closed or rejected (section 3.7).
- `query`: facts of up to 100 files. `links`: 10-minute links to files and previews of one complaint. Who may see them is decided by the caller (section 3.6).

**Events.** `media.ready.v1` and `media.failed.v1` (ID, and the reason) are published through the outbox and consumed by `complaint-service`.

**Verification of AC-15: partly.** On 2026-12-25 the human supplied one photo (860x573) and one 12 s SDR video with sound; both became `READY` with the same picture and no sound. Neither looks like a phone original (no location, camera data or HDR). HEIC photos, HDR video and turned shots of a real phone have not been looked at by a person, only tested with generated files; playback of the supplied video in a browser was not confirmed.

### 3.6 Residents' complaints

Detail: [complaints feature spec](specs/stage1-complaints/spec.md), section 4 (checks, error codes, texts). `complaint-service` has its own `complaint` database. History and public pages are open to everybody and answer everybody alike; submitting, own complaints and subscriptions need a resident session (ROLE-02, ROLE-04).

- **Submitting (CMP-02 to CMP-04, CMP-07).** `POST /api/v1/complaints` with an `Idempotency-Key`: object, category, description and at least one own file. City, district, object names and time zone come from the server; extra fields are refused. A file still processing is accepted; one uploading or failed is refused. If all files fail later, the complaint stays valid and the author sees why. The answer is an ID and a number (from 100001, gaps possible). The complaint is `OPEN` with moderation `PENDING`, a deadline and one log entry. A refusal saves nothing.
- **Repeats (CMP-09).** The same key and content returns the first complaint, also after settings or services have changed; the same key with other content is refused. A submission interrupted between attaching files and saving is finished by a repeat, or undone by a recovery job (every 30 s, after 120 s of silence). A request answers within 5 s; with `geo-service`, the catalog or `media-service` unavailable it is refused and nothing is saved.
- **Daily limit (CMP-10).** The city's setting, initially 10, of saved complaints per resident and city in the city's calendar day, rejected ones included; simultaneous requests cannot exceed it. The refusal says when the next one is possible.
- **Routing (LIF-02, SLA-01, SLA-05).** The unit is that of the route of category and district, which a platform admin manages (section 3.11); without a route, or with an inactive unit, the complaint is saved unrouted. A catalog that does not answer never makes it unrouted. The deadline follows the setting at submission.
- **Similar complaints and joining (CMP-05, CMP-06).** For an object and category the resident sees the active complaints, own ones marked, can join another person's ("I have the same problem") and leave again. Own and inactive complaints cannot be joined; leaving works in every status.
- **History (HIS-01 to HIS-04, HIS-07).** Per object: closed ones by closing time, then open and in-progress ones by submission time, newest first; rejected ones never. Names of the object and its district are those of the time of submission; the category and its name are those of submission or of the last transfer. A hidden object keeps its history. Complaints of a disabled or unpublished city are hidden from the public.
- **Own complaints (HIS-05, HIS-06).** List and page with number, status, every file and its state, the rejection reason and comment, the closing comment and evidence. Of a rejected one only its subscribers see anything elsewhere (below).
- **What is public (PRV-01, PRV-02, PRV-06).** Status, category, dates, object, IDs of city, district and object, and for closed ones the count of evidence. Never the author, number, unit, assignee, deadline or comments. The description appears only when moderation is `APPROVED`; residents' files when `APPROVED` or `TEXT_HIDDEN` and not hidden; evidence unless hidden. Every new complaint is `PENDING`, and nothing changes that until delivery 6b.
- **What staff work changes for residents (PRT-04, HIS-06).** On the next read the status is "In progress", "Open" again, "Resolved" or "Rejected". After a transfer the new category is shown everywhere and the complaint is among the similar ones of that category. A closed complaint moves to the resolved part of the history, and its evidence is public at once; it cannot be hidden before delivery 6b. The author also reads the closing comment. A rejected complaint leaves history, similar complaints and public pages; its author sees the reason and comment. A signed-in subscriber who opens its address sees the status, the category, the dates of submission and rejection and the name of the reason, never the comment or the object, and can unsubscribe; to everybody else it does not exist. Transfer and return comments, staff names and the unit of work are never shown to residents.
- **Account deletion (PRV-07).** Complaints, texts, files and log stay without an author; subscriptions and submission records are removed. A submission racing with the deletion is refused or unlinked. Emails still waiting for the account are cancelled (section 7).
- **Emails (NOT-01 to NOT-03).** The author is told that a complaint was received, resolved or rejected, subscribers that it was resolved or rejected (section 7). Submitting does not wait for email.
- **Outages (NFR-06).** History, pages and lists need only the complaint database. With `media-service` down the two complaint pages answer without files and say so.

| Screen                             | Behaviour                                                                                                                                                                                             |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Object window                      | "Submit a complaint" (not on a hidden object; a guest signs in or registers and returns to the form); tabs "Object history" and "My complaints", evidence on demand                                     |
| Form, `?object={id}&view=report`   | Category with examples, description, files with progress and state, earlier unattached files, similar complaints; errors keep what was entered; success shows the message and number, then the district map |
| `/my-complaints`, `…/{id}`         | All own complaints (header link), and each in full                                                                                                                                                      |
| `/complaints/{id}`                 | Public view; a resident can join or leave, the author gets a link to the own page; of a rejected complaint a subscriber gets the short view above                                                                                                                     |

The form asks "Discard this complaint?" on Close, Escape and Back, and warns on reload. The window covers the header, so header links cannot be used while the form is open. A draft lives only in the page's memory: it survives signing in again with a password, not a reload.

**Not there yet:** moderation, reopening, "Your complaint" in the object history and a link from the own page to the object (delivery 6b). Residents see neither a deadline nor a priority (section 3.8).

### 3.7 Staff work on complaints

Detail: [queue feature spec](specs/stage1-queue/spec.md), section 4 (checks, error codes, texts). Help articles: [executor](help/en/complaints-executor.md), [viewing](help/en/complaints-view.md), [portal administrator](help/en/complaints-portal-admin.md) (also in [Ukrainian](help/uk/complaints-executor.md)).

**Who sees and does what** (ROLE-01, ROLE-02, ROLE-05):

| Role | Sees | "Unrouted" | Actions |
| --- | --- | --- | --- |
| Executor | Complaints of own units; never unrouted ones | No (403) | Take; return (own), close (own); transfer and reject a waiting one or own one |
| Controller | Own city | Yes | None |
| Portal admin | Own city | Yes | Return to the queue (comment required), transfer, send an unrouted one on, reject |
| Platform admin | All cities | Yes | None |

A complaint outside the caller's city or units answers like an unknown ID; a visible one on which this person may not act answers 403. Staff never learn who the author or the subscribers are, only how many subscribers there are. In a switched-off city staff keep working; units that became inactive, those of a deleted department included, stay in their executors' scope. The unit filter still offers inactive units, marked "(inactive)" (section 3.10). `GET /api/v1/staff/complaints`, `…/units`, `…/{id}` and `POST …/{id}/take|release|transfer|reject|close` need a staff session.

- **Lists (PRT-01, PRT-02).** By default waiting and in-progress complaints: priority first (section 3.8), then the oldest submission. Filters: status (also closed and rejected), category, district, unit, submission dates in the city's time zone, priority, "Only mine" (executors), city (platform admin, who must choose one before filtering by category, district, unit or date). 50 per page. An entry has number, category, object, district, status, priority, dates, the deadline with its time, unit and whether it is yours or a colleague's; no description or names of people. A complaint that changes between two pages can appear twice (screens drop it) or be missed until reload.
- **Card (PRT-03).** The entry's facts, description, every file of the resident whatever its moderation state, the object on the map, moderation state, subscriber count, evidence and closing comment, rejection, assignee, and the whole history of actions, oldest first, with comments, changes of category, district and unit, and names of staff (blocked people too); residents are not named. It offers only the actions this person may take now. Names, unit names and file links can each be missing when their service is down, and the card says so.
- **Actions (LIF-03 to LIF-08).** Each sends the version the person saw. Take makes the caller the assignee. Return puts the complaint back in the queue. Transfer needs category, district and comment, finds the unit again and keeps deadline and object; a routed complaint needs a different category or district, a disabled category cannot be newly chosen, and a category and district without a route to an active unit, or a switched-off city, are refused. Reject needs an enabled reason and a comment and is final; the complaint keeps the code and name that the reason had then, on every page and in every email, also one sent later (section 3.13). Comments are 1 to 1000 characters; those of rejection and closing are read by the resident, the others by staff only. Each action saves complaint, log entry and event together.
- **Closing with evidence (LIF-05, LIF-06).** Assignee only, with at least one photo or video of their own; every chosen file must be `READY`, within the city's counts. An unfinished closing (lost answer, outage) leaves the complaint unchanged with no evidence visible, and can be repeated with the same or other files. A request never releases evidence; a recovery job does, once the complaint has been closed or rejected. Until then such files stay attached and hidden.
- **Simultaneous actions and repeats (LIF-04, CMP-09).** Who comes second gets "changed" and nothing is overwritten: of two executors taking one complaint, one succeeds. A repeat of a saved action by the same person with the same content answers success and changes, logs and publishes nothing, also later and during a catalog or media outage.
- **Automatic return to the queue (STF-06).** When an executor is blocked, or loses the executor role, the city or the unit of a complaint, their complaints in progress that this concerns return to the queue, logged as done by the system with the cause. Complaints of units they keep stay. It works for events delivered late, twice or out of order, and an action sent with access older than the known one is refused. A unit or city becoming inactive returns nothing.
- **Emails to residents (NOT-02, NOT-03, NOT-07).** Closing and rejecting send emails to the author and the subscribers (section 7), without the staff comment. They do not wait for email, and staff screens show nothing about it; the help articles of executors and portal administrators say what is sent. No other staff action sends one.

| Screen | Behaviour |
| --- | --- |
| `/complaints` (all staff), `/complaints/unrouted` (not executors) | Lists with filters kept in the address, "Show more", empty, error and bad-filter states |
| `/complaints/{id}` | Card; one action form at a time under its button, confirmation before rejection and closing, evidence upload with the resident form's file field and "Your earlier files" |

- Somebody faster: a message, the card is read again, the typed text stays. Unknown outcome: text and files stay and the form can be sent again safely.
- Unfinished comments, choices and files are kept per complaint in the tab's memory, also across pages and signing in again; reload or closing the tab loses them after the browser's warning; "Cancel" deletes them without asking.
- Lists and cards are read again on "Refresh" and when the window returns, never by a timer. The state of a processing file is asked for at most 10 minutes, then "Check again".

### 3.8 Overdue complaints

Detail: [deadline feature spec](specs/stage1-deadline/spec.md), sections 4 and 5.

- **Deadline (SLA-01).** Submission plus the city's resolution time, initially 336 hours. A later change of the setting (section 3.12) does not move existing deadlines, so after a shortening a newer complaint can become a priority before an older one.
- **When (SLA-02).** An `OPEN` or `IN_PROGRESS` complaint becomes a priority at the first run of a job in `complaint-service` at or after its deadline. Unrouted and unmoderated complaints count too, as do those of a switched-off city or a deleted account. The job needs only the complaint database.
- **Runs.** The first starts with the service; then there are 300 s between the end of one run and the start of the next (`COMPLAINT_OVERDUE_SECONDS`; above 600 the service does not start). Complaints already overdue at installation or after downtime are marked by the first run.
- **What changes.** The priority mark, one history entry "Became a priority" by "System" with the time of marking, and one event `complaint.overdue.v1`, saved together. Status, unit, assignee, deadline and version stay, so no staff action is refused because of the mark, and a repeat of a saved action is still recognised.
- **Afterwards (SLA-03, SLA-04, PRT-02).** Transfer, return, closing and rejection keep the mark; nobody sets or removes it by hand. Reopening (delivery 6b) removes it and starts a new deadline, after which the complaint can become a priority again. A complaint closed or rejected before the run gets no mark.
- **What staff see.** In "Complaints" and "Unrouted" priority ones come first, each group by submission date, oldest first; an icon with "Priority" marks them, and "Priority only" filters them. List and card show the deadline with date and time in the city's time zone, in every status. An open screen shows a new mark after it is read again.
- **What residents see.** Nothing new: no deadline, no priority and no email.
- **Stop and failures.** At a stop the current batch is saved and no further one starts. A run works in batches of at most 100. A complaint that fails is left unchanged, logged with its ID and tried by the next run; the others are marked. A batch that fails as a whole saves nothing, earlier batches stay, and the next run starts again. A killed process leaves nothing half marked.
- **Several instances** can run at once: a locked complaint is skipped until the next run, and each is marked once.
- **Logs.** A run that marked something logs the count; a failed complaint or run logs an error. There is no alert (slice 9).

### 3.9 Categories in the admin panel

Detail: [admin categories feature spec](specs/stage1-admin-categories/spec.md), section 4 (checks, error codes, texts). Help article: [categories](help/en/categories.md) (also in [Ukrainian](help/uk/categories.md)).

**Who (ROLE-02).** Only the platform admin. Guests and residents get 401, other staff 403; in the panel other staff see "No access", a link to the staff portal and "Sign out", without a "Help" link. The API of categories is `GET` and `POST /api/v1/admin/cities/{cityId}/categories` and `PUT` and `DELETE /api/v1/admin/categories/{id}`; that of departments is in section 3.10, that of routes in section 3.11, that of settings in section 3.12, that of rejection reasons in section 3.13.

**Sign-in.** Email and password, then a code from the app or a recovery code; the session rules are those of section 5.2, with the warning before it ends. 2FA is set up and a password recovered in the staff portal only: a staff member without 2FA gets a message with a link to it. After sign-in the person lands on the page asked for, a help page included (section 3.14), otherwise on the list of cities. Unsaved form content is lost when the session ends. The language switch (`uk`, `en`) is saved to the account.

**Header and help.** The panel has no menu. For a signed-in platform admin the header holds the application name, "Help", the language switch and "Sign out". Each of the five pages of a city (sections 3.9 to 3.13) also has a link to its help article, which opens in a new tab (section 3.14).

| Screen | Behaviour |
| --- | --- |
| `/sign-in`, `/2fa`, `/setup-needed` | Sign-in, second factor, "set up 2FA in the portal" |
| `/` | Every published city, test cities included |
| `/help`, `/help/{slug}` | Help of the platform admin; sign-in needed (section 3.14) |
| `/cities/{cityId}` | "All cities", links "Categories", "Departments", "Routes", "Settings" (section 3.12) and "Rejection reasons" (section 3.13); the city's categories in their order, disabled ones included: names, examples, main department, state as text; "Add category", "Edit", "Disable" or "Enable", and "Delete" on a disabled one |

- **Texts.** Name and examples are required in `uk` and `en`. Extra spaces and line breaks become one space; invisible characters are removed; other control characters are refused. A name has 2 to 80 characters, examples 2 to 200. A name is unique in its city per language, ignoring case, disabled categories included.
- **Add.** The category is enabled, stands last and gets a route to the unit of its main department in every district, inactive ones too. The order cannot be changed.
- **Edit.** New texts apply to new complaints and transfers; complaints, their history and emails keep the old name. A newly chosen main department must be enabled and not deleted: routes that led to the old department's units lead to the new one's in the same districts. Other routes, set by hand or missing, stay as they are, and the form says so (section 3.11). Existing complaints keep their unit, also after reopening.
- **Disable and enable.** Disabling asks for confirmation and warns if it is the last enabled category; residents then cannot report problems in that city. A disabled category refuses new complaints and transfers into it; one that passed its check just before (within 4.8 s) may still be saved. Existing complaints keep every action. Enabling needs no confirmation.
- **Delete (API-14).** Final, after a confirmation, with its routes. Only a category that has been disabled for at least 10 seconds and in which no complaint is now, whatever its status; `complaint-service` is asked, and without a clear answer nothing is deleted (503). A category with complaints stays disabled. A category disabled directly in the database must be enabled and disabled again first. History entries keep the names they stored.
- **Two admins.** Every change names the version the admin saw. A stale one is refused with "changed in the meantime", nothing is overwritten and the list is read again. Of two simultaneous additions of one name, one succeeds. A save without changes changes and records nothing.
- **Audit (ADM-10).** Each saved change writes one row of an append-only log in the `catalog` database, in the same transaction: who, city, category, action, time, old and new values, and for a change of main department or a deletion the routes; changes of single routes are recorded too (section 3.11). There is no screen for it (stage 3).

### 3.10 Departments in the admin panel

Detail: [admin departments feature spec](specs/stage1-admin-departments/spec.md), section 4 (checks, error codes, texts). Help article: [departments](help/en/departments.md) (also in [Ukrainian](help/uk/departments.md)).

**Who (ROLE-02).** As for categories (section 3.9): only the platform admin, in published cities.

| Route | Behaviour |
| --- | --- |
| `GET /api/v1/admin/cities/{cityId}/departments` | Departments in their order with ID, names, `enabled` and `version`, without deleted ones; cursor pagination |
| `POST /api/v1/admin/cities/{cityId}/departments` | `{name}`; 201 |
| `PUT /api/v1/admin/departments/{id}` | `{version, name}`; 200 |
| `DELETE /api/v1/admin/departments/{id}?version=` | 204 |

**Page** `/cities/{cityId}/departments`, linked both ways with the other pages of the same city and opened again after sign-in. "Add department", then every department in its order: name in the interface language, the categories that have it as main department (disabled ones marked) or "No categories", "Edit" and "Delete". It has loading, empty, error with "Try again" and unknown-city states. "Delete" is offered on every department; the server decides.

- **Names.** Required in `uk` and `en`, 2 to 80 characters, cleaned and checked like category names. Unique in the city per language, ignoring case, among departments that are not deleted; a department may have the name of a category, and the name of a deleted one is free again.
- **Add.** The department is enabled, stands last and has no categories, so it receives no complaints until a category takes it as main department or a route is set to one of its units (section 3.11). In the same transaction it gets one unit in every district of the city, hidden ones too; no route is created. Units of shown districts can be requested and assigned at once, a unit of a hidden district when the district returns. The message says that the units have no executors yet; nothing is blocked by that.
- **Rename.** Only the name changes. The new name appears everywhere that shows the unit, at the next reading: public unit list, queue, card and whole history (old entries too), filter, staff and request lists, own page, category cards. The edit form says so. Category names stored on complaints do not change.
- **Delete.** Final, after a confirmation, without a waiting time. There is no disabling of a department. Refused, with nothing changed: for a stale version; while a category, also a disabled one, has it as main department; while a route leads to one of its units, also one of a hidden district or a disabled category; the refusal says to change or remove these routes on the "Routes" page. The last department of a city may be deleted.
- **After a deletion.** The department leaves the admin list, the choices of main department (a category saved with it is refused at that field) and the choices of a route, and its units leave the public unit list. Its row and units stay; no complaint, staff role, request or history entry is changed.
  - *Units and staff.* The units are inactive for good. Executors keep them while their role and city stay; nobody new gets one, in a request, an approval or a role change (section 5.4). A pending request that names one stays; approving it needs another choice.
  - *Open and reopened complaints.* They stay in the unit and do not become "Unrouted". Its executors take, close, return, reject and transfer them as before, and a reopened complaint returns to it. In a unit that no executor holds nobody can take them: a portal admin can only reject them, or transfer them with another category or district. Open complaints do not follow a category to its new main department.
  - *New complaints and transfers* go where the current route of the category and district says (section 3.11). A submission or transfer that had already read the unit may still be saved in it, up to 4.8 s later. A transfer of a routed complaint with the same category and district stays refused.
  - *Names and filter.* Queue, card, history, filter and staff screens show the unit as "Name, district (inactive)". The complaint filter keeps offering these units (an executor only their own). An executor with exactly one unit sees no unit in the queue, only on the card. Residents see no unit or department name.
- **The same name again** makes a new department with new unit IDs; former staff do not get the old complaints and must be assigned again.
- **Two admins.** As for categories: a stale edit or deletion is refused with "changed in the meantime" and nothing is saved; a department deleted meanwhile is reported as no longer existing. Of two simultaneous additions of one name, one succeeds; of a deletion and a category choosing that department, or a route change choosing its unit, exactly one succeeds. A save without changes changes and records nothing.
- **Audit (ADM-10).** The same append-only log as for categories, one row per saved change in the same transaction, with the type `DEPARTMENT`: created (name and unit of each district), updated (old and new name), deleted (name and units). Units that the synchronisation adds later are not recorded.

### 3.11 Routes in the admin panel

Detail: [admin routes feature spec](specs/stage1-admin-routes/spec.md), section 4 (checks, texts). Help article: [routes](help/en/routes.md) (also in [Ukrainian](help/uk/routes.md)).

A **route** says which unit gets the complaints of one category in one district; there is at most one for each pair.

**Who (ROLE-02).** As for categories (section 3.9): only the platform admin, in published cities.

| Route | Behaviour |
| --- | --- |
| `GET /api/v1/admin/cities/{cityId}/routing-rules` | Categories in their order, disabled ones included, each with one entry per district: the district and its unit, or none; cursor pagination |
| `GET /api/v1/admin/cities/{cityId}/units` | Units that a route can lead to: those of departments that are not deleted, hidden districts included; cursor pagination |
| `PUT /api/v1/admin/categories/{id}/routing-rules/{districtId}` | `{seenUnitId, unitId}`, both required, `null` for no unit; 200 with the route as it is now |

A unit that is unknown, of another district or city, or of a deleted department is 400 on `unitId`; an unknown category, or a district that is not of its city, is 404. The public API has no route read.

**Page** `/cities/{cityId}/routes`, linked both ways with the other pages of the same city and opened again after sign-in. It has two fixed notes (a change applies to new complaints and transfers only; the panel does not know whether a unit has executors), the number of missing routes, "Show only missing routes" (off at the start, not kept after a reload) and one block for each category: name, "Disabled" if so, main department, and a row per district (shown districts by name, then hidden ones) with the unit or "No unit", its marks and "Change". It has loading, no categories, no districts, no missing routes, error with "Try again" and unknown-city states.

| Mark | When |
| --- | --- |
| "Missing route" | The district is shown and there is no unit, or the unit is inactive |
| "Hidden district" | The district is hidden; its rows never count as missing |
| "Not the main department" | The unit belongs to another department than the category's main one |

A unit of another district, possible only after a change directly in the database, is shown with its district and "(another district)". The number counts missing routes of enabled categories; the filter also shows those of disabled ones.

- **Change.** A dialog offers "No unit" and the units of that district by department, also in a hidden district (the route works when the district returns) and also departments that are no category's main one or have no executors. A current unit that is not offered must be chosen again. A unit refused on saving stays in the dialog with a message at the field, and the choices are read again.
- **Remove.** "No unit", after a warning in the dialog. Nothing creates the route again: not the synchronisation, a new main department, a new department, or disabling and enabling. A district new to the catalog gets its initial routes; removed routes elsewhere stay removed.
- **Effect on new complaints and transfers.** They get the unit that the route names now. One already under way may still be saved in the old unit, up to 4.8 s later. Without a route a submission is accepted and is "Unrouted", with the usual deadline; a transfer to that category and district is refused.
- **Existing complaints** keep their unit, also when reopened. Setting a missing route does not move complaints that wait in "Unrouted": a portal admin sends them on, and the message after saving says so. A complaint sent to the wrong unit does not follow a corrected route; a portal admin moves it by transferring it to another category or district and back.
- **Main department.** Choosing another one (section 3.9) moves only the routes that lead to the old department, those set by hand included; a route does not remember how it was set.
- **Two admins.** A route has no version. The change names the unit seen when the dialog opened; if the route leads elsewhere by now, it is refused with "changed in the meantime", nothing is saved and the page is read again. Other changes of the category do not cause a refusal, and a route change does not refuse a later save of the category. A route changed and changed back is not noticed. Of two simultaneous changes one succeeds. A category deleted meanwhile is reported as no longer existing. Saving the same choice succeeds, changes and records nothing (the message still says that the route was saved).
- **Audit (ADM-10).** Each saved change writes one row of the same append-only log in the same transaction: who, city, category, action `routed`, time, and district with old and new unit (`null` for none). Refused changes write nothing.

### 3.12 Settings of a city in the admin panel

Detail: [admin settings feature spec](specs/stage1-admin-settings/spec.md), section 4 (checks, texts). Help article: [settings](help/en/settings.md) (also in [Ukrainian](help/uk/settings.md)).

**Who (ROLE-02).** As for categories (section 3.9): only the platform admin, in published cities. A switched-off city cannot be changed; its staff keep closing complaints with the stored values.

**Page** `/cities/{cityId}/settings`, linked with the other pages of the same city and opened again after sign-in. One form with three groups, each with a fixed sentence on whom a change affects, and one "Save"; there is no confirmation. It has loading, error with "Try again" and unknown-city states. Nothing warns about unsaved values: they are lost when the admin leaves by the header link "Help" or any other link of the page, reloads, or the session ends. The page's link to its help article opens a new tab and keeps them.

| Group | Setting (API field) | Entered in | Allowed (ADM-08) | Initial |
| --- | --- | --- | --- | --- |
| Times | Resolution deadline (`resolutionHours`) | days | 1 to 365 | 14 |
| Times | Reopening window (`reopenWindowHours`) | days | 1 to 90 | 7 |
| Complaints | Complaints per resident per day (`complaintsPerDay`) | count | 1 to 100 | 10 |
| Photos and video | Most photos (`maxPhotos`) | count | 1 to 20 | 5 |
| Photos and video | Largest photo (`maxPhotoBytes`) | MB | 1 to 50 | 10 |
| Photos and video | Most videos (`maxVideos`) | count | 1 to 5 | 1 |
| Photos and video | Largest video (`maxVideoBytes`) | MB | 1 to 256 | 100 |

A day is 24 hours and 1 MB is 1,048,576 bytes. Only whole numbers are accepted, and zero is never allowed.

- **Save.** All values are saved or none. A wrong value is reported at its field with the range, and what was typed stays. The page checks first and the server again. After a save a message says so and the form is filled with the stored values.
- **Two admins.** A save names all seven values that the admin saw. If any of them differs by now, it is refused, nothing is overwritten, a message says that the settings changed, and the current values replace what was typed. A value changed and changed back is not noticed. A save without changes succeeds, changes and records nothing.
- **A stored value that does not fit** (possible only by a change directly in the database) stays until the admin changes that field, and other fields can be saved. One outside the range is shown as it is; one that is not a whole number of days or MB leaves its field empty, with the exact hours or bytes named. With a setting missing from the database the page shows an error (503) and nothing can be saved.

**Whom a new value applies to.** Existing complaints are never recalculated, and residents get no message about a change.

| Setting | Applies to | Does not change |
| --- | --- | --- |
| Resolution deadline | Complaints submitted or reopened afterwards (SLA-05) | Deadlines and priority of all others, transferred ones included |
| Reopening window | Complaints closed afterwards | The stored last moment of complaints already closed. Exception: one closed before reopening was introduced has none and follows the present window, also a shortened one |
| Complaints per day | The next submission; those already saved today count | Saved complaints. Lowered to today's count or below, submissions are refused until midnight of the city; raised, allowed at once |
| Number of files | The next submission and the next closing, also with files uploaded earlier | Files of submitted complaints and existing evidence |
| Size of a file | The next request for an upload, of residents and executors | Uploads already permitted and files already uploaded |

A request under way at the moment of a save may still use the old value, for up to about 5 seconds. A form that stays open may show the old numbers; the server decides.

**API.** `GET /api/v1/admin/cities/{cityId}/settings` returns the seven values as stored, in hours, counts and bytes. `PUT` on the same path takes `{seen, wanted}`, each with all seven, and returns the values as they are now. Both need a platform admin session and answer `no-store`; `PUT` also needs the CSRF header. 400 names each wrong field (`wanted.<field>`); 404 for an unknown or unpublished city; 409 `VERSION_CONFLICT` when `seen` differs; 503 for a missing setting or a failing database. There is no new public read; the public limits (section 3.2) show the values that apply.

**Audit (ADM-10).** The same append-only log as for categories: one row per saved change in the same transaction, with type `SETTINGS`, the city, action `changed`, who, when, and the old and new values of the changed settings only, in stored units. Refused and unchanged requests write nothing.

### 3.13 Rejection reasons in the admin panel

Detail: [admin reasons feature spec](specs/stage1-admin-reasons/spec.md), section 4 (checks, error codes, texts). Help article: [rejection reasons](help/en/rejection-reasons.md) (also in [Ukrainian](help/uk/rejection-reasons.md)).

**Who (ROLE-02).** As for categories (section 3.9): only the platform admin, in published cities. The staff of a switched-off city go on rejecting with its reasons, which cannot be changed there.

| Route | Behaviour |
| --- | --- |
| `GET /api/v1/admin/cities/{cityId}/rejection-reasons` | Every reason in its order, disabled ones included, with ID, name, `enabled` and `version`, without its code; cursor pagination |
| `POST /api/v1/admin/cities/{cityId}/rejection-reasons` | `{name}`; 201 |
| `PUT /api/v1/admin/rejection-reasons/{id}` | `{version, name, enabled}`; 200 |

**Page** `/cities/{cityId}/rejection-reasons`, linked both ways with the other pages of the same city and opened again after sign-in. It has two fixed notes (residents see the name of a reason; a solved problem is closed with evidence, not rejected), "Add reason" and a card for each reason: name in the interface language, "Enabled" or "Disabled", "Edit", and "Disable" or "Enable". It has loading, empty, error with "Try again" and unknown-city states. The message of an earlier action goes when the next attempt starts.

- **Names.** Required in `uk` and `en`, 2 to 80 characters, cleaned and checked like category names. Unique in the city per language, ignoring case, disabled reasons included.
- **Add.** The reason is enabled and stands last; the order cannot be changed and the number is not limited. The system gives it a permanent code, `ADDED_` and a random UUID, which the panel does not show.
- **Rename.** The new name applies to rejections made after saving, also when the staff form was already open; the edit dialog asks to correct wording only. Complaints rejected earlier and their emails keep the old name. Nobody is notified.
- **Disable and enable.** Disabling asks for confirmation, enabling does not; a reason enabled again returns to its place. A disabled reason leaves the public list and new rejection forms. A form that already has it chosen is told to choose another one and keeps the comment; a rejection under way at that moment may still be saved.
- **Not possible.** A reason cannot be deleted. The last enabled reason of a city cannot be disabled (409 `CONFLICT`). Nothing stops a name such as "Fixed"; the page and help advise against it.
- **Two admins.** Every change names the version the admin saw. A stale one is refused with "changed in the meantime", nothing is saved and the list is read again. Of two simultaneous additions of one name, or two changes that would disable the last two reasons, one succeeds. A save without changes changes and records nothing.
- **Audit (ADM-10).** The same append-only log as for categories, one row per saved change in the same transaction, with the type `REJECTION_REASON`: who, city, reason, action (created, updated, disabled, enabled), time, and old and new name and state.

### 3.14 Help in the staff portal and the admin panel

Detail: help feature specs of the [staff portal](specs/stage1-help-portal/spec.md) and the [admin panel](specs/stage1-help-admin/spec.md), sections 4 (checks, texts) and, for the panel, 8 (as built). DOC-01 to DOC-05 are complete for stage 1 in both staff applications; residents have no help. What follows holds for both applications unless one is named.

**Where it is.** In the staff portal, "Help" (`/help`) is the last menu entry of every signed-in staff role. The panel has no menu: the link "Help" stands in the header for a signed-in platform admin, on the list of cities, the five city pages in every state, the unknown-city page and the help pages, and opens in the same tab. It is marked as the current page on `/help`. There is none on "No access", "Sign in", the second-factor and "setup needed" pages and "Page not found", or while the session is being checked.

**List.** `/help` lists the articles of the person's role by title, in one fixed order. A platform admin has the same ten in both applications:

| Role | Articles |
| --- | --- |
| Executor | Working on complaints; Getting access |
| Controller | Viewing complaints; Getting access |
| Portal admin | Managing complaints of your city; Approving requests and managing staff; Getting access |
| Platform admin | Viewing complaints; Approving requests and managing staff; First steps in the admin panel; Categories; Departments; Routes; Settings; Rejection reasons; Getting access; Creating the first platform administrator |

**Articles.** Each has the address `/help/{slug}`, in `uk` and `en`; changing the language keeps the article. A signed-out visitor signs in and lands on it. An article of another role and an unknown one show the same "Article not found" with a link to Help. The categories, departments, first-steps and first-administrator articles end with "Related articles"; those of the first steps are "Approving requests and managing staff", the five articles about the city pages and "Getting access".

**Access to the panel.** Every help address of the panel needs sign-in, `/help/staff-access` too. Signed out, a person signs in and returns to `/help` or `/help/{slug}` (a query is dropped; after sign-in a malformed address opens the list of cities instead). Other staff see "No access" on every help address, without any article; they read their help in the portal. While the session is checked, or the check fails, no article is shown. A session that ends on a help page leads to sign-in and back.

**Without sign-in.** In the staff portal only, and there only "Getting access to the staff portal" (`/help/staff-access`). It needs no answer of the server, so it is shown also while `identity-service` is down; a signed-out visitor gets the language switch and "Sign in", no menu.

**Division by role** is for clarity, not protection: every article, in both languages, is in the files of the portal and of the panel, and anyone who loads them can read it. Articles must never hold secrets or personal data.

**Search.** On `/help`, filtering while the person types, over the titles and text of their own articles in the interface language. Every word of the query must occur, anywhere, also inside a word; capitals and kinds of apostrophe do not matter; word endings are not recognised. Articles whose title matches come first. The number of results is shown, or a message to try a shorter part of a word. The text is not sent to any server, kept in the address or stored.

**Links from screens of the portal (DOC-04).** One link under the heading, "Help: {title} (opens in a new tab)", in every state of the screen, so typed work stays:

| Screen | Article |
| --- | --- |
| Complaint lists and card, "Unrouted" | Executor, portal admin: their complaints article. Controller, platform admin: "Viewing complaints" |
| "Moderation" (portal admin) | "Managing complaints of your city" |
| "Access requests", "Staff" | "Approving requests and managing staff" |
| "Sign in", "Request access" (also after sending) | "Getting access to the staff portal" |

"My profile", the second-factor, recovery-code and password pages and the help pages have no link.

**Links from screens of the panel (DOC-04).** Each of the five city pages has one link of the same wording under its heading, before "All cities" where that is shown, opening a new tab. It is there while data loads, when loading fails, after a save and, except on "Settings", when the page's list is empty.

| Page of a city | Article |
| --- | --- |
| Categories | "Categories" |
| Departments | "Departments" |
| Routes | "Routes" |
| Settings | "Settings" |
| Rejection reasons | "Rejection reasons" |

The list of cities, the unknown-city page, sign-in and the other pages without a signed-in platform admin, and the help pages have no such link.

**Content.** The articles are the files of `docs/help`, built into the portal and the panel: a correction reaches people with the next release. Because a platform admin reads them in both, the articles that send a reader to complaints, requests, staff or two-step setup say that these are in the staff portal, and "Getting access" says that the panel has the same time limits but loses what was typed and not saved when the session ends. There is no editor (DOC-06, stage 3). Markdown outside the supported subset fails the unit tests. With this slice the three complaint articles describe the deadline and priority, the portal administrator's also the list and its filters, and the departments and routes articles were corrected (a new district gets its units within 2 minutes; who sees unrouted complaints).

## 4. Resident accounts

Detail and error codes: [sign-in feature spec](specs/stage1-sign-in/spec.md), sections 4 and 5; [Change 1](specs/stage1-sign-in/change-1.md).

| Screen                                | Purpose                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------- |
| `/sign-in`                            | Email and password, Google (if configured), Diia, links to register and recover |
| `/register`, `/check-email`           | Registration; sending the confirmation email again                              |
| `/confirm-email`                      | Confirming the address with the account password                                |
| `/forgot-password`, `/reset-password` | Password recovery                                                               |
| `/account`                            | Email, confirmed status, sign out, delete account                               |

Every page header has "Sign in" or "Account", for a signed-in resident "My complaints", and the language switch.

- **Registration (AUTH-01, AUTH-02).** Email and a password of 12 to 128 characters that is not on the common-password list. The answer is the same for known and unknown addresses; a confirmed address receives an "account already exists" email instead. Registering again with an unconfirmed address replaces its password and cancels older links.
- **Confirmation (AUTH-02).** The emailed link works once, for 24 hours, and only together with the account password. It does not sign the person in.
- **Sign-in (AUTH-01, AUTH-02).** An unconfirmed address cannot sign in. It gets the same answer as a wrong password, an unknown address or a Google-only account; the message shown to everybody mentions confirmation and links to resending.
- **Recovery (AUTH-03).** The answer is always the same. The link works once, for 1 hour. A new password ends all sessions, confirms the address and does not sign in. A Google-only account can set a password this way.
- **Google (AUTH-06).** A linked Google account signs in. Otherwise an address not verified by Google is refused; a confirmed account with the same address is linked; an unconfirmed one loses its password and links and is then linked; otherwise a confirmed account is created. Without Google settings the button is hidden. Only the local stand-in has been used.
- **Diia (AUTH-04).** The button shows "Coming soon"; the API answers 501.
- **Return path (AUTH-05).** After sign-in the resident returns to the page they came from, also across email confirmation; from an object window, to the same object. Only paths of the application are accepted. "Submit a complaint" leads through sign-in to the form of the same object.
- **Session.** 30 days from sign-in.
- **Deletion (PRV-07).** Needs a sign-in within the last 10 minutes. It is immediate and final: email, password, Google link, language, sessions, links and the address's attempt counters are removed; the ID and deletion time remain, and `citizen.deleted.v1` is published. `media-service` then removes the account's unattached files and removes its ID from attached ones (section 3.5). The address can be registered again. `complaint-service` unlinks the account's complaints (section 3.6), and the dialog says they stay. `notification-service` cancels the complaint emails still waiting for the account and forgets its ID, within 1 minute while it and the broker run (section 7).

## 5. Staff access

Detail: [feature spec](specs/stage1-sign-in/spec.md), sections 4.3 to 4.6. Help articles: [staff access](help/en/staff-access.md), [staff management](help/en/staff-management.md), [platform administrator setup](help/en/platform-admin-setup.md) (also in [Ukrainian](help/uk/staff-access.md)).

| Screen                                              | Purpose                                                    |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `/request-access`                                   | Access request                                             |
| `/sign-in`, `/2fa/setup`, `/2fa`, `/recovery-codes` | Sign-in and two-step verification                          |
| `/forgot-password`, `/set-password`                 | First password and recovery                                |
| `/`                                                 | Own name, role, city, units, sign out                      |
| `/requests`, `/staff`                               | Portal and platform administrators: decisions and accounts |
| `/complaints`, `/complaints/unrouted`, `…/{id}`     | Complaints (section 3.7)                                   |
| `/help`, `/help/{slug}`                             | Help; `/help/staff-access` also without sign-in (section 3.14) |

### 5.1 Request and decision (STF-01 to STF-03, NOT-05)

- Fields: name, email, city, requested role and, for an executor, one or more units. Any email domain is accepted. Only active units of the city are offered and accepted. While they cannot be loaded, an executor request cannot be sent.
- The answer is always "Request received". A known staff address, or one with a pending request, gets an email and no new request.
- Until approval there is no account. The approver can change role, city and units (section 5.4 applies). Approval creates an account and emails a set-password link valid 72 hours; rejection emails the decision with an optional reason. A decision is final; a second one is refused as a conflict.

### 5.2 Sign-in and sessions (STF-04, STF-05)

- Email and password never open a session on their own. The second step is valid for 10 minutes and allows 5 wrong codes.
- First sign-in: QR code or key, a 6-digit code, 10 single-use recovery codes, and a confirmation that they are saved. Later: a code from the app or a recovery code; a used code is refused.
- The session ends after 30 minutes without a request that needs it, and always 12 hours after sign-in. The portal warns 5 minutes before (configurable): the idle limit can be extended with "Stay signed in", the 12-hour limit cannot. Tabs share the activity time. Every request of a staff screen, a refresh of the complaints included, counts. After sign-in the person returns to the section, the complaint, the help article or the filtered list they were on; after a session ends the sign-in page says "Your unfinished work is kept while this tab stays open."
- Password recovery uses a 1 hour link (72 hours if no password was ever set); 2FA stays required. A new password ends all sessions and second-factor steps.
- The admin panel signs in the same accounts under the same rules, without first-time 2FA setup and password recovery (section 3.9). On `localhost` the portal and the panel share the session cookie, so signing out of one ends both.

### 5.3 Administration (STF-06, STF-08, ROLE-01 to ROLE-04)

- **Block** ends all sessions and pending steps, cancels links, refuses sign-in and publishes `staff.blocked.v1`. A blocked person gets the same answer as a wrong password. **Unblock** restores sign-in with the same password and 2FA.
- **Change role** applies from the next request.
- **Complaints.** Block, unblock and every saved role change send the new access to `complaint-service`, which returns to the queue what the person can no longer work on (section 3.7). The windows for these actions do not say so; the help does.
- **Reset 2FA** ends all sessions; setup is required again.
- Nobody acts on their own account. The last active platform administrator cannot be blocked or lose the role.
- Approve, reject, block, unblock, role change and 2FA reset each write one entry to an append-only audit log in the `identity` database. There is no screen for it.
- `pnpm staff:create-admin` creates the first platform administrator and refuses while an active one exists; it writes no audit entry. `pnpm staff:reset-admin-2fa` resets the 2FA of a platform administrator and writes one.

### 5.4 Units, inactive units and catalog outages

- **When a unit is inactive.** Its district is not shown, its city is switched off or unpublished, or its department has been deleted; the last is permanent (section 3.10).
- **One entry per stored unit.** The own page, staff list and request list show every unit a person holds or a request names. An inactive unit is marked "(неактивний)" / "(inactive)" in text; one the catalog does not know is "Unknown unit" (numbered if several). A unit leaves a person only when an approver removes it or changes their role or city.
- **Assigning.** A request and its approval take only active units of the city. A change of role or units also accepts inactive units that the person holds already (an executor staying in the same city), checked at the moment of saving. Anything else is 400 on `unitIds`, with nothing stored or audited. An executor needs at least one unit; inactive held units count, and they stay in the session scope.
- **Forms.** A held inactive unit is ticked and marked, with a hint that once removed and saved it cannot be assigned again while inactive. An inactive unit named by a pending request is ticked; approving with it shows "One of the selected units is not available. Untick the inactive unit or choose another one."
- **Units cannot be loaded.** The screens say so, and Save and Approve are unavailable for the executor role (by API: 502). "Try again" also reloads the staff and request lists. Changing the person to a role without units stays possible. A screen can show the units from the last answer `identity-service` received; a unit that is not in it is treated as not loaded.
- **Disabled or unpublished city.** Its units are shown inactive and kept. No role with a city can be requested, approved or saved there (400 on `cityId`); block, unblock and 2FA reset work.

## 6. Roles and permissions

- Staff roles: `EXECUTOR`, `CONTROLLER`, `PORTAL_ADMIN`, `PLATFORM_ADMIN`; one role per person. An executor has one or more units (ROLE-03), all in one city. A platform administrator has no city. A controller has no management action (ROLE-01).
- Resident and staff accounts, cookies and sessions are separate (ROLE-04); one email address may have both.
- The server checks every protected request (ROLE-02).
- Map, object, search, category and unit data are public (A8): guests and every role see the same. Staff get the help articles of their own role, for clarity and not as protection; in the admin panel only the platform admin gets any (section 3.14). Only the platform admin changes the catalog, and only its categories, departments, routes, settings and rejection reasons (sections 3.9 to 3.13).
- Only residents with a confirmed email and executors upload files, and each reaches only their own (section 3.5).
- Only residents submit, join and read their own complaints; history and public complaint pages are open to all (section 3.6). Staff reach complaints only through the staff routes (section 3.7), with a staff session; a resident session does not open them, nor the reverse.

| Action                                             | Portal admin                          | Platform admin |
| -------------------------------------------------- | ------------------------------------- | -------------- |
| List and decide requests; list and manage accounts | Executors and controllers of own city | All            |
| Grant or manage admin roles                        | No                                    | Yes            |

Guests, residents, executors and controllers have none of these. The per-endpoint matrix is in the [feature spec](specs/stage1-sign-in/spec.md), section 5.10. Staff rights on complaints are in the table of section 3.7.

**Units.** `catalog-service` owns them (section 3.1); `identity-service` stores only the unit IDs of staff and requests and reads the units, active or not, through an internal endpoint of the catalog that the gateway does not expose; `complaint-service` reads unit names through it too, and asks `identity-service` for staff names through an internal call.

**Recipients of complaint emails.** Only `notification-service`, with a credential of its own for each of the two services, may ask `complaint-service` who is to be told about a complaint and `identity-service` for a resident's address and language (section 7). The gateway routes neither.

## 7. Emails and events

| Email                     | When                                  | Link                               |
| ------------------------- | ------------------------------------- | ---------------------------------- |
| Email confirmation        | Registration, resend                  | Confirm, 24 h                      |
| Account exists            | Registration with a confirmed address | Sign-in and recovery               |
| Password reset            | Resident recovery                     | Reset, 1 h                         |
| Access approved, rejected | Decision on a request (NOT-05)        | Set password 72 h, or request form |
| Staff account exists      | Request for an existing staff address | Portal sign-in                     |
| Request pending           | Request while one is waiting          | None                               |
| Staff password reset      | Staff recovery                        | Set password, 1 h or 72 h          |

- Each of these is in `uk` and `en` (NOT-08), in the language of registration or request, updated when a signed-in person switches language. Links never sign in and carry no personal data (NOT-06).

**Emails about complaints** (NOT-01 to NOT-03, NOT-06 to NOT-08). Detail and texts: [emails feature spec](specs/stage1-emails/spec.md), sections 4 and 5.

| Email | When | To | Says | Link |
| --- | --- | --- | --- | --- |
| Received | Submission | Author | Number, category, object, date of submission | `/my-complaints/{id}` |
| Resolved | Closing | Author | The same and the date of resolution | `/my-complaints/{id}` |
| Resolved | Closing | Each subscriber | As above, without the number | `/complaints/{id}` |
| Rejected | Rejection | Author | Number, category, object, both dates, reason from the list | `/my-complaints/{id}` |
| Rejected | Rejection | Each subscriber | Category, both dates, reason; no object, no number; says to sign in | `/complaints/{id}` |

- Never in an email: the description, a staff comment, files or another recipient. Each recipient gets a separate email, in plain text and HTML. A subscriber's email says that following can be stopped on the complaint's page.
- The language is the one stored in the account when the email is sent; dates are in the city's time zone. Links are on the citizen web address and do not sign in.
- With all services running, an email leaves within 2 minutes. Events published before delivery 7a was installed send nothing; an older complaint closed or rejected later does.
- Subscribers are those who follow when the event is processed; somebody who subscribes later gets nothing for it. A complaint whose author deleted the account has emails for subscribers only.
- Checked again before every attempt, nothing is sent: to a subscriber who has unsubscribed; to a deleted account; to subscribers while the city is switched off (the author still gets the email); about a closing that was undone by a reopening (delivery 6b) or followed by another closing. A "received" or "rejected" email is sent although the complaint has changed since. Each new closing sends its own email.
- No email is sent about taking, returning, transferring, moderating or reopening a complaint, about its becoming a priority, or about hiding evidence. A rejection email tells a subscriber to sign in, where the short view of the complaint is (section 3.6).

**Delivery of complaint emails.** `notification-service` saves one row per event, asks `complaint-service` for the recipients, and keeps one row per recipient, each with its own attempts, so a failure for one neither delays nor repeats another. Before each attempt it asks `complaint-service` what this person may be told, then `identity-service` for the address and language; 410 means that nothing is to be sent, any other failure is retried. An event is taken once. A recipient's ID is stored only while the email waits and is erased when it is sent, cancelled or given up; no address, name, reason, number or text is stored. Complaint emails have their own queues, workers and database connections, so they do not hold up account emails.
- Events go through a transactional outbox to RabbitMQ and hold IDs and fixed codes only. `catalog-service` publishes none and has no outbox. `identity.email-requested.v1` and `staff.access-decided.v1` are consumed by `notification-service` (`notification.events`), `complaint.created.v1`, `complaint.closed.v1` and `complaint.rejected.v1` by it too (`notification.complaints`), `citizen.deleted.v1` by `media-service` (queue `media.events`), `complaint-service` (`complaint.accounts`) and `notification-service` (`notification.accounts`), the two media events by `complaint-service` (`complaint.media`), and `staff.access-changed.v1` (staff ID, revision, active, role, city, units) by `complaint-service` (`complaint.staff`), each once per event ID; each queue has a dead-letter queue. `complaint-service` publishes `complaint.created.v1` (complaint, city, district, category and unit IDs), and for staff and system actions `complaint.taken.v1`, `complaint.released.v1` and `complaint.transferred.v1` (the same IDs and the version), `complaint.rejected.v1` (also the reason code) and `complaint.closed.v1` (also the resolution number and times); the job publishes `complaint.overdue.v1` (the same IDs, the unchanged version, the start of the deadline and the deadline); none holds a comment or a person.
- A failed email is retried for up to 24 hours (NOT-07), then given up with an error in the log. Cancelled, used or expired links are not sent. A crash between sending and recording can send a second copy. Only a message that can never be processed goes to the dead-letter queue.
- `staff.blocked.v1` and the `complaint.*` events other than created, closed and rejected are published but no queue receives them (see section 11).

## 8. Security and limits

| Limit                                                                                   | Default          |
| --------------------------------------------------------------------------------------- | ---------------- |
| Failed sign-ins per account and IP (residents and staff counted separately)             | 5 in 15 minutes  |
| Failed sign-ins per IP                                                                  | 20 in 15 minutes |
| Per address: registration and resend; resident recovery; staff recovery; access request | 3 per hour each  |
| Those requests together, per IP                                                         | 30 per hour      |

- Limits are configurable and answer 429 with `Retry-After`; there is no permanent lock.
- **Public search** has no rate limit (OI-01). It is bounded instead: at least 3 letters or digits apart from street-type words, at most 150 characters and 20 words, 50 results per page, a 2 s database time limit and its own connection pool. Control characters and repeated `q` are refused. Search text is not logged.
- Passwords are hashed with Argon2id, the TOTP secret is encrypted, recovery codes and session tokens are stored as hashes.
- Cookies are `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`. Every unsafe request needs an allowed `Origin` and `x-msrp-csrf: 1`; there is no CORS.
- The gateway adds the origin of the admin panel (`ADMIN_PANEL_URL`) to the allowed origins itself.
- The gateway checks the session with `identity-service` on every protected request, without cache, and passes a signed 60-second assertion. `/internal` routes are not reachable through the gateway.
- `catalog-service` has four separate credentials and refuses to start if any two are equal: the gateway's opens only the public reads and, with the signed assertion of a platform admin, the admin routes, identity's only the unit read, media's only the file limits, the complaint service's only the submission rules and the unit read. The gateway passes it no cookie, and no client identity on public reads. Of people the catalog stores only the staff ID in its audit log. Admin changes have no rate limit.
- `complaint-service` has three credentials and refuses to start if any two are equal. That of `catalog-service` opens only the question whether a category has complaints. That of `notification-service` opens only the two reads of email recipients. They say who the recipients are and what one of them may be told, never the description, a comment or a file. With the contact read of `identity-service`, its holder can turn a resident ID into an address and a complaint into its recipients (accepted in the emails spec). Logs and events of emails hold no address, text or resident ID. Public, resident and staff routes accept only the gateway's credential, with a resident's assertion for account routes and a staff one, carrying the access revision, for staff routes; public routes receive no cookie. A resident's ID is never in the complaint log, events or its service log. Staff answers hold no author data and are sent with `no-store`; staff actions have no rate limit. Its service log holds no comments, names, descriptions, tokens or links. `identity-service` gives names of staff, and nothing else, to a third credential of its own, which `complaint-service` holds. Submission attempts, joining and public reads have no rate limit; only saved complaints are limited per day.
- `media-service` has two, which must differ: the gateway's for the public routes, the complaint service's for `/internal`. Its buckets allow no anonymous access; links last 10 minutes and cannot be withdrawn. Uploaded content is treated as hostile: scanned, then decoded in a container with no network, a read-only root, no capabilities, a non-root user and limits on memory, CPU, processes, time and output. Upload requests have no rate limit of their own, only the 30 places.
- Logs hold route patterns, not addresses or request values. Each synchronisation logs its outcome with city IDs, counts and the kind of failure. Media logs hold IDs, statuses, reasons and durations, never links, file metadata, scanner signature names or tool output.

## 9. Non-functional behaviour

- **Outages.** Email or RabbitMQ down: user actions succeed and emails follow. `notification-service` down: complaint events wait in its queues. `complaint-service` or `identity-service` not answering: complaint emails wait and are retried; while `complaint-service` is down, account emails are not affected. Redis down: sign-in and other limited endpoints answer 503; existing sessions and the map work. `identity-service` down: protected routes answer 502; the map works. `geo-service` down: map, objects and search answer 502; public categories and units keep answering from the catalog; assigning any role with a city answers 502, and screens may show a dash for city names. `catalog-service` down: public categories and units answer 502; maps, sign-in, lists, reject, block, unblock, 2FA reset and requests or decisions for non-executor roles work; requesting, approving or saving an executor's units answers 502. Catalog database down: the two public reads answer 503 and recover without a restart. Identity answers within the gateway's 5 s while the catalog hangs. A failed search, object or nearby request affects only its own block and can be retried. Scanner or Docker down: files wait in `PROCESSING`. Storage down: an upload request succeeds but the upload fails, and completion answers 503. Catalog down: new upload requests answer 502; other file operations work. `media-service` down: its routes answer 502, and account deletion is applied to files later. Media database down: its routes answer 503. `complaint-service` down: history, complaint pages and own lists fail and can be retried; maps and sign-in work. For the admin panel: with `complaint-service` down or not answering, a category cannot be deleted (503), other changes, those of departments, routes, settings and rejection reasons included, work; with `catalog-service` down or its database down, the panel shows an error with "Try again". RabbitMQ down: complaints are accepted, staff actions work, overdue complaints are still marked and events follow, so the automatic return to the queue waits. For staff: `identity-service` unreachable only for the names leaves the card without them; `media-service` down, the card says files are unavailable and closing answers 502, taking works; `catalog-service` down, lists and cards show no unit names, and transfer, rejection, closing and the unit filter answer 502, taking and returning work.
- **Accessibility (NFR-03).** The target is WCAG 2.2 AA; automated checks, keyboard use and error announcement were accepted. Every active object can be reached by keyboard through search and lists. The 12-hour session limit is a deliberate exception to 2.2.1. **AC-NFR-06 as built:** the language cannot be changed while the object window is open, because it is modal; it can with search results open. No real screen reader was used. The staff screens were accepted to the same target after five messages for screen readers were fixed. The admin panel, the departments, routes and settings pages included, works from 360 px and was accepted to the same target, with open remarks (section 11). The help pages of the portal work from 360 px, wide tables and commands scrolling in their own area, and were accepted to the same target, with open remarks (section 11). Those of the panel, its header link and the help links of the city pages were accepted too; their accessibility pass covered only what differs from the portal.
- **Performance (NFR-04, NFR-05).** Locally: session-checked reads well under 500 ms (p95) with 100 accounts and 100 requests; on Kyiv (132,602 objects) the slowest search p95 was 83 ms and the slowest district opened in 2.20 s on a simulated 4G link. Catalog, locally: p95 of 13 ms (categories), 10 ms (units) and 40 ms (staff list with 100 accounts). Media, locally: own status, facts and links p95 at most 65 ms; a photo ready within 3 s (target 10 s), a minute of 1080p video in 19 s (target 2 min), 5 minutes of 4K HDR in about 3 min (target 10 min), on 10 CPUs with generated files. Complaints, locally with 100,000: reads at most 52 ms and submission 65 ms (p95). Staff work, locally with 100,000: lists and card p95 at most 32 ms in the required groups (73 ms for the slowest other read), closing 85 ms with 10 at a time; measured on a laptop on battery. Complaint emails, locally with 200 followers: a password reset arrived in about 1 s, the last complaint email within 3 s, or 55 s with `complaint-service` 1 s slower per call. Overdue job, locally with 10,000 overdue among 100,000: all marked about 11 s after the start, the slowest staff action meanwhile 82 ms, staff lists p95 at most 36 ms. Largest allowed files, one local run with 20 photos and 5 videos set through the settings page: a photo of 51.6 MB was ready in 4.8 s, a 4K video of 299 s and 253 MB in 136 s with at most 1,017 MiB of memory, and a complaint with all 25 files was accepted in 59 ms. No production-like measurement.
- **Observability.** Services with an HTTP server expose `/health/live` and `/health/ready`; a correlation ID passes through HTTP, events and logs.

## 10. Running it

Node 24.7 or later, Docker. `pnpm env:start` starts infrastructure, migrates, seeds, imports Kyiv if missing or outdated (section 2.2) and runs the applications and services; `catalog-service` (port 3005) then fills itself from the map (`db:seed` does not fill it), and until its first run units answer 503. `complaint-service` is on port 3007. `media-service` (port 3006) needs ClamAV and the `msrp-media-tools` image, which `infra:up` builds (about 1.5 GB on the first start; give Docker about 6 GB of memory). `citizen-web` is on port 5173, `service-portal` on 5174, `admin-panel` on 5175, the email inbox on 8025. Migrations exist for the `geo`, `identity`, `notification`, `catalog`, `media` and `complaint` databases. `notification-service` needs the address of `complaint-service` and `COMPLAINT_NOTIFICATION_TOKEN`, which `complaint-service` also reads. An existing installation needs only `pnpm env:start`, which adds the new settings (the latest: `ADMIN_PANEL_URL`, `VITE_SERVICE_PORTAL_URL`, `COMPLAINT_CATALOG_TOKEN`), databases and migrations and keeps unit IDs, roles, requests, complaints and waiting emails; staff actions on complaints are refused while `identity-service` is an older version. For delivery 7a the order of upgrade is the `notification` migration, `identity-service`, `complaint-service`, `notification-service`; complaint events wait for the last one; `pnpm dev` alone stops at a missing variable. Delivery 7b adds only an index to the `complaint` database (migrate before starting the new version); without its setting the default applies. An older version can run beside it or replace it again: marks stay and no new ones are made. Delivery 8a-1 migrates the `catalog` and `complaint` databases (additions only), then starts `complaint-service`, `catalog-service`, `api-gateway` and the panel; an older version can replace it without a database change, and the catalog changes stay. `catalog-service` now also needs the address of `complaint-service`. Delivery 8a-2 adds a migration of the `catalog` database (additions only); migrate, then start `catalog-service`, `api-gateway` and the panel; it has no new setting. An older version runs on the new database, but there the units of deleted departments are active again (listed, requestable and assignable, also created in new districts) and departments cannot be changed; after upgrading again they are inactive, and whoever was assigned meanwhile keeps them. Delivery 8a-3 has no migration and no new setting; start `catalog-service`, `api-gateway` and the panel. An older version runs on the same data: routes set by hand keep working and removed ones stay removed, but nobody can change them. Slice 8b-1 adds the migration `0003_settings_admin` of the `catalog` database, which only lets the audit log hold settings; migrate, then start `catalog-service`, `api-gateway` and the panel (without the migration every save fails); it has no new setting of the installation. An older version runs on the new database: changed values stay and apply, but nobody can change them. Several instances of `catalog-service` need clocks less than 2.2 s apart, for the 10 seconds before a deletion. API tests use their own databases, buckets and ports (catalog 4005, media 4006, complaint 4007). Slice 8c-1 has no migration, setting or API change; rebuild the portal. The files of `docs/help` are an input of its build and of the unit tests that read them. Slice 8c-2 likewise has no migration, setting or API change; rebuild the panel and the portal. The same files are now an input of the panel's build and unit tests too. There is no production deployment or web hosting. Slice 8b-2 adds a migration of the `catalog` database (`0004`, additions only) and no setting; migrate, then start `catalog-service`, `api-gateway` and the panel. The migration stops if a reason added by hand has a code that the new check refuses; such a code must be corrected first. An older version runs on the new database: added, renamed and disabled reasons stay in effect, and nobody can change them.

## 11. Known limits

- **Catalog:** categories, departments, routes, settings and rejection reasons can be changed; the order of categories, departments and rejection reasons cannot, and a rejection reason cannot be deleted. The name of a unit that the catalog never knew (district hidden before the upgrade, or a recreated database) is not recovered. Changing an executor to another role removes an inactive unit without a special warning. For a switched-off city the staff card and the own page show no city. When two administrators edit the same person, the last save wins, though a removed inactive unit is not restored.
- **Categories, other remarks:** any 503 on a deletion says "Nothing was deleted", which is wrong if the database connection was lost during the commit (B-04). A resident form left open over a deletion says that the category is unavailable but still lists it, checked (B-07); after a refusal for a disabled category that is then enabled again, sending submits into it although nothing looks selected (B-08). Enabling several categories quickly can show a false "changed in the meantime", and if the list cannot be read after a saved change, old rows stay under the success message. A web address in a category name can become a link in an email. The panel has smaller accessibility gaps (B-12 to B-17).
- **Categories, not verified:** a real screen reader, browsers other than Chromium, large or slow uploads beside a deletion, several instances with different clocks, a database that stalls inside a commit, production hosting, a native reader of the Ukrainian texts. No automated test resolves a complaint after its category was disabled (B-06).
- **Departments:** an open complaint in a unit without executors cannot be moved without changing its category or district, nothing on a complaint says that its closed unit has no executors, the delete dialog does not say whether such complaints exist, and "no executors yet" is shown only after adding, while the "Routes" page has just a general note (B-01, B-14). An approval or role change that runs beside a deletion can still give somebody a closed unit, against ADM-06 (B-05). A request form opened before a deletion says to untick the inactive unit, although it has left the list (B-02); a category form open while its chosen department is deleted shows "Check this value." and old choices until reopened (B-03). Nothing limits the number of departments, while a person or request takes at most 200 units, in a flat list of checkboxes (B-04). Units of deleted departments stay in the complaint filter (B-15). A department may be named like a unit, "(inactive)" included (B-17). A card was once shown without the unit name right after submission (B-16). If the background reading fails under an open dialog, "Cancel" has no button to return the focus to; at 200% text on a narrow window the general error can be above the screen and words break in buttons; after an edit the heading was once just above the window (B-07, B-09 to B-11).
- **Departments, not verified:** a real screen reader, browsers other than Chromium, a native reader of the Ukrainian texts, going back to the previous version after the migration, a deletion beside an approval or a submission under way. No story proves that the focused button stays in the window after a failed save or deletion; it was checked by hand (B-08).
- **Routes, accepted:** a city with many categories and districts gives a long page without search, folding or a filter by department (B-01); a route changed and changed back between opening and saving is not noticed (B-02); units without executors are not marked, and complaints sent to one are not shown as missing a route (B-03).
- **Routes, other remarks:** "Cancel" loses the keyboard focus when the row that opened the dialog has gone meanwhile (B-04). "There are no missing routes." may not be read out by a screen reader (B-08). Enter on the closed "Unit" list submits the dialog, also with "No unit" chosen (B-09). The refusal to delete a department has no link to "Routes", which has no filter by department, and the "Department added" message does not mention routes (B-10, B-11). Seen once each: the old main department for up to 2 s after a category change, and the old category name in "Route saved" after a rename in another tab (B-12, B-13).
- **Routes, not verified:** a real screen reader, browsers other than Chromium, choosing a unit with the arrow keys (the testers chose by script), a native reader of the Ukrainian texts, a city with many districts and categories, the deployment order and going back to the previous version. No story proves the position of the focused button at 360 x 640 after a failed save (B-05).
- **Settings:** a form that was open while a size was lowered refuses a file but still shows the old size (B-10). After a refusal for too many files the form reads the limits again and names a file of the right kind. At the highest limits an account has only 5 spare places among its 30 unattached files, a queued upload may outlast its 15 minutes, and one converter handles fewer videos a day than one resident may send (B-02). These are in the [backlog](../reviews/backlog.stage1-admin-settings.md).
- **Settings, not verified:** a real screen reader or phone, browsers other than headless Chromium, HDR video at the largest size in acceptance, several large files at once, HEIC at 50 MB, a slow connection with large files.
- **Rejection reasons:** in the staff rejection form, a chosen reason that has left the re-read list shows as "Choose a reason" while the form still holds it; it is used if the reason is enabled again first (B-01). A web address in a name may become a link in an email (B-03). Enabling several reasons quickly can show a false "changed in the meantime" (B-05). The categories, departments and routes pages keep an earlier success message while the next attempt runs or fails in its dialog (B-02), and on the categories page a finished "Enable" closes a dialog opened meanwhile (B-04). These are in the [backlog](../reviews/backlog.stage1-admin-reasons.md).
- **Rejection reasons, not verified:** no acceptance testing by hand and no accessibility pass beyond the automated check of the stories: nothing was checked in a browser against the running system. Also not verified: the open staff rejection form while an admin renames or disables the chosen reason (the API is tested), an email sent after a rename, closing a dialog with a real Escape key, a real screen reader or phone, browsers other than Chromium, the Ukrainian texts by a native speaker, the deployment order and going back to the previous version.
- **Help:** in the panel, values typed into the settings form and not saved are lost without a question when the admin leaves by the header link "Help" (section 3.12). With the articles the main script of the panel is 191 kB compressed. Accepted for the portal and not re-examined in the panel: at 360 px even a short table scrolls sideways in its area, and on "Settings" in `en` nothing shows that more columns follow (B-04). "Getting access" is long and has no list of sections (B-05). At 200% text on a narrow screen the Ukrainian heading of "Settings" breaks inside a word (B-06), and the Ukrainian text on the deadline uses two words for it, "строк" and "термін" (B-07). A tab showing "Sign in" does not notice a sign-in in another tab, also after a reload (B-09). These are in the [backlog](../reviews/backlog.stage1-help-portal.md). The four remarks on the panel's help were fixed ([backlog](../reviews/backlog.stage1-help-admin.md)).
- **Help, not verified:** a real screen reader or phone, Firefox and Safari, a session ending by time on a help page, the new Ukrainian article texts by a native speaker. For the panel also: the five-minute warning on a help page, text at 200%; its accessibility pass did not include search and its announcements, tables and commands, or the help link while a city page loads, is empty or fails. The article wordings changed after its acceptance testing were checked by automated tests only.
- **Photos and videos:** AC-15 is partly verified (section 3.5). Conversion uses the local Docker; production must not give the service a Docker socket and needs another adapter. A decoder taken over by a hostile file can exceed the output limit for a moment. `ffprobe` has no list of allowed codecs, because with one it refuses every video with sound. A cut WebM that never recorded its length may become `READY`. Stored results are not rescanned when virus signatures improve.
- **Complaints:** until moderation exists, similar complaints show only status and date. Of two identical requests at the same moment, the second can get 404 for a file when the first is refused. Waiting for a database connection is outside the 5 s limit. After a city lowers its file count, "too many" can stay until the next Send. A video with an expired link needs Play again. Removing a file and unsubscribing are not announced to screen readers, "Try again" on a page focuses its content, and two similar entries can have identical join buttons. In history the own complaint is not marked, and the own page has no link to the object. A resident signed out elsewhere sees the draft until reload. A sent internal message in `identity-service` keeps the ID of a deleted account (from step 1).
- **Media, not verified:** real phone files (above), videos watched by a person, a machine with 4 CPUs, CI jobs, a signature update during an upload, and an independent review of the last three fixes (N-09 to N-11).
- **Staff work, actions:** "Cancel" deletes what was typed without asking; uploaded files stay under "Your earlier files" for a day. Transfer does not show the receiving unit before it is sent. The windows for blocking or changing a role do not say that complaints return to the queue. Files of an unfinished closing stay attached and hidden while the complaint is active. Evidence is public at once and cannot be hidden before delivery 6b. Photo links on an open card last about 10 minutes, then "Refresh" is needed.
- **Staff work, lists and screens:** units without active executors are not marked. With `complaint-service` down the list shows the error twice; if a complaint disappears right after an action of unknown result, a screen reader hears "could not confirm" twice. A hanging `catalog-service` slows every list to 1.5 s. Some reads grow with the whole history (resolved lists of a platform admin without a city, filters that match almost nothing), and "Only mine" misses its index. The portal's first load was about 177 kB compressed, in one piece; the help articles add an estimated 21 kB. In two tester screenshots the building stood at the edge of the card's map; not reproduced in 24 loads.
- **Overdue complaints:** a stopped job shows only in the log. A complaint locked during a run waits for the next one, so with the interval at 600 s it can be marked later than 15 minutes. A complaint marked while someone pages through a list can be missed until a refresh. A large first run can delay later events, closing emails among them. The timer stands still while the computer sleeps. After "Refresh" a screen reader hears two parts of the card's message run together. Not verified: two instances under load, a slow database, production hardware.
- **Complaint emails:** the number of subscribers, and so of emails per closing, has no limit. "Received" can arrive after "resolved" following an outage, and an address refused for good is retried for 24 hours. A crash can send a second copy. An account deleted at the very moment the recipients are saved leaves its ID until the first check that succeeds, at most 24 hours. Each instance of `notification-service` can open 20 database connections. Nothing shows which emails a resident was sent, there is no one-click unsubscribe, and dead-letter queues are not replayed. Not verified: real mail programs, a native reader of the Ukrainian texts, more than 200 followers, two instances under load, long or URL-like object names in a mail program.
- **Events without a consumer:** `staff.blocked.v1` and the `complaint.*` events other than created, closed and rejected are marked as published and are kept by no queue.
- **Not yet enforceable:** the moderation and statistics rows of the role table.
- **Not verified by anyone:** a real phone (for files, only the partial check of section 3.5), a real authenticator app, a real screen reader, Safari and Firefox, real Google sign-in, a slow or interrupted real network, a clean clone, a native reader of the Ukrainian texts, the CI jobs (never run).
- **Behaviour accepted as is:** returning to a background portal tab extends the session; Escape on the warning extends it; five refused sign-ins on an unconfirmed account also block its confirmation link from the same address for up to 15 minutes; the "too many attempts" message does not mention confirmation; `/check-email` is headed "Check your email" before anything is sent.
- **Usability remarks:** a signed-in employee opening `/sign-in` sees an empty form; a blocked employee gets no hint what to do; the message about an outdated action also mentions platform administrators; a used reset link is refused only on submit.
- **Search gaps:** a query with the city name or a flat number ("м. Київ, вул. Хрещатик 22"), a house number joined to the street ("хрещатик22") or "зупинка" before a stop name finds nothing. A former name leads to the current one without saying why.
- **Map and objects:** unaddressed buildings crowd results and nearby lists as numbered entries; "near" may mean several hundred metres; on a phone "Show more" can leave its button below the screen; bidirectional control characters in OSM names are not removed.
- **Search cost:** repeated one-letter words ("в в в") pass the three-character minimum and search for one letter (up to 340 ms). To be decided with OI-01.
- **Security and performance:** no CSP or HSTS; services listen on all interfaces; moderate advisories in Storybook tooling; account deletion scans the whole Redis database and could fail with millions of keys.
- **Accessibility:** short status messages may not be read out (finding F3).
- **Before real users:** retention of attached files, erasure of illegal content, backups, video codec patents and production storage are not settled ([media spec](specs/stage1-media/spec.md), section 2.2), and legal status of complaints, consent text and retention periods, and organisational roles are open in [README.md](app-core/README.md#to-clarify-before-launch).
- The API and browser tests cannot start while `pnpm dev` runs.

Full lists: acceptance reports for [sign-in](../reviews/acceptance.stage1-sign-in.md), [map objects](../reviews/acceptance.stage1-map-objects.md) and [media](../reviews/acceptance.stage1-media.md); [complaints](../reviews/acceptance.stage1-complaints.md) with its [final check](../reviews/human-review.stage1-complaints.md); [staff work](../reviews/acceptance.stage1-queue.md) with its [final check](../reviews/human-review.stage1-queue.md); for the catalog, the [pipeline log](../reviews/pipeline.stage1-catalog.md) and [final check](../reviews/human-review.stage1-catalog.md); for media also the [final check](../reviews/human-review.stage1-media.md); [emails](../reviews/acceptance.stage1-emails.md) with its [final check](../reviews/human-review.stage1-emails.md) and [backlog](../reviews/backlog.stage1-emails.md); [deadline](../reviews/acceptance.stage1-deadline.md) with its [final check](../reviews/human-review.stage1-deadline.md) and [backlog](../reviews/backlog.stage1-deadline.md); [admin categories](../reviews/acceptance.stage1-admin-categories.md) with its [final check](../reviews/human-review.stage1-admin-categories.md) and [backlog](../reviews/backlog.stage1-admin-categories.md); [admin departments](../reviews/acceptance.stage1-admin-departments.md) with its [final check](../reviews/human-review.stage1-admin-departments.md) and [backlog](../reviews/backlog.stage1-admin-departments.md); [admin routes](../reviews/acceptance.stage1-admin-routes.md) with its [final check](../reviews/human-review.stage1-admin-routes.md) and [backlog](../reviews/backlog.stage1-admin-routes.md); [admin settings](../reviews/acceptance.stage1-admin-settings.md) with its [final check](../reviews/human-review.stage1-admin-settings.md) and [backlog](../reviews/backlog.stage1-admin-settings.md); [help in the staff portal](../reviews/acceptance.stage1-help-portal.md) with its [final check](../reviews/human-review.stage1-help-portal.md) and [backlog](../reviews/backlog.stage1-help-portal.md); [help in the admin panel](../reviews/acceptance.stage1-help-admin.md) with its [final check](../reviews/human-review.stage1-help-admin.md) and [backlog](../reviews/backlog.stage1-help-admin.md); for rejection reasons, which have no acceptance report, the [final check](../reviews/human-review.stage1-admin-reasons.md) and [backlog](../reviews/backlog.stage1-admin-reasons.md).

## 12. Open points and drift

| ID    | Point                                                                                                                                                                                                                                       | Between                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| OP-04 | TESTING requires a Pact Broker and `can-i-deploy`; contracts are local pact files                                                                                                                                                           | TESTING vs code                       |
| OP-05 | ARCHITECTURE section 5 lists `geo_object_lineage`, which does not exist, and does not say that erased accounts lose `created_at`                                                                                                            | ARCHITECTURE vs code                  |
| OP-08 | ARCHITECTURE section 6 says the import takes courtyards. MAP-03 now leaves them to the stage 3 map editor, and the import does not take them                                                                                                | ARCHITECTURE vs REQUIREMENTS and code |
| OI-01 | The public search has no per-client rate limit. Waived for this step by the human on 2026-12-24; to be decided before launch                                                                                                                | Security, open decision               |
| OP-09 | stage1-media AC-03: storage does not refuse a form with a changed bucket; it ignores the field and stores the file in the permitted bucket. Accepted as read by the human (Q-1)                                                             | Locked criterion vs behaviour         |
| OP-10 | AC-64: a test bucket equal to a development one stops only the API suite; the integration suite invents its bucket names (Q-2)                                                                                                              | Locked criterion vs tests             |
| OP-11 | AC-28: a longer video with an edit list that trims it to the limit is accepted, and only the trimmed part is kept (Q-3)                                                                                                                     | Locked criterion, reading accepted    |
| OP-12 | stage1-complaints AC-66 expects a header link to ask before discarding; the form window covers the header. Read without the header link (Q-1) | Locked criterion, reading accepted |
| OP-13 | stage1-complaints spec 4.2 gives one error per unavailable file; a file that only the attach call finds expired is named alone | Feature spec vs code |
| OP-14 | stage1-queue spec 4.8: when the button that opened a form is gone, "Cancel" should move focus to the message; it goes to the page heading, because the message closes with the form | Feature spec vs code, accepted |
| OP-15 | stage1-emails spec 4.3 asks for the attempts and last error code when an email is given up; when the service was down for the whole 24 hours, the log line has neither (CR-M2) | Feature spec vs code, in the backlog |
| OP-16 | stage1-admin-departments AC-08 says that the queue shows "(inactive)"; an executor with exactly one unit sees no unit there, only on the card (B-13). The criterion is kept | Locked criterion vs behaviour, accepted |
| OP-18 | After acceptance testing, at the human's request, the product has seven related articles for the first steps where stage1-help-admin AC-06 lists six, and names the portal in five places where AC-07 says four. stage1-help-portal AC-01, AC-02 and AC-10 (nine articles of the platform admin, none in the panel's build) are replaced by 8c-2. The locked criteria are kept | Locked criteria vs behaviour, accepted |

ARCHITECTURE and TESTING also describe services, endpoints and scenarios of later steps; those are plans, not drift.

## Change history

- 2026-12-24 · stage1-sign-in · Created the specification: stage 0 as built, and sign-in for residents and staff including Change 1 · sections: all
- 2026-12-24 · stage1-map-objects · Added map objects, object window and link, names, street view, search, nearby objects, city list, data update and public object API; closed OP-01, OP-03, OP-06 · sections: header, 1, 2, 4, 6, 8, 9, 10, 11, 12
- 2026-12-25 · stage1-catalog · Added the catalog service, its data, synchronisation and public reads; units moved from identity to the catalog; inactive units, staff rules and outages · sections: header, 1, 3, 5, 6, 7, 8, 9, 10, 11
- 2026-12-25 · stage1-media · Added the media service (API only): upload, scan, conversion, deletion, internal calls, events; file limits read from the catalog; AC-15 partly verified · sections: header, 1, 3, 4, 6, 7, 8, 9, 10, 11, 12
- 2026-12-25 · stage1-complaints · Added residents' complaints: submission, recovery, limit, routing, history, pages, subscriptions, deletion and screens; corrected statements that earlier steps had left open · sections: header, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12
- 2026-12-25 · stage1-queue · Added staff work on complaints (delivery 6a): lists, card and history, take, return, transfer, reject, close with evidence, repeats, automatic return to the queue, "Unrouted", effects for residents, new events and internal calls; corrected statements of earlier steps · sections: header, 1, 3, 5, 6, 7, 8, 9, 10, 11, 12
- 2026-12-26 · stage1-emails · Added emails to residents about their complaints (delivery 7a): received, resolved and rejected, recipients and checks at sending, retry and erasure, new queues, internal reads and setting; closed OP-07; delivery 6b is still to be described · sections: header, 1, 3, 4, 6, 7, 8, 9, 10, 11, 12
- 2026-12-26 · stage1-deadline · Added overdue complaints becoming a priority (delivery 7b): the job and its setting, deadline with time for staff, history entry, event, stop and failure behaviour; step 7 is complete; delivery 6b is still to be described · sections: header, 1, 3.4, 3.6, 3.7, 3.8, 7, 9, 10, 11
- 2026-12-26 · stage1-admin-categories · Added the admin panel and the management of categories (delivery 8a-1): sign-in, city choice, add, edit, disable, enable, delete, audit log, admin routes, internal read of `complaint-service`, three new variables; delivery 6b is still to be described · sections: header, 1, 3.1, 3.3, 3.9, 5.2, 6, 8, 9, 10, 11
- 2026-12-26 · stage1-admin-departments · Added the management of departments (delivery 8a-2): page, add, rename, delete, units, effects of a deletion, audit, three admin routes; a unit of a deleted department is inactive; delivery 6b is still to be described · sections: header, 1, 3.1, 3.7, 3.9, 3.10, 5.4, 6, 9, 10, 11, 12
- 2026-12-26 · stage1-admin-routes · Added the management of routes (delivery 8a-3): page, marks, set, change and remove, effects on complaints, conflicts, audit, three admin routes; corrected statements about routes; closed OP-17; delivery 6b is still to be described · sections: header, 1, 3.1, 3.6, 3.7, 3.9, 3.10, 3.11, 6, 9, 10, 11, 12
- 2026-12-26 · stage1-admin-settings · Added the settings of a city in the admin panel (slice 8b-1): page, seven values and ranges, one save, conflict, audit, whom new values apply to, two admin routes, one migration; corrected that reopening exists (3.1, 3.4); delivery 6b is still to be described · sections: header, 1, 3.1, 3.4, 3.5, 3.6, 3.8, 3.9, 3.12, 6, 9, 10, 11
- 2026-12-26 · stage1-admin-reasons · Added the management of rejection reasons (slice 8b-2): page, list, add, rename, disable, enable, audit, three admin routes, one migration with a check of the code; accepted without acceptance testing by hand; corrected the statements about reasons and what a subscriber sees of a rejected complaint; delivery 6b is still to be described · sections: header, 1, 3.1, 3.6, 3.7, 3.9, 3.10, 3.11, 3.12, 3.13, 6, 7, 9, 10, 11
- 2026-12-27 · stage1-help-portal · Added the Help section of the staff portal (slice 8c-1): menu, articles by role, addresses, public access article, search, related articles, links from screens, articles built into the portal; the admin panel part (8c-2) is not built; delivery 6b is still to be described · sections: header, 1, 3.14, 5, 5.2, 6, 9, 10, 11
- 2026-12-27 · stage1-help-admin · Added Help to the admin panel (slice 8c-2): header link, list, search and article pages behind sign-in, return after sign-in, help links on the five city pages, the article "First steps in the admin panel", portal named in shared articles; step 8 is complete; delivery 6b is still to be described · sections: header, 1, 3.9, 3.12, 3.14, 6, 9, 10, 11, 12
