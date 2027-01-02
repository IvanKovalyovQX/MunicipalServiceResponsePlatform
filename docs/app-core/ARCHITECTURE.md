# MSRP Architecture

Product behaviour is described in [REQUIREMENTS.md](REQUIREMENTS.md). This document describes how it is implemented.

## 1. Overview

```mermaid
flowchart TB
    CW[citizen-web] --> GW[api-gateway]
    SP[service-portal] --> GW
    AP[admin-panel] --> GW

    GW --> ID[identity-service]
    GW --> GEO[geo-service]
    GW --> CAT[catalog-service]
    GW --> CMP[complaint-service]
    GW --> MED[media-service]
    GW --> ANL[analytics-service]

    ID -. HTTP .-> GEO
    ID -. HTTP .-> CAT
    CAT -. HTTP .-> GEO
    CAT -. HTTP .-> CMP
    MED -. HTTP .-> CAT
    ID --> REDIS[(Redis)]
    ID -. OIDC .-> GOOGLE[Google]
    NOT -. HTTP .-> ID
    NOT -. HTTP .-> CMP
    NOT -. HTTP .-> CAT
    CMP -. HTTP .-> GEO
    CMP -. HTTP .-> CAT
    CMP -. HTTP .-> MED
    CMP -. HTTP .-> ID
    ANL -. HTTP .-> CMP
    ANL -. HTTP .-> GEO
    ANL -. HTTP .-> CAT

    ID --> MQ{{RabbitMQ}}
    GEO --> MQ
    CAT --> MQ
    CMP --> MQ
    MED --> MQ
    ANL --> MQ
    MQ --> CMP
    MQ --> ANL
    MQ --> NOT[notification-service]
    NOT --> MAIL[Email provider]
    MED --> S3[(S3)]
```

## 2. Stack

| Layer | Technology |
|---|---|
| Language | TypeScript, strict mode |
| Backend | Node.js LTS, NestJS |
| Frontend | React, Vite, TanStack Query, React Router |
| Map | MapLibre GL, vector tiles in PMTiles |
| Database | PostgreSQL + PostGIS |
| Database access | Drizzle, geospatial queries in SQL |
| Message broker | RabbitMQ |
| Cache and rate limits | Redis |
| Files | S3-compatible storage, MinIO locally |
| Monorepo | pnpm workspaces, Turborepo |
| Observability | OpenTelemetry, Prometheus, Grafana, Loki |
| Deployment | Docker Compose locally, Kubernetes in production |

## 3. Services

| Service | Owns |
|---|---|
| `api-gateway` | Single entry point, session check. No business logic |
| `identity-service` | Residents, staff, access requests, roles, 2FA, sessions, attempt limits |
| `geo-service` | Cities, districts, objects, OSM import, address search |
| `catalog-service` | Categories, departments, units and their overdue thresholds, routes, settings; from stage 3 also help articles (DOC-06) |
| `complaint-service` | Complaints, statuses, deadlines, log, subscriptions, moderation |
| `media-service` | File upload, validation, processing and delivery |
| `notification-service` | Templates, email sending, retries |
| `analytics-service` | Metrics, state of the overdue alerts |

### Rules

1. Each service has its own database. Reading another service's database is forbidden. An operator tool may read several service databases. It is not a service. Only a restore writes to them: it replaces all seven databases together while no service runs, and then applies the steps that a restore needs: it empties the facts of `analytics-service`, which are built again from the restored complaints, keeps the state of its overdue alerts and marks its events as it marks the others; accounts, sessions and links are changed by code of `identity-service`.
2. Only `complaint-service` owns the state of a complaint. The resident application and the portal read the same data, so no synchronisation between them is needed.
3. Services use HTTP between themselves only when an immediate answer is needed. Everything else goes through events.
4. Events are published through a transactional outbox: the database change and the event are saved in one transaction.
5. Consumers are idempotent: processed `eventId` values are stored.
   The rows of `outbox` in `complaint-service` are never deleted: they are the history from which `analytics-service` builds its facts.
6. A message that still fails after retries goes to a dead-letter queue and triggers an alert.

## 4. Repository structure

```text
msrp/
├── apps/
│   ├── citizen-web/
│   ├── service-portal/
│   └── admin-panel/
├── services/
│   ├── api-gateway/
│   ├── identity-service/
│   ├── geo-service/     # also the map import (`src/map-import`) and its process
│   ├── catalog-service/
│   ├── complaint-service/
│   ├── media-service/
│   ├── notification-service/
│   └── analytics-service/
├── packages/
│   ├── ui/              # components and Storybook
│   ├── contracts/       # OpenAPI, event schemas, generated types
│   ├── map/             # shared map components
│   ├── i18n/            # uk, en
│   ├── service-kit/     # shared service code: errors, logs, clock, session assertion
│   ├── test-kit/        # broker spaces and outages for integration tests
│   └── config/          # eslint, tsconfig, prettier
├── tests/
│   ├── api/             # Playwright API
│   └── e2e/             # browser journeys
├── tools/
│   ├── backup/          # backup commands for the operator, see BACKUP.md
│   ├── osm-import/
│   ├── google-double/   # stand-in for Google in development and tests
│   └── overpass-double/ # stand-in for the source of map data in the API tests
├── infra/
│   ├── compose/
│   └── k8s/
└── docs/
    └── help/            # help articles (uk, en), built into the staff applications
```

Inside a service:

```text
src/
├── domain/          # entities and rules, no NestJS or database
├── application/     # use cases
├── infrastructure/  # database, broker, HTTP clients
└── api/             # controllers and DTOs
```

## 5. Data

### identity-service
- `citizen`: id, email?, email_verified_at?, password_hash?, locale?, created_at, deleted_at?
- `citizen_identity`: citizen_id, provider (`google`, `diia`), subject
- `staff`: id, email, password_hash?, name, status, locale, totp_secret? (encrypted), totp_key_id?, totp_enrolled_at?, totp_last_step?, revision, created_at
- `staff_role`: staff_id, role, city_id?, unit_id?; one role per staff member, one row per unit
- `recovery_code`: staff_id, code_hash, used_at?
- `access_request`: id, form data, locale, status, reason?, decided_by?, decided_at?
- `session`: id, token_hash, account_id, account_type, last_seen_at, expires_at, revoked_at?
- `auth_challenge`: the step between the password and the second factor
- `email_request`: one-time links and account notices; the token itself is not stored
- `staff_audit_log`: actor_id?, subject, action, old and new value; append-only, enforced by the database
- `outbox`

Unit IDs in `staff_role` and `access_request` refer to units of `catalog-service`.

### notification-service
- `delivery`: event_id, kind, reference_id, status, attempts, next_attempt_at, last_error_code, sent_at?, correlation_id, created_at

- `complaint_notice`: event_id, correlation_id, kind (`received`, `closed`, `rejected`), complaint_id, resolution_no?, status, attempts, next_attempt_at, last_error_code, created_at. One row per complaint event
- `complaint_delivery`: id (also the Message-ID), event_id, resident_id?, status, attempts, next_attempt_at, last_error_code, sent_at?. One row per recipient; `resident_id` exists only while the email waits
- `threshold_notice`: event_id, correlation_id, city_id, unit_id, active, overdue, threshold_percent, status, attempts, next_attempt_at, last_error_code, created_at. One row per event
- `threshold_delivery`: id (also the Message-ID), event_id, staff_id?, status, attempts, next_attempt_at, last_error_code, sent_at?. One row per recipient; `staff_id` exists only while the email waits

It stores no address, link or text of an email. Account emails (`delivery`) and complaint emails have their own queues, workers and database connections, so neither holds up the other. Emails to controllers about a unit use the connections of the complaint emails, with a queue and one worker of their own.

### geo-service
- `city`: id, name (uk, en), timezone, default_language (`uk`, `en`), boundary? (empty until the first map, then the union of the district boundaries), status, awaits_opening, version, osm_relation_id?, osm_district_level?, osm_download_name?; the relation and level say where its map comes from, and the panel or the first import writes them; no two cities added or changed in the panel share a relation
- `district`: id, city_id, osm_id?, name (uk, en), boundary, version, status, manually_edited_at?, follow_requested_at? (an edited district waits to follow OpenStreetMap when it is later than manually_edited_at; only a map update from the panel applies it, and its publication empties both)
- `boundary_draft`: city_id, version, base?, saved_by, saved_at; one row for a city once a draft was saved, kept after a discard so that a version is not used again
- `boundary_draft_district`: city_id, district_id, boundary; the changed outlines
- `boundary_log`: one entry for each publication of borders, with the changed districts, their old and new outlines and the numbers of objects that changed district; append-only
- `geo_object`: id, city_id, district_id, type (`BUILDING`, `STREET_SEGMENT`, `AREA`), address?, geometry, status, title? (uk, en), title_kind? (`OWN`, `GENERATED`), detail? (uk, en), street_key?, search_vector?, sort keys, manually_edited_at?
- `map_release`: id, city_id, published_at, data_version, update_id?, data_date?, data_release_id?; the newest one is live. `update_id` is set when its data came from an update in the panel; a release that only changes borders names in `data_release_id` the release whose data it shows; only the marks of saved downloads are compared with it
- `geo_object_source`: object_id, osm_type, osm_id, imported_at
- `geo_object_lineage`: old_object_id, new_object_id, reason
- `geo_audit_log`: id, actor_id, city_id, entity_type (`CITY`), entity_id, action, old_value, new_value, created_at; append-only
- `osm_import` (a schema that backups leave out): the staged rows of the last import, with the update they belong to; `map_update`, the newest update of each city with its state, its report, what it would take away and who confirmed it; `boundary_publication`, the newest publication of borders of each city with its state, the version, base, release and number of new overlaps and gaps that were confirmed, and who confirmed it; `map_update_process`, the last sign of life of the import process

`geo-service` checks the service token and the session assertion of its admin routes; its reads for residents and services stay open. A change locks the row of its city and writes one row of `geo_audit_log` in the same transaction. The public list of cities gives each city's `defaultLanguage`. `citizen-web` shows the public pages of a city in it when the browser holds no chosen language, and saves nothing. The internal list does not carry it.

**Adding a city.** `POST /admin/cities` stores a city that is not open: disabled, without a map. Only the relation number is taken from a link that an admin pastes; no request goes to that address. The source can change until the first map, and a change deletes the stored update of the city. A city can be enabled only with a published map. The preparation of an update also asks for the name of the relation, which the report shows. The log has `created` and `opened` entries.

**Boundary drafts.** A platform admin keeps changed district outlines of a city with a map apart from the live tables; nothing that residents see changes. A save replaces the whole draft and names the version and a fingerprint of the shown districts (IDs, names, outlines) that were seen; a draft made on other districts is out of date and can only be discarded. PostGIS refuses shapes that are not valid, and they are never repaired. Overlaps and gaps are computed when read. The body of this save alone may be 256 kB. The draft answer gives each shown district the address of its map file in the newest release, for every city with a map, also a disabled or not open one. The admin panel draws borders over these files with MapLibre; it loads the map code only on this page. The admin panel edits points of these borders itself: equal positions, and a point lying on a neighbour's side, move for all districts that have them. It adds, removes and joins points in the same way, for every district that has the side or the point, and treats a change that a save would not store, such as a new point that was not moved, as no change. It keeps unsaved work in the memory of the tab for its owner, and saves the whole draft with the version and fingerprint on which the work started. What a draft would change is computed when asked and not stored, by the same assignment rule as the city import; publishing uses the same statement.

**Publishing a draft.** The import process publishes the draft that was confirmed, from the live tables and without downloading. In one transaction it locks the staging area and the city, checks the draft version, the districts and the release, assigns the objects once by the statement of the preview, writes the objects and districts, draws and uploads all map files and writes a release of borders only, one `boundary_log` entry and `PUBLISHED`, and removes the draft. One map job runs on the platform at a time. No event is published.

`GET /internal/cities` answers `analytics-service`, `identity-service` and `complaint-service`, each with its own token: every city with `id`, `name`, `timezone`, `enabled` and `published` (on the public list). The three keep what they know when it fails. Decisions about new complaints and requests for access use the public list. A platform admin's decision about a role also accepts a city that is waiting to be opened.

`GET /internal/prepared-cities` of `geo-service` answers `catalog-service` (`GEO_CATALOG_TOKEN`) and `identity-service` (`GEO_IDENTITY_TOKEN`): every city that has a map and is not open yet, with its active districts. `identity-service` asks it only about a city that is not public, and saves nothing when it fails.

**Map updates from the panel.** `geo-service` has a second process, the import process (`start:import`). It has no port, and only it and the import command download map data. It takes a queued update, runs it in a child process of its own and renews a lease on it. The child downloads the data of the city, stages and compares it in one transaction and saves the report; the published map is only read. Cancelling, 60 minutes or a stop of the import process end the child and its database session. One update runs at a time, preparation or publication, which a unique index ensures. Expiry, an overdue update and a lost process are derived on every read, so they are true while the import process is stopped. The routes of the panel only read and write the state.

**Publishing a report.** An admin confirms a report; with warnings (a district disappears, or more than 10% of a type would be hidden in the city or a district) the request must say that they were reviewed. The import process then runs a second kind of child. In one transaction it locks the staging area and the city, checks that the staged rows, the newest release and the data version are those of the report, merges, compares the counts with the report, draws and uploads the tiles, and writes the release, one `MAP_PUBLISHED` entry of `geo_audit_log` and the state `PUBLISHED`. The commit is the only moment at which anything changes for residents; every failure before it changes nothing. Uploaded files of a failed publication stay in the bucket and nobody refers to them. While it runs, a change of that city answers 503. After the commit the import process replaces the saved download of the city with that of the update (see "Repeated import").

A district without objects gets an archive with one point in a layer `empty`, which no map draws: the tile tool refuses data without geometry. The import process needs the database and `OVERPASS_URL`, and for publishing Docker with the `msrp-tippecanoe` image and a storage key (`MAP_S3_ACCESS_KEY`, `MAP_S3_SECRET_KEY`) that may only put objects into `TILES_BUCKET`. The containers have no network, mount the work folder only and are removed by their label after a kill. Without Docker or the key, preparation works and a publication ends as `PUBLISH_UNAVAILABLE`.

The page also shows how many open complaints a report affects. The HTTP process asks `complaint-service` for them (`GET /internal/cities/{id}/open-complaints`, 2 seconds). Without an answer the page offers no confirmation; the confirmation itself does not ask.

### catalog-service
- `catalog_state`: first_synced_at?
- `city`: id, published, awaits_opening, synced_at?, initial_data_at?; a copy of what `geo-service` publishes, and of the cities that have a map and are not open yet (`awaits_opening`)
- `district`: id, city_id, name (uk, en), active, initial_routes_at?; the same
- `department`: id, city_id, code, position, name (uk, en), status, version, deleted_at?
- `category`: id, city_id, code, position, department_id, name (uk, en), examples (uk, en), status, version, disabled_at?
- `unit`: id, department_id, district_id, overdue_threshold_percent (1 to 99, at first 20 by the default of the column); active while its city is published, its district is active and its department is not deleted
- `routing_rule`: category_id, district_id, unit_id; category_id + district_id is unique. A route leads to a unit of the same district; no row means that complaints are "Unrouted". A platform admin sets and removes routes
- `setting`: city_id, key, value, updated_by?, updated_at. Seven values for each city in hours, counts and bytes. A platform admin changes them and is then `updated_by`. The admin write checks the ranges, the database does not
- `rejection_reason`: id, city_id, code, position, name (uk, en), status, version; the code is `[A-Z0-9_]`, 1 to 64 characters, checked by the database because `complaint.rejected.v1` carries it; an added reason gets `ADDED_` with a random UUID; an insert without an id gets one
- `catalog_audit_log`: id, actor_id, city_id, entity_type (`CATEGORY`, `DEPARTMENT`, `SETTINGS` with the city as entity_id, `REJECTION_REASON`), entity_id, action, old_value?, new_value?, created_at; append-only
- `help_article`: slug, role, locale, body, version (stage 3, with the editor of DOC-06). Until then the articles are the files of `docs/help`: `packages/ui/src/help` reads them at build time, and a change is part of a release

`catalog-service` learns cities and districts of `geo-service` every 60 s: first the cities that have a map and are not open yet, from `GET /internal/prepared-cities`, then the public list. A city on both lists is open. A failure of the first reading changes nothing for open cities and not the readiness. It answers reads only from its own database. The synchronisation never deletes units or routes. Each city and each district gets its initial data once; later changes are never undone. A city that is not open yet is served by the routes of the platform admin, and its units also to `identity-service`; every other read answers as for an unknown city. An opened city counts as open there from the run that publishes it; until then a new complaint is refused.

Only a platform admin changes categories, departments, routes, settings, rejection reasons and overdue thresholds. A change of a threshold is recorded with its department. A rejection reason is never deleted, and one of a city always stays enabled. The deletion of a category removes its routes. It is possible 10 seconds after the category was disabled at the earliest, because a submission or transfer that passed its check before that is saved or given up well within this time. Then `catalog-service` asks `complaint-service` whether the category has complaints, and without an answer nothing is deleted. Every change locks the row of its city first, so changes of one city happen one after another. The synchronisation locks a city only when it publishes it, marks it as waiting to be opened or clears that mark, or inserts a district. Each change writes one row of `catalog_audit_log` in the same transaction; a change of a route is recorded with its category, and a save of settings writes one row with the changed values only.

The numbers of the confirmation of a first opening (ADM-01) are counted in the admin panel from `GET /admin/cities/{id}/routing-rules` and `GET /staff/accounts`. No service checks them: opening a city does not depend on them.

A new department gets a unit in every district of its city in the same transaction, also in hidden districts; the synchronisation adds units for later districts. A department is deleted only while no category and no route uses it. Its row and its units stay, because complaints and staff refer to the units: `deleted_at` is set, the units become inactive, and the synchronisation gives a deleted department no new units.

### complaint-service
- `complaint`: id, number (ascending from 100001), author_id?, city_id, city_timezone, district_id, object_id, object_snapshot, category_id, category_name, unit_id?, assignee_id?, assignee_revision?, description, status, moderation_status, moderation_version, is_priority, sla_started_at, due_at, created_at, closed_at?, reopen_until?, resolution_no, closing_comment?, rejection_code?, rejection_name?, rejection_comment?, version
- `complaint_media`: complaint_id, media_id, media_type (`PHOTO`, `VIDEO`), kind (`REPORT`, `EVIDENCE`), resolution_no?, status, reason?, is_hidden; the pair of complaint and file is unique. Rows exist from the attempt to submit on, so there is no reference to `complaint`
- `complaint_log`: id, complaint_id, actor_type, actor_id? (staff only, never a resident), action, from_status?, to_status, payload, created_at. The database refuses to change or delete a row
- `complaint_subscriber`: complaint_id, citizen_id, created_at; the pair is unique
- `submission`: id, author_id?, idempotency_key?, request_hash?, complaint_id, city_id, state, lease_token?, lease_until?, updated_at. An attempt to submit; author and key are unique together
- `closing_attempt`: id, complaint_id, resolution_no, staff_id, media_ids, created_at, released_at?. An attempt to close; written before the evidence is attached
- `staff_access`: staff_id, revision, active, role, city_id?, unit_ids. The newest known access of a staff member
- `city`: id, published, timezone, synced_at. A copy of the cities of `geo-service`, disabled ones too; `published` says that the city is on the public list
- `erased_citizen`: id_hash, erased_at. Hashes of accounts deleted in the last 10 minutes
- `outbox`, `processed_event`

`object_snapshot` stores the object's type, title, detail and district name at the time of submission. The category name and the city's time zone are copied as well. `unit_id` is empty if no route is configured. `version` is used for optimistic locking. Every action of staff on the complaint and its reopening raise it. Becoming a priority does not, so the deadline never refuses the next action of a person. A moderation decision raises `moderation_version` instead.

### media-service
- `media`: id, owner_type (`RESIDENT`, `STAFF`), owner_id?, city_id, kind (`PHOTO`, `VIDEO`), status (`UPLOADING`, `PROCESSING`, `READY`, `FAILED`), reason?, size, limit_bytes, checksum?, original_key?, file_key?, preview_key?, complaint_id?, purpose?, resolution_no?, attempts, lease_token?, lease_until?, next_attempt_at?, last_claimed_at?, created_at, upload_expires_at, expires_at?, completed_at?, finished_at?, deleted_at?
- `outbox`, `processed_event`, `erased_owner` (hashes of accounts deleted in the last 10 minutes)

`original_key` is empty once the original has been deleted, which happens as soon as the file is ready or has failed. `owner_id` is emptied when the resident deletes the account. A removed file keeps its record, without files or owner.

### analytics-service
- `complaint_fact`: complaint_id, city_id, submitted_at?, first_district_id?, first_unit_id?, first_unit_version?, state? (`OPEN`, `IN_PROGRESS`, `CLOSED`, `REJECTED`), unit_id?, district_id, state_version, place_version, reopened_version, overdue_version?, is_overdue, rejected_at?, rejected_unit_id?, rejected_district_id?
- `complaint_closing`: complaint_id, resolution_no, sla_started_at?, due_at?, closed_at, unit_id?, district_id?, reopened_at?
- `history_state`: one row with completed_at?, last_read_at?
- `processed_event`: event_id, processed_at
- `threshold_state`: unit_id, city_id, is_exceeded, changed_at
- `outbox`

Facts hold no resident, member of staff, text, number, category or object (ANL-07). An empty column waits for an event that has not arrived. The result depends on the `version` of the events and not on their order, so an event may come late or twice.

**Earlier complaints.** At every start, once its queue is bound, the service reads the whole history from `GET /internal/events/complaints` of `complaint-service`, 500 events at a time, and repeats a failed page after at most 30 seconds. `completed_at` is set when every event was applied. `pnpm --filter analytics-service facts:rebuild` removes all facts and builds them again. It changes nothing when `complaint-service` does not answer.

**Statistics of a city.** `GET /staff/analytics/summary` counts the figures of a period and of the one before from the facts, in one statement. The borders of a period are days of the city. Its time zone comes from `GET /internal/cities` of `geo-service`, which lists disabled cities too, read again after five minutes; the last known one is kept, and none is guessed. The answer says how complete the figures are: `upToDateAt` is the last moment, checked every 15 seconds, at which every message of the queue was applied, and `history` is `PREPARING` before the first reading of the history, `INCOMPLETE` after an event was refused, and `COMPLETE` otherwise.

**Districts and departments.** The same statement groups the facts by district and unit; the service adds the units of a department together. `breakdown` lists every active district and department, inactive and deleted ones that have data, `none` for complaints without a department and `unknown` for a unit or district that the catalog does not know. `districtId` and `departmentId` (a UUID or `none`) can be combined. Names and units come from `GET /internal/cities/{id}/structure` of `catalog-service`, read again after five minutes, and at most once a minute for an ID that is not in it. The last known ones are kept. When none are known, `breakdown` is `null`, and a filtered request gets 503. After a failed call to `catalog-service` or `geo-service` the next one waits 30 seconds. `breakdown` also lists as `alerts` the units of the whole city whose share of overdue complaints among the active ones is above their threshold now; `period` and the filters do not change them. The threshold comes with the structure, and none is assumed. An alert brings its inactive district or department into the lists.

**Export** (ANL-06). The CSV, XLSX and PDF files of the statistics page are made in the staff portal from the answer of `GET /staff/analytics/summary` that the page shows. There is no export route, job or stored file. The PDF is made by the portal's own writer with a committed font (Roboto Regular, cut, OFL-1.1), which the portal loads at the first press.

**Overdue alerts.** Every 60 s (`ANALYTICS_THRESHOLD_SECONDS`) the service asks `catalog-service` for the structure of each city that has active complaints or a unit remembered as above, and judges its units. Under an advisory lock of its own, one transaction reads the counts and `history_state` in one statement, saves each changed state in `threshold_state` and, for a unit that went above, puts `threshold.exceeded.v1` into the outbox. Nothing is judged while the figures are `PREPARING` or late, or for a unit that the structure does not show; the stored state then stays. "Late" is about the queue of `analytics-service` only: events that `complaint-service` has not published yet are not seen.

## 6. Map

### City import

1. Download the OpenStreetMap extract for the city.
2. Get the city and district boundaries.
3. Import building outlines with addresses.
4. Build street segments:
   - split street lines at intersections;
   - divide segments longer than 300 m;
   - turn lines into polygons using the width of the road class;
   - subtract building outlines.
5. Import parks, courtyards and transport stops. Turn stops that are points into circles.
6. Assign each object to the district that contains the largest share of its area; of equal ones, to the district it is in now.
7. Give every object a title in both languages. An object without an address or a name is named by the nearest address. English comes from OSM, otherwise from the official transliteration.
8. Show the admin a report: buildings without an address, objects outside districts, overlaps, names taken from a distant address, new, renamed and hidden districts.
9. After confirmation, build the tiles, check their objects and publish them. Tiles in which objects are mixed up are refused; a missing object is only a warning.

### Repeated import

- Each object has its own UUID. The OSM ID is stored separately because it can change.
- Objects are matched by OSM ID first, then by geometry overlap.
- An object that has disappeared is hidden, not deleted. Its history is preserved.
- Districts are matched once, before anything else: by OSM ID, then by name, then by boundary overlap of at least 50%. A renamed district keeps its ID, and so do the units that belong to it.
- The import does not overwrite manual edits by an admin. A district with edited borders keeps its name and border, is matched by OSM ID or name only, and stays when OpenStreetMap drops it; the buildings inside its border are asked for too. An import whose data gives its name to another district publishes nothing.
- The saved download of a city has a mark (`release.json`) that names the release made from it. It is in `.cache/osm/<download name>`, and for a city added in the panel in `.cache/osm/city-<cityId>`, on the computer of the import process. A map published from the panel is only ever replaced by its own saved data or by a download that was asked for: without the mark, `--publish` refuses, and an automatic update prints a warning and keeps the map.
- `MAP_DATA_VERSION` grows when an application version needs data that older imports lack. Until a city is imported again, its old map works and search answers `503`. `env:start` repeats the import of Kyiv and the seeded cities, then runs `pnpm map:import --panel-cities`, which renews every panel city with an outdated map, only from its saved data. A report of a map update is not "up to date" while the published map is outdated.
- The command gives no city its first map when another city has the same boundary; it checks before the download and again under the `city-admin` lock.

### Tiles

- City: a separate lightweight layer with districts and their names. Every release has files of its own; those of earlier releases are kept.
- District: building, street and area layers, loaded when the district is opened. Zoom 15 holds every object, and objects are selected from that zoom on.
- Features of a district archive carry an ID and an area, but no texts.
- Tiles are served from our own storage. Public OSM servers are not used in production.

### Search

- Stored texts and queries go through the same function (`geo-service/search-text`), so spelling variants meet: letter case, apostrophes, `ґ` and `г`, Latin look-alikes, street types, house numbers. Typos are not corrected.
- Words are found from their beginning with a PostgreSQL `tsvector` index. No extension is needed.
- Search has its own connection pool and a time limit, so slow searches do not take connections from the map or from its objects. Texts that people search for are not logged.

## 7. Files

1. The client requests an upload; `media-service` reads the city's size limit from `catalog-service` and issues a 15-minute S3 upload policy for exactly the declared length.
2. The client uploads the file directly to S3 and confirms the upload.
3. The service scans the whole file, then checks its actual type, dimensions and length.
4. In an isolated container it removes metadata, creates a preview and converts the file: photos to JPEG, video to MP4 without sound.
5. The file gets status `READY`, and the original is deleted. A file that cannot be accepted gets `FAILED` with a reason, and nothing of it is kept.

A complaint can be submitted while its files are still being processed. It can be closed only with evidence in status `READY`. If processing fails for all of a complaint's files, the author sees this in "My complaints" (what they can do then is decided with the complaint step). `complaint-service` attaches files through an internal call; a file is attached once. If a complaint is then not saved, `complaint-service` releases the files. Evidence of a closing that was not saved stays attached, because another attempt at the same closing uses the same attachment; it is released only after the complaint has been closed or rejected.

Files are private. The uploader sees an own unattached file; for an attached file `complaint-service` checks permission and asks for a link that lasts 10 minutes. Unattached files are deleted 24 hours after the upload request or release. The number of files per complaint is checked at submission and closing.

## 8. API

The prefix is `/api/v1`. The format is described in OpenAPI, and client types are generated.

### Resident

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Account |
| POST | `/auth/email/confirm`, `/auth/email/resend` | Email confirmation |
| POST | `/auth/password/forgot`, `/auth/password/reset` | Password recovery |
| GET | `/auth/providers` | Enabled sign-in providers |
| GET | `/auth/google`, `/auth/google/callback` | Google sign-in |
| POST | `/auth/diia` | Stub, `501` |
| GET | `/cities`, `/cities/{id}/districts`, `/cities/{id}/units` | Cities and districts; active units, served by `catalog-service` |
| GET | `/objects/{id}`, `/objects/search` | Objects |
| GET | `/objects/{id}/segments`, `/objects/{id}/nearby` | Sections of a street in one district; objects nearby |
| GET | `/objects/{id}/complaints` | Public history |
| GET | `/cities/{id}/categories` | Categories with examples, also disabled ones; served by `catalog-service` |
| GET | `/cities/{id}/rejection-reasons` | Enabled rejection reasons; served by `catalog-service`; public |
| POST | `/media/uploads`, `/media/{id}/complete` | File upload |
| GET, DELETE | `/media/{id}` | Own file: status; remove while unattached |
| GET | `/media` | Own unattached files |
| GET | `/cities/{id}/limits` | File limits and complaints per day; served by `catalog-service` |
| POST | `/complaints` | Submit a complaint |
| GET | `/complaints/{id}` | Public complaint page, the same for everybody |
| GET | `/me/complaints` | My complaints, `objectId` filter |
| GET | `/me/complaints/{id}` | Own complaint in full |
| GET | `/me/followed-complaints/{id}` | A rejected complaint that the resident follows |
| GET | `/me/similar-complaints` | Active complaints on an object in a category, marked own or joined |
| GET | `/complaints/{id}/subscription` | Whether the complaint is the caller's own or joined |
| PUT, DELETE | `/complaints/{id}/subscription` | "I have the same problem"; unsubscribe |
| POST | `/complaints/{id}/reopen` | Reopen |
| GET, PATCH, DELETE | `/me` | Profile, language, account deletion |

### Portal

| Method | Path | Purpose |
|---|---|---|
| POST | `/staff/access-requests` | Request access |
| GET | `/staff/access-requests` | Requests waiting for a decision |
| POST | `/staff/access-requests/{id}/decision` | Decide on a request |
| POST | `/staff/auth/login`, `/staff/auth/2fa`, `/staff/auth/logout` | Sign-in and sign-out |
| POST | `/staff/auth/2fa/setup`, `/staff/auth/2fa/confirm`, `/staff/auth/2fa/recovery-codes/acknowledge` | 2FA setup |
| POST | `/staff/auth/password/forgot`, `/staff/auth/password/reset` | Password setting and recovery |
| GET, PATCH | `/staff/me` | Profile, language |
| GET | `/staff/accounts` | Staff the caller can manage |
| POST | `/staff/accounts/{id}/block`, `/staff/accounts/{id}/unblock`, `/staff/accounts/{id}/2fa-reset` | Access of a staff member |
| PUT | `/staff/accounts/{id}/role` | Role and units |
| POST | `/staff/media/uploads`, `/staff/media/{id}/complete` | Evidence upload |
| GET, DELETE | `/staff/media/{id}` | Own file: status; remove while unattached |
| GET | `/staff/media` | Own unattached files |
| GET | `/staff/complaints` | Queue; unrouted with `unrouted=true` |
| GET | `/staff/complaints/{id}` | Card with the history of actions |
| GET | `/staff/complaints/units` | Units, categories and districts by which the caller can filter, also in a disabled city |
| POST | `/staff/complaints/{id}/take` | Take |
| POST | `/staff/complaints/{id}/release` | Return to the queue: by the assignee, or by the portal admin with a comment |
| POST | `/staff/complaints/{id}/transfer` | Transfer; send an unrouted complaint on |
| POST | `/staff/complaints/{id}/reject` | Reject |
| POST | `/staff/complaints/{id}/close` | Close with `evidenceMediaIds` |
| GET | `/staff/moderation` | Complaints waiting for moderation |
| POST | `/staff/complaints/{id}/moderation` | Decide what the public sees |
| GET | `/staff/analytics/summary` | Metrics of one city for a month, a quarter or a year (`period`), beside the period before, for the whole city or one district and department (`districtId`, `departmentId`), with the units above their overdue threshold; a platform admin names the city |

### Admin panel

Categories, departments, routes, settings, rejection reasons and overdue thresholds are for platform admins only and served by `catalog-service`:

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/cities/{id}/categories` | Every category with its main department and `version` |
| POST | `/admin/cities/{id}/categories` | Add a category, enabled and last, with its routes |
| GET | `/admin/cities/{id}/departments` | Departments with their `version`, without deleted ones |
| POST | `/admin/cities/{id}/departments` | Add a department with a unit in every district |
| PUT | `/admin/departments/{id}` | Rename a department |
| DELETE | `/admin/departments/{id}` | Close a department that no category and no route uses |
| PUT | `/admin/categories/{id}` | Change texts and main department, disable, enable |
| DELETE | `/admin/categories/{id}?version=` | Delete a disabled category without complaints |
| GET | `/admin/cities/{id}/routing-rules` | Every category with its route in every district, or none |
| GET | `/admin/cities/{id}/units` | Units that a route can lead to, with their overdue thresholds, also in hidden districts |
| PUT | `/admin/units/{id}/overdue-threshold` | Change the overdue threshold of one unit; a change names the value that the admin saw |
| PUT | `/admin/categories/{id}/routing-rules/{districtId}` | Set, change or remove a route |
| GET, PUT | `/admin/cities/{id}/settings` | Deadline, reopening window and limits of a city; a change names the values that the admin saw |
| GET | `/admin/cities/{id}/rejection-reasons` | Every reason with its `version`, disabled ones too, without its code |
| POST | `/admin/cities/{id}/rejection-reasons` | Add a reason, enabled and last |
| PUT | `/admin/rejection-reasons/{id}` | Rename, disable or enable a reason; the last enabled one cannot be disabled |

Cities are for platform admins only and served by `geo-service`:

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/cities` | Every city with its `version`, disabled ones too |
| PUT | `/admin/cities/{cityId}` | Change names, time zone and default language, disable, enable |
| GET | `/admin/cities/{cityId}/map-update` | The newest map update of a city with its state and report |
| POST | `/admin/cities/{cityId}/map-update` | Start an update |
| POST | `/admin/cities/{cityId}/map-update/{updateId}/cancel` | Cancel it |
| POST | `/admin/cities/{cityId}/map-update/{updateId}/publish` | Confirm the report. Nobody can stop it afterwards |
| GET | `/admin/cities/{cityId}/map-update/{updateId}/effects` | Open complaints that the report affects |
| GET, PUT | `/admin/cities/{cityId}/boundary-draft` | Read the published outlines with the addresses of the district map files, the draft, overlaps and gaps; save or discard the draft |
| GET, POST | `/admin/cities/{cityId}/boundary-draft/publication` | The last publication of borders and whether one is possible; confirm the saved draft that was seen |
| GET | `/admin/cities/{cityId}/boundary-draft/changes` | What publishing the saved draft would change: objects by district, those in no district, emptied districts, open complaints |
| PUT | `/admin/cities/{cityId}/districts/{districtId}/follow-osm` | Ask that an edited district follows OpenStreetMap again in the next map update from the panel, or take that back |

`GET /internal/categories/{id}/complaints` of `complaint-service` answers `catalog-service` only: whether the category has complaints.

`GET /internal/cities/{id}/open-complaints` of `complaint-service` answers `geo-service` only: the numbers of open complaints of a city by object and by district, and nothing else about them.

`GET /internal/cities/{id}/structure` of `catalog-service` answers `analytics-service` only: every district and department of a city, hidden and deleted ones too, and its units with their overdue thresholds. `GET /internal/cities/{id}/units` of `catalog-service` also answers `notification-service`. For a city that is not open yet, `units` answers `identity-service` only. `GET /internal/cities/{id}/filters` of `catalog-service` answers `complaint-service` only: the categories of a city and its districts on the map.

`GET /internal/cities/{id}/controllers` and `.../controllers/{staffId}/contact` of `identity-service` answer `notification-service` only: the active controllers of a city who have set a password, and the address and language of one; 410 when the person is not one.

Later slices and stages: `/admin/districts`, `/admin/objects`, `/admin/staff`, `/admin/audit-log`, `/admin/help-articles`

### General rules

- Errors use `application/problem+json` with a `code` field.
- Lists use cursor pagination.
- `POST /complaints` requires an `Idempotency-Key` header.
- Status changes require `version`. A mismatch returns `409`. Changes in the admin panel work the same way. A route has no `version`: its change names the unit that the admin saw, or none, and gets `409` when the route leads elsewhere by now. A change of an overdue threshold names the percentage that the admin saw in the same way. A change of settings has no `version` either: it names all values that the admin saw and gets `409` when any of them differs by now.
- A repeat of a saved staff action by the same person with the same content answers success and changes nothing.
- A repeat of a saved moderation decision or reopening answers success and changes nothing. Reopening requires `version`, a decision requires `moderationVersion`.
- There is no endpoint for setting an arbitrary status.
- Every request that changes data needs an allowed `Origin` and the header `x-msrp-csrf: 1`.
- Addresses under `/internal` are for services only. The gateway does not route them, and each calling service has its own credential.

| Code | HTTP | When |
|---|---|---|
| `EVIDENCE_REQUIRED` | 422 | Closing without ready evidence |
| `INVALID_TRANSITION` | 409 | The transition is forbidden |
| `VERSION_CONFLICT` | 409 | The complaint, category, department, route, settings, rejection reason or draft of boundaries have already been changed |
| `REOPEN_WINDOW_EXPIRED` | 409 | The time for reopening has ended |
| `DAILY_LIMIT_REACHED` | 429 | The complaint limit is exceeded |
| `MEDIA_LIMIT_EXCEEDED` | 422 | File limits are violated, including the size limit of one file |
| `CATEGORY_DISABLED` | 422 | The category is disabled |
| `VALIDATION_FAILED` | 400 | A field is wrong; `errors` names it |
| `PASSWORD_REJECTED` | 422 | The password is too short, too long or common |
| `INVALID_CREDENTIALS` | 401 | Wrong email, password or code |
| `UNAUTHENTICATED` | 401 | There is no valid session |
| `FORBIDDEN` | 403 | The role, city or unit does not allow it |
| `CSRF_REJECTED` | 403 | The request did not come from the application |
| `REAUTH_REQUIRED` | 403 | Account deletion needs a recent sign-in |
| `TOKEN_INVALID` | 400 | A link or sign-in step has expired or was used |
| `CONFLICT` | 409 | Somebody else has already made the change |
| `RATE_LIMITED` | 429 | Too many attempts; see `Retry-After` |

## 9. Events

```json
{
  "eventId": "uuid",
  "type": "complaint.closed.v1",
  "occurredAt": "2026-12-24T11:00:00Z",
  "correlationId": "uuid",
  "data": {}
}
```

| Event | Consumers |
|---|---|
| `complaint.created.v1` | notification, analytics |
| `complaint.taken.v1`, `complaint.released.v1` | analytics |
| `complaint.transferred.v1` | analytics |
| `complaint.closed.v1`, `complaint.rejected.v1` | notification, analytics |
| `complaint.reopened.v1` | analytics |
| `complaint.overdue.v1` | analytics |
| `media.ready.v1`, `media.failed.v1` | complaint |
| `staff.blocked.v1` | none |
| `staff.access-changed.v1` | complaint |
| `citizen.deleted.v1` | complaint, media, notification |
| `staff.access-decided.v1`, `identity.email-requested.v1` | notification |
| `catalog.changed.v1`, `geo.changed.v1` (none is published) | none: `analytics-service` reads `catalog-service` and `geo-service` instead |
| `threshold.exceeded.v1` | notification |

`threshold.exceeded.v1` holds `cityId`, `districtId`, `departmentId`, `unitId`, `active`, `overdue` and `thresholdPercent`. `analytics-service` publishes it once when a unit goes above its threshold; nothing is published when it is normal again.

`media.ready.v1` holds `mediaId`; `media.failed.v1` holds `mediaId` and a fixed reason code.

`complaint.created.v1` holds `complaintId`, `cityId`, `districtId`, `categoryId` and `unitId` (or null). `complaint-service` has three queues, `complaint.accounts`, `complaint.media` and `complaint.staff`, so that one cannot hold up the other.

`staff.access-changed.v1` holds `staffId`, `revision`, `active`, `role`, `cityId` (or null) and `unitIds`. `complaint-service` reads it from its own queue `complaint.staff`. `complaint.taken.v1` and `complaint.released.v1` hold `complaintId`, `cityId`, `districtId`, `categoryId`, `unitId` (or null) and `version`; `complaint.transferred.v1` the same; `complaint.rejected.v1` also `reasonCode`; `complaint.closed.v1` also `resolutionNo`, `slaStartedAt`, `dueAt` and `closedAt`.

`complaint.reopened.v1` holds `complaintId`, `cityId`, `districtId`, `categoryId`, `unitId`, `version`, `resolutionNo`, `closedAt` (of the closing that was undone), `slaStartedAt` and `dueAt`. `complaint.overdue.v1` holds `complaintId`, `cityId`, `districtId`, `categoryId`, `unitId`, `version`, `slaStartedAt` and `dueAt`. Its `version` is the one of the change before it, so repeats are recognised by `eventId` only. Moderation publishes no event. `occurredAt` of `complaint.created.v1` is the time of the complaint.

`analytics-service` has one queue, `analytics.complaints`, for all eight events about complaints. `complaint-service` declares it too, so events wait there while `analytics-service` is stopped or not installed yet. It has no length limit: a limit would lose events or stop the emails too.

`notification-service` has four queues: `notification.events` for account emails, `notification.complaints` for `complaint.created.v1`, `complaint.closed.v1` and `complaint.rejected.v1`, `notification.accounts` for `citizen.deleted.v1`, and `notification.thresholds` for `threshold.exceeded.v1`. `analytics-service` declares the last one too. An event about a complaint names no resident. `notification-service` asks `complaint-service` who is to be told, and before every attempt asks again what this person may read; 410 means that the email must not be sent. It then asks `identity-service` for the address and language. A deletion cancels what still waits for the resident. For an email about a unit it asks `identity-service` before every attempt whether the person is still an active controller of the city, and then `catalog-service` for the name of the unit.

Events contain no email addresses or complaint text. `notification-service` gets the address from `identity-service` by ID at the time of sending. An incompatible change to an event requires a new version.

A temporary failure never sends a message to the dead-letter queue: `notification-service` stores the delivery and retries it for up to 24 hours. Only a message that can never be processed goes there.

## 10. Resolution deadline

- `due_at` is calculated on submission and reopening and stored in UTC.
- Every minute, and at the start of `complaint-service`, a job finds active complaints with `due_at <= now` and `is_priority = false`, sets the priority, adds a history entry and publishes `complaint.overdue.v1`. The domain decides about each one.
- `COMPLAINT_OVERDUE_SECONDS` is the time between two runs: 60 by default. With 241 to 600 the service uses 240 and says so in its log, because statistics are at most 5 minutes behind (ANL-08). It does not start with more than 600, because a complaint must be marked within 15 minutes.
- One transaction marks at most 100 complaints, and a run goes on until none is left. One that fails is rolled back alone, logged and tried again by the next run.
- The job is safe to run in several instances and never waits for a person who works on a complaint: `FOR UPDATE SKIP LOCKED`. A row that is locked waits for the next run.
- The partial index `complaint_overdue` holds only active complaints without priority.
- Time comes from a `Clock` interface so that tests can control it, also in the query of the job.

## 11. Security

- **Passwords:** Argon2id.
- **Sessions:** cookies with `HttpOnly`, `Secure`, `SameSite=Lax` and CSRF protection. Resident and staff sessions are separate.
- **2FA:** TOTP. The secret is encrypted, and recovery codes are stored as hashes.
- **Sign-in:** attempts are limited by account and IP address.
- **Providers:** a shared `IdentityProvider` interface with `google`, `password` and `diia-stub` implementations. OIDC for staff is added later.
- **Permissions:** the gateway checks the session, and each service checks the role, city and unit.
- **Public responses:** separate DTOs. Never return the internal model with fields removed.
- **Logs:** no passwords, tokens, email addresses or complaint text.
- **Secrets:** only from a secret store, never from the repository.

## 12. Observability

- `correlationId` passes through HTTP, events and logs.
- Every service has `/health/live` and `/health/ready`.
- Alerts: rising errors, a non-empty dead-letter queue, outbox lag, email errors, a stopped deadline job.

## 13. Key decisions

| Decision | Reason | Cost |
|---|---|---|
| One owner of complaint state | The resident application and portal cannot get out of sync | `complaint-service` is critical and needs replicas |
| Street segments are generated | OSM usually represents streets as lines | An admin must check the result |
| Analytics is built from events | Heavy reports do not slow down complaint submission | Data is up to 5 minutes behind |
| Direct upload to S3 | Video does not pass through the services | Unattached files need cleanup |
| 8 services | The requirements call for microservices | Higher maintenance cost than a modular monolith |
