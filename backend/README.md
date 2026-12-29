# LaPrizza Back End

REST API of the LaPrizza information system, in **Node.js** and **Express**, with the data in **MongoDB** through **Mongoose**.

The installation of the tools on Windows, macOS and Linux, and how to start the whole project, are in the [README of the root](../README.md#setup-and-development-environment). The technology is justified in [ADR-0005](../docs/adr/0005-back-end-platform-and-technology-stack.md).

## Requirements

- **Node.js >= 22.13.0** and npm. The integration tests need 22.22 or later. The servers use Node.js 24.
- A **MongoDB** connection string.
- **Docker**, for Mailpit, the integration tests and the test flows.
- **SWI-Prolog >= 9**, for the AI service (planning calculations and test flows).

## Install

```bash
cd backend
npm ci
```

## Configure

Copy the example file and adjust it. Never commit `.env`.

```bash
cp .env.example .env
```

`JWT_SECRET` and `MONGODB_URI` are mandatory, and an empty database also needs `SEED_MANAGER_PASSWORD`. By default the server listens on port 3000 and accepts the front end of `http://localhost:4200` (`CORS_ORIGIN`). The main variables are in the [README of the root](../README.md#configure) and the other ones in [`.env.example`](.env.example).

## Run

```bash
npm run dev    # reads .env and restarts on file changes
npm start      # does not read .env: uses the variables of the environment, as on the servers
```

- Health check: <http://localhost:3000/api/v2/health>
- API documentation (Swagger UI): <http://localhost:3000/api/v2/docs>

The current version of the API is `/api/v2`. `/api/v1` serves the same routes but is deprecated ([ADR-0015](../docs/adr/0015-api-uri-routing-versioning-strategy.md)). Errors are returned in a single JSON format, with an optional `details` field:

```json
{ "error": { "status": 404, "code": "NOT_FOUND", "message": "Route not found: GET /api/v2/x" } }
```

## Architecture (DDD)

The code is organised in layers ([ADR-0001](../docs/adr/0001-layered-domain-driven-design-%28ddd%29-architecture.md)), with one folder per subject in each layer:

```
src/
├── api/            # Presentation: Express routes, controllers, middleware and OpenAPI documents
├── application/    # Application: services and use cases
├── domain/         # Domain: business rules and entities
├── infrastructure/ # Infrastructure: Mongoose models, repositories, cache, e-mail, AI service client
└── index.js        # Entry point: configuration, dependencies, routes and start-up
migrations/         # Database migrations (migrate-mongo)
scripts/            # Seeds and maintenance scripts
seed/               # Data of the seeds
test/               # Unit tests
test-integration/   # Integration tests, with MongoDB in Testcontainers
test-flows/         # .http test flows (httpYac)
```

See also the [architecture](../docs/design/architecture.md), the [C4 views](../docs/design/views.md) and the [domain model](../docs/analysis/domain.md).

## Database

These commands write to the database of `MONGODB_URI`. Agree with the team before running them on the shared one.

| Command                               | Description                                                                                 |
| :------------------------------------ | :------------------------------------------------------------------------------------------ |
| `npm run migrate:status`              | Applied and pending migrations (only reads)                                                 |
| `npm run migrate:up`                  | Apply the pending migrations                                                                |
| `npm run migrate:down`                | Undo the last migration                                                                     |
| `npm run seed:menu -- --confirm`      | Full menu of the restaurant                                                                 |
| `npm run seed:ai01-demo -- --confirm` | Demo data for the BOM and the planning                                                      |
| `npm run seed:dev-users -- --confirm` | One account per role; needs `SEED_DEV_PASSWORD`, and `--allow-remote` for a remote database |

## Test, lint and format

| Command                                  | Description                                                                                                   |
| :--------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| `npm test`                               | Unit tests, with the test runner and the mocks of Node.js                                                     |
| `npm run test:coverage`                  | The same, with the coverage                                                                                   |
| `npm run test:integration`               | Integration tests (needs Docker)                                                                              |
| `npm run test:flows`                     | Test flows in a temporary database ([what it needs](../README.md#run-the-test-flows-in-a-temporary-database)) |
| `npm run test:all`                       | Unit tests and test flows                                                                                     |
| `npm run lint`                           | ESLint                                                                                                        |
| `npm run format`, `npm run format:check` | Prettier: write, or only check                                                                                |
| `npm run openapi:export`                 | Export the OpenAPI documents                                                                                  |
