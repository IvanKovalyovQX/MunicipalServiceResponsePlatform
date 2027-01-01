# MSRP

Municipal Service Response Platform. Product, architecture and testing documents are in [docs/app-core/](docs/app-core/README.md).

**Stages 0 (Foundation), 1 (MVP) and 2 (Analytics) are complete,** with the exceptions in the release pages of [stage 1](docs/specs/stage1-close/release.md) and [stage 2](docs/specs/stage2-close/release.md). Stage 3 (Full admin panel) has started. So far the staff portal shows the statistics of a city and the units above their overdue threshold, and the controllers of the city get an email when a unit goes above. The statistics can be saved as CSV, XLSX and PDF.

## Start

Requires Node.js 24.7 or later, pnpm 10 and a running Docker.

```bash
pnpm install
pnpm env:start
```

`env:start` starts the infrastructure, migrates the database, seeds the test city, imports the Kyiv map from OpenStreetMap and runs all applications. The first run downloads about 100 MB from the public Overpass server, which can take several minutes. Later runs skip the import, unless a new version needs more map data: then the map is updated from the cached download in about a minute.

| Address                             | What             |
| ----------------------------------- | ---------------- |
| http://localhost:5173               | `citizen-web`    |
| http://localhost:5174               | `service-portal` |
| http://localhost:5175               | `admin-panel`    |
| http://localhost:3000/api/v1/cities | `api-gateway`    |
| http://localhost:9001               | MinIO console    |
| http://localhost:8025               | Email stub       |
| http://localhost:15672              | RabbitMQ console |

Local credentials are in `.env`, created from `.env.example`. After an update, start with `pnpm env:start`: it adds missing variables and keeps existing ones. `pnpm dev` alone does not add them, and `api-gateway` does not start without its settings for the statistics (`ANALYTICS_SERVICE_URL`, `ANALYTICS_GATEWAY_TOKEN`), nor `catalog-service` and `analytics-service` without `CATALOG_ANALYTICS_TOKEN`: there are then no categories and no new complaints. `geo-service` and `api-gateway` also need `GEO_GATEWAY_TOKEN`: without it neither starts, so there is no map and no API. `geo-service` has a new migration, which `pnpm env:start` runs; start it before `api-gateway`. It also needs `GEO_ANALYTICS_TOKEN`, `GEO_IDENTITY_TOKEN` and `GEO_COMPLAINT_TOKEN`, one for each of `analytics-service`, `identity-service` and `complaint-service`, and none of the four starts without its own. Start the new `geo-service` first, then `catalog-service`, then `complaint-service`, `identity-service` and `analytics-service`, and the staff portal, the admin panel and `citizen-web` last; go back in the reverse order. Present cities get the default language `uk`. When you update a running installation, start the new `catalog-service` before `api-gateway` and the admin panel: `pnpm db:migrate` gives every existing unit the overdue threshold of 20%. The new `analytics-service` comes after `catalog-service`, and the staff portal last: without the thresholds the statistics have no districts and departments. `analytics-service` has a second migration, which `pnpm env:start` runs; run it before the next `pnpm backup:create`. `ANALYTICS_THRESHOLD_SECONDS` is optional (60). `notification-service` has a third migration, and `catalog-service` and `notification-service` need `CATALOG_NOTIFICATION_TOKEN`: without it they do not start. Start `identity-service` and `catalog-service`, then `notification-service`, then `analytics-service`. `geo-service` and `catalog-service` also need `GEO_CATALOG_TOKEN`: without it neither starts. `catalog-service` has a new migration, which `pnpm env:start` runs. Start `geo-service` first, then `catalog-service`, then the admin panel. For staff in a city that is not open yet, start `geo-service`, then `catalog-service`, then `identity-service`, then the staff portal and the admin panel; there is no new variable or migration.

To try the email about a unit above its threshold, have a controller who has set a password and a unit with an overdue complaint. In the admin panel set the threshold of the unit below its share. Within about 3 minutes the email is in the email stub (`http://localhost:8025`). If the unit was already reported, first set the threshold above its share and wait 2 minutes.

Google sign-in uses a local stand-in (`tools/google-double`). It lets you choose which account Google returns.

## First platform administrator

```bash
pnpm staff:create-admin -- --email you@example.test --name "Your name" --locale uk
```

The command asks for a password. Sign in to `service-portal` with it and set up two-step verification. More in [docs/help](docs/help/en/platform-admin-setup.md). The same account then signs in to `admin-panel`.

## Map import

```bash
pnpm map:import kyiv                      # download, stage and print the report
pnpm map:import kyiv --publish            # confirm: merge into the live map and release tiles
pnpm map:import kyiv --publish --refresh  # download fresh data first
pnpm map:import --panel-cities             # after a new version: renew the panel cities from their saved data
```

Cities are described in `tools/osm-import/cities/`. A repeated import keeps object IDs, hides objects missing from OSM and does not overwrite manual edits.

A platform admin can also update the map of a city in the admin panel ("Map update"): compare it with fresh data and publish the result. That runs in the import process of `geo-service`, a second process without a port: `pnpm dev` starts it, and in production it is `pnpm --filter geo-service start:import`. It needs the database and internet access to `OVERPASS_URL`, and to publish also Docker with the image that `pnpm infra:up` builds, and `MAP_S3_ACCESS_KEY` and `MAP_S3_SECRET_KEY`. In production that key may only put objects into `TILES_BUCKET`. `MAP_UPDATE_DIR` (`.cache/osm/updates`) and `MAP_UPDATE_POLL_SECONDS` (2) are optional; every installation needs a folder of its own. While an update compares, `pnpm map:import` and `pnpm env:start` can wait for it without a message.

A new city is added on **Cities** in the panel: its boundary and district level from openstreetmap.org, then its first map, then, about a minute later, a check of its categories, routes and settings on its pages, its staff in the staff portal, then **Open**. The map bucket has to exist already: the first `pnpm map:import` or the seed creates it. A publication from the panel saves its data in `.cache/osm/city-<cityId>`. A city published before this was done needs one more publication from the panel before the next version with newer map data; without changes in the data, do it after that version.

After a publication from the panel, the saved download in `.cache/osm/<city>` is the one of that map. If it is missing, for example on another computer, `pnpm env:start` keeps the map and prints a warning, and `pnpm map:import <city> --publish` refuses: update the map in the panel, or add `--refresh`.

After a version that needs newer map data, `pnpm env:start` renews the panel cities; in production run `pnpm map:import --panel-cities` on the computer of the import process. The folder `.cache/osm` of that computer must survive an update of the application: it is not in a backup. A city whose data is missing keeps its map, without search, until a platform admin updates it in the panel. The command does not add a city whose boundary another city already has.

## Tests

| Command                                       | Needs                                                                       |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm test:unit`                              | Nothing                                                                     |
| `pnpm test:storybook`                         | `pnpm --filter @msrp/ui exec playwright install chromium`                   |
| `pnpm test:contract`, `pnpm test:integration` | `pnpm infra:up`, `pnpm db:migrate`                                          |
| `pnpm test:api`                               | `pnpm infra:up`                                                             |
| `pnpm test:e2e`                               | `pnpm infra:up`, `pnpm --filter e2e-tests exec playwright install chromium` |

API and browser tests start their own copy of the services with separate databases. Run them one after the other, and stop `pnpm dev` first: each application can have only one development server.

WebKit, the engine of Safari, before each release and after changes to the map, sign-in or dialogs: `pnpm test:webkit`. It runs the browser journeys over https on this computer and needs `pnpm infra:up`, `openssl` and `pnpm --filter e2e-tests exec playwright install webkit`. Only `PASSED` counts. It does not replace a try in real Safari.

Speed (NFR-04, NFR-05), before each release: `pnpm test:speed`. It builds its own system with 100,000 complaints and the Kyiv map, measures it and removes it. What it needs and the latest result: [docs/app-core/SPEED.md](docs/app-core/SPEED.md).

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
