# Municipal Service Response Platform (MSRP)

A platform where residents report municipal problems on a city map, the municipal service fixes them, and residents see evidence of the result.

The first city is Kyiv. Other cities are added through the admin panel, with no code changes.

## Applications

| Application | Users | Purpose |
|---|---|---|
| `citizen-web` | Residents | Map, complaint submission, object history, "My complaints" |
| `service-portal` | Municipal service | Complaint queue, processing, closing with evidence, statistics |
| `admin-panel` | Platform admin | Cities, districts, boundaries, categories, routing, settings |

## Complaint journey

1. A resident selects a district, then a building, street segment or other object.
2. In a modal window, they choose a category, describe the problem and attach photos or a video.
3. The system routes the complaint to a department based on category and district.
4. An executor takes the complaint and fixes the problem.
5. The executor attaches evidence and closes the complaint. It cannot be closed without evidence.
6. The resident receives an email with a link to the result.

A complaint that is not resolved within 14 days becomes a priority.

## Documents

| File | Contents |
|---|---|
| [REQUIREMENTS.md](REQUIREMENTS.md) | Requirements with IDs, roles, statuses, rules |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Services, data, API, events, security |
| [TESTING.md](TESTING.md) | Strategy: unit, contract, API, Storybook |
| [app.md](app.md) | Rules for Claude Code in this repository |

If the documents disagree about product behaviour, `REQUIREMENTS.md` wins.

## Stages

### Stage 0. Foundation
- Monorepo, CI, Docker Compose, shared packages, Storybook.
- Kyiv map import: districts, buildings, street segments, other objects.

**Done when:** one command starts the environment, and a district map opens with real data.

### Stage 1. MVP
- Resident sign-in with Google or email and password. Diia is a stub for now.
- Map, complaint submission, object history, "My complaints".
- Staff sign-in with 2FA, access requests, roles.
- Queue, taking, transferring, rejecting, closing and reopening complaints.
- Moderation, emails, the 14-day rule.
- Minimal admin panel: categories, routing, resolution deadline and limits.
- Documentation for the features in this stage.

**Done when:** a complaint can travel the whole path from the map to the email with evidence.

### Stage 2. Analytics
- Dashboards by city, district and department for a month, quarter and year.
- Overdue threshold and alerts.
- Export to XLSX, CSV and PDF.

**Done when:** dashboard and export figures match on the reference dataset.

### Stage 3. Full admin panel
- Map editor for district boundaries and objects.
- Adding a city with map import.
- Documentation editor, audit log, email templates.
- SSO for staff.

**Done when:** a second city has been launched using only the admin panel.

**Update from stage 2:** run `pnpm infra:up`, which adds `GEO_GATEWAY_TOKEN`, `GEO_ANALYTICS_TOKEN`, `GEO_IDENTITY_TOKEN`, `GEO_COMPLAINT_TOKEN`, `GEO_CATALOG_TOKEN`, `COMPLAINT_GEO_TOKEN`, `MAP_S3_ACCESS_KEY` and `MAP_S3_SECRET_KEY` to `.env`, then `pnpm db:migrate`, and only then start the new version: `geo-service` first, with its new import process (`pnpm --filter geo-service start:import`), then `catalog-service`, then `complaint-service` (until it runs, the panel cannot count open complaints and publishes no map), `identity-service` and `analytics-service`, then `api-gateway`, the staff portal, the admin panel and `citizen-web`. Present cities get the default language `uk`. In production the two `MAP_S3_*` are a storage key that may only put objects into `TILES_BUCKET`; only the import process gets it, that process gets no `S3_ACCESS_KEY`, and it needs Docker. No map update may run during an update or a way back. Going back stops the import process before `geo-service`, after a running publication has ended; a published map stays; the new columns and tables stay, and a leftover folder of a download (`MAP_UPDATE_DIR`) can be removed by hand. Going back to the older version has not been tried yet ([ROLLBACK.md](ROLLBACK.md), section 2).

## Assumptions

These decisions were made by default. The product owner confirmed all of them on 24 December 2026.

| No. | Assumption | Affects |
|---|---|---|
| A1 | Stack: TypeScript, NestJS, React, PostgreSQL + PostGIS, RabbitMQ, S3 | All code |
| A2 | These documents are the specification for development in Claude Code | Document format |
| A3 | The whole product is described; development is staged | Work plan |
| A4 | All three applications are responsive web apps, with no mobile apps | Clients |
| A5 | The executor closes a complaint without the controller's approval | Statuses, roles |
| A6 | A resident can reopen a complaint within 7 days, which restarts the 14-day deadline | Statuses, analytics |
| A7 | The portal admin moderates; the complaint text is hidden until moderation, as well as the media | Admin workload |
| A8 | The map and history are open to guests; submitting requires sign-in | Access |
| A9 | Elevators belong to the "Repair works" category | Routing |
| A10 | The initial overdue threshold is 20% and can be changed in the admin panel | Alerts |

## To clarify before launch

- **Legal status.** Ask a lawyer whether a complaint counts as an official citizen appeal and which response deadlines would then be mandatory.
- **Personal data.** Agree on retention periods and the consent text.
- **Organisation.** Decide who on the city's side assigns executors and is responsible for moderation.
- **Source of map data.** Decide which Overpass server production uses (`OVERPASS_URL`): the public one has no guarantee and limits its users.
- **Publishing maps.** Give the import process of `geo-service` a storage key that may only put objects into the map bucket (`MAP_S3_ACCESS_KEY`, `MAP_S3_SECRET_KEY`), and decide whether this process may use Docker, which is root on its host.
- **Diia.** Find out the terms and process for connecting real authentication.
