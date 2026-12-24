# MSRP

Municipal Service Response Platform. Product, architecture and testing documents are in [docs/app-core/](docs/app-core/README.md).

**Current stage: 1, MVP.** Stage 0 (Foundation) is complete.

## Start

Requires Node.js 24.7 or later, pnpm 10 and a running Docker.

```bash
pnpm install
pnpm env:start
```

`env:start` starts the infrastructure, migrates the database, seeds the test city, imports the Kyiv map from OpenStreetMap and runs all applications. The first run downloads about 100 MB from the public Overpass server, which can take several minutes. Later runs skip the import.

| Address                             | What             |
| ----------------------------------- | ---------------- |
| http://localhost:5173               | `citizen-web`    |
| http://localhost:5174               | `service-portal` |
| http://localhost:3000/api/v1/cities | `api-gateway`    |
| http://localhost:9001               | MinIO console    |
| http://localhost:8025               | Email stub       |
| http://localhost:15672              | RabbitMQ console |

Local credentials are in `.env`, created from `.env.example`. After an update, missing variables are added and existing ones are kept.

Google sign-in uses a local stand-in (`tools/google-double`). It lets you choose which account Google returns.

## First platform administrator

```bash
pnpm staff:create-admin -- --email you@example.test --name "Your name" --locale uk
```

The command asks for a password. Sign in to `service-portal` with it and set up two-step verification. More in [docs/help](docs/help/en/platform-admin-setup.md).

## Map import

```bash
pnpm map:import kyiv                      # download, stage and print the report
pnpm map:import kyiv --publish            # confirm: merge into the live map and release tiles
pnpm map:import kyiv --publish --refresh  # download fresh data first
```

Cities are described in `tools/osm-import/cities/`. A repeated import keeps object IDs, hides objects missing from OSM and does not overwrite manual edits.

## Tests

| Command                                       | Needs                                                                       |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm test:unit`                              | Nothing                                                                     |
| `pnpm test:storybook`                         | `pnpm --filter @msrp/ui exec playwright install chromium`                   |
| `pnpm test:contract`, `pnpm test:integration` | `pnpm infra:up`, `pnpm db:migrate`                                          |
| `pnpm test:api`                               | `pnpm infra:up`                                                             |
| `pnpm test:e2e`                               | `pnpm infra:up`, `pnpm --filter e2e-tests exec playwright install chromium` |

API and browser tests start their own copy of the services with separate databases, so `pnpm dev` can keep running.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
