# CLAUDE.md

MSRP is a platform for complaints about municipal problems: NestJS microservices, three React applications and a pnpm monorepo.

## What to read

| File | Read it for |
|---|---|
| `REQUIREMENTS.md` | Product behaviour and requirement IDs; it wins any conflict |
| `ARCHITECTURE.md` | Services, data, API and events |
| `TESTING.md` | Which tests to write and where |
| `README.md` | Current stage and assumptions |

Read the sections relevant to the task, not every file in full.

## Commands

These scripts are created in stage 0. Do not rename them.

```bash
pnpm install
pnpm infra:up          # PostgreSQL, RabbitMQ, Redis, MinIO, email stub
pnpm db:migrate
pnpm db:seed           # test city
pnpm dev               # all applications and services
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:contract
pnpm test:api
pnpm storybook
pnpm test:storybook
pnpm test:look         # pictures of the main pages, macOS only
```

For a single package: `pnpm --filter complaint-service test:unit`.

## Invariants

1. A complaint cannot be closed without evidence in status `READY`. There are no exceptions for any role, script or migration.
2. Only the domain model in `complaint-service` changes a complaint's status. Do not update it directly in the database.
3. The public API does not return author data. Use separate DTOs for public responses.
4. Every service checks permissions on the server: role, city, unit.
5. A service does not read another service's database.
6. Events are published only through the outbox.
7. Entries in `complaint_log` and the admin audit log are never changed or deleted.
8. Logs and events contain no email addresses, passwords, tokens or complaint text.
9. The deadline, threshold and limits that ADM-08 lists come from settings, not from constants in code. The description length (10 to 2000 characters, CMP-02) and the accepted file formats (CMP-03) are fixed product rules and may be constants.

A restore brings back states and log entries as they were saved. It changes no status and no saved log entry, and refuses a backup in which a closed complaint has no evidence. Entries from after the backup are lost.

## Code

- TypeScript strict. `any` and `@ts-ignore` are forbidden; `@ts-expect-error` is allowed only with an explanation.
- `domain/` does not import NestJS, Drizzle or HTTP clients.
- Get time only through `Clock`; do not use `new Date()` in the domain.
- Store dates in UTC and display them in the city's time zone.
- Interface text goes only through `packages/i18n`, in `uk` and `en` together.
- Take shared components from `packages/ui`. If one is missing, add it there with its story.
- For API changes, update `packages/contracts` first, then generate types, then write the code.
- Code, identifiers and commits are in English. Commits follow Conventional Commits.

## Workflow

1. Find the requirement IDs for the task. If there are none, ask.
2. For a change across several services, propose a plan first.
3. Start with the contract and domain tests.
4. Make the smallest change that satisfies the requirement.
5. Run the linter, type check and tests for the affected packages.
6. Update the documentation if behaviour has changed.

## Ask before you

- change a requirement or assumption;
- add a service, database or major dependency;
- make an incompatible API or event change;
- write a migration that deletes data;
- change authentication or permissions.

## Do not

- Weaken or skip a test to make the build pass. Find the cause.
- Implement features from later stages early.
- Add secrets to the repository, including test keys for real services.
- Connect the real Diia service: only the stub is used at this stage.

## Definition of done

- [ ] Requirements are met, and their IDs appear in the tests and pull request
- [ ] The linter, type check and tests pass
- [ ] OpenAPI and contracts are updated if an API or event changed
- [ ] New components have stories covering all states
- [ ] New endpoints are added to the permission matrix
- [ ] Translations exist in `uk` and `en`
- [ ] Help articles for the portal and admin panel are updated
