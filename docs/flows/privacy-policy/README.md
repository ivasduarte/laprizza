# Privacy Policy - Design Diagrams (Mermaid)

GDP04 shows the Privacy Policy of LaPrizza to everyone, before and after the login, and keeps every published version. The Manager publishes new versions; a published version never changes. The first version is published by the back end when the database has none.

Process View (SAD), Level 3, documented as C4 dynamic diagrams of the **Back-end API** container. The page `/privacy-policy` of the Web Application is a client of these endpoints.

## Use Cases

```mermaid
flowchart LR
    guest(["Guest<br/>[Person]"])
    user(["Authenticated user<br/>[Person]"])
    manager(["LaPrizza Manager<br/>[Person]"])

    uc1(["UC1 - Consult the Privacy Policy"])
    uc2(["UC2 - Consult a Previous Version"])
    uc3(["UC3 - Publish a Version"])

    guest --> uc1
    guest --> uc2
    user --> uc1
    user --> uc2
    manager --> uc3

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    class guest,user,manager person
```

## Diagrams

| Use case | Endpoint | Roles (permission) | Success | Document |
| -------- | -------- | ------------------ | ------- | -------- |
| [UC1 - Consult the Privacy Policy](./consult-policy.md#uc1---consult-the-privacy-policy) | `GET /privacy-policy` | Public | 200 OK | `consult-policy.md` |
| [UC2 - Consult a Previous Version](./consult-policy.md#uc2---consult-a-previous-version) | `GET /privacy-policy/versions`, `GET /privacy-policy/versions/{version}` | Public | 200 OK | `consult-policy.md` |
| [UC3 - Publish a Version](./publish-version.md) | `POST /privacy-policy/versions` | MANAGER (`privacy:publish`) | 201 Created | `publish-version.md` |

## Business Rules

| Rule | Where |
| ---- | ----- |
| Versions are numbered 1, 2, 3... The current version is the one with the highest number. | `privacy-policy.domain.js` `nextPolicyVersion`, `privacy-policy.repository.js` `findLatest` |
| A published version never changes: a correction is a new version ([ADR-0073](../../adr/0073-privacy-policy-as-append-only-versions.md)). | `privacy-policy.model.js` (immutable fields), `privacy-policy.repository.js` (no update nor delete) |
| Every version has the text in English and in Portuguese, in Markdown, at most 40 000 characters each. | Joi (`privacy-policy.routes.js`) and `nextPolicyVersion` |
| Every version has a publisher: a user or, for the first one, the seeding process. | `privacy-policy.model.js` |
| Reading needs no session. Publishing needs `privacy:publish`, granted to MANAGER only. | `privacy-policy.routes.js`, `permissions.domain.js` |
| The publisher is never returned by the API. | `privacy-policy.service.js` (DTOs) |

## First Version

`seedInitialPrivacyPolicy` (`seeder.js`) runs at the start of the back end. When the database has no version, it publishes version 1 from `backend/seed/privacy-policy.en.md` and `privacy-policy.pt.md`. When there is one, it does nothing.

- The text comes from [`docs/privacy-policy`](../../privacy-policy/). The seed is a copy of it, because only the `backend` folder is deployed.
- Version 1 has `publishedByProcess = initial-privacy-policy-seed` and no user.
- After version 1, the site only uses the versions stored in the database: changing these files does not change it. The Manager publishes the next version.

## Stored Version

Collection `Privacy Policy Versions`, one document per version.

| Field | Content |
| ----- | ------- |
| `version` | Number of the version. Unique index `privacy_policy_version_unique`. |
| `content.en`, `content.pt` | Markdown text. |
| `publishedAt` | Publication time, from the server clock. |
| `publishedBy` | User who published it, or `null` for the seeded version. Never returned. |
| `publishedByProcess` | Seeding process of the first version, or `null`. Never returned. |

## API Errors

| Status | Code | When |
| ------ | ---- | ---- |
| 400 | `BAD_REQUEST` | Invalid version number, text missing in a language, empty or too long, or no `basedOnVersion` |
| 401 | `TOKEN_MISSING` (no session) or another token error | Publishing without a valid session |
| 403 | `FORBIDDEN` | Publishing without `privacy:publish` |
| 404 | `PRIVACY_POLICY_NOT_FOUND` | No version published yet, or unknown version |
| 409 | `PRIVACY_POLICY_VERSION_CONFLICT` | `basedOnVersion` is not the current version, or a simultaneous publication took the number |
| 429 | `RATE_LIMITED` | Too many requests without a session from the same address |

## Code Map

| Layer | Files |
| ----- | ----- |
| Domain | `src/domain/privacy-policy/privacy-policy.domain.js`, `src/domain/auth/permissions.domain.js` |
| Application | `src/application/privacy-policy/privacy-policy.service.js` |
| Infrastructure | `src/infrastructure/privacy-policy/privacy-policy.model.js`, `privacy-policy.repository.js`, `src/infrastructure/seeder.js` |
| API | `src/api/privacy-policy/privacy-policy.routes.js`, `privacy-policy.controller.js`, `privacy-policy.openapi.js` |
| Migration | `migrations/gdp04-privacy-policy-versions.js` (unique index; the collection is new) |
| Seed | `seed/privacy-policy.en.md`, `seed/privacy-policy.pt.md` |
| Web Application | `src/features/privacy-policy/` (`privacy-policy-page.jsx`, `policy-text.jsx`, `publish-policy-form.jsx`), `src/shared/ui/site-footer.jsx` |
| Tests | `test/domain/privacy-policy.domain.test.js`, `test/api/api.privacy-policy.test.js`, `test/infrastructure/privacy-policy.seeder.test.js`, `test-flows/privacy-policy-test-flow.http`, front end `test/e2e/gdp04-privacy-policy.spec.js` |
