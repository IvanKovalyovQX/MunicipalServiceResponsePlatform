# MSRP

Municipal Service Response Platform. Product, architecture and testing documents are in [docs/app-core/](docs/app-core/README.md).

**Current stage: 1, MVP.** Stage 0 (Foundation) is complete.

## Start

Requires Node.js 24 or later, pnpm 10 and a running Docker.

```bash
pnpm install
pnpm env:start
```

`env:start` starts the infrastructure, migrates the database, seeds the test city, imports the Kyiv map from OpenStreetMap and runs all applications. The first run downloads about 100 MB from the public Overpass server, which can take several minutes. Later runs skip the import.

| Address                             | What             |
| ----------------------------------- | ---------------- |
| http://localhost:5173               | `citizen-web`    |
| http://localhost:3000/api/v1/cities | `api-gateway`    |
| http://localhost:9001               | MinIO console    |
| http://localhost:8025               | Email stub       |
| http://localhost:15672              | RabbitMQ console |

Local credentials are in `.env`, created from `.env.example`.

## Map import

```bash
pnpm map:import kyiv                      # download, stage and print the report
pnpm map:import kyiv --publish            # confirm: merge into the live map and release tiles
pnpm map:import kyiv --publish --refresh  # download fresh data first
```

Cities are described in `tools/osm-import/cities/`. A repeated import keeps object IDs, hides objects missing from OSM and does not overwrite manual edits.

## Tests

| Command                                | Needs                                                     |
| -------------------------------------- | --------------------------------------------------------- |
| `pnpm test:unit`, `pnpm test:contract` | Nothing                                                   |
| `pnpm test:storybook`                  | `pnpm --filter @msrp/ui exec playwright install chromium` |
| `pnpm test:integration`                | `pnpm infra:up`                                           |
| `pnpm test:api`                        | `pnpm infra:up`, `pnpm db:migrate`, `pnpm db:seed`        |

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
