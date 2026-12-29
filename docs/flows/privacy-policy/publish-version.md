# UC3 - Publish a Privacy Policy Version (GDP04)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database |
| Endpoint | `POST /privacy-policy/versions` |
| Page | `/privacy-policy?mode=new` |
| Allowed roles | MANAGER (permission `privacy:publish`); Guests 401, other roles 403 |
| Success response | 201 Created with the version |
| Error handling | 400, 401, 403, 409 ([Errors](#errors)) |
| ADRs | [ADR-0073](../../adr/0073-privacy-policy-as-append-only-versions.md), [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md) |

## Description

The Manager publishes a new version of the Privacy Policy. It becomes the current one at once, and the previous one stays in the history. This is the only operation of the API that creates a version.

| Request (body) | Rule |
| -------------- | ---- |
| `basedOnVersion` | Required integer from 0: the version the Manager was editing (0 when there is none). |
| `content.en`, `content.pt` | Required Markdown text, 1 to 40 000 characters after trimming. |
| Any other field | Ignored: the number, the time and the publisher are never accepted. |

The answer is 201 with `version`, `publishedAt` and `content`.

## States

```mermaid
---
title: "States of a Privacy Policy version"
---
stateDiagram-v2
    direction LR
    [*] --> Current : published (seeder or Manager)
    Current --> Archived : a newer version is published
```

The state is not stored: the current version is the one with the highest number. No transition removes or changes a version.

## Sequence

```mermaid
---
title: "UC3 - Publish a Privacy Policy Version - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as LaPrizza Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: privacy-policy.routes.js]
        participant controller as Controller<br/>[Component: privacy-policy.controller.js]
        participant service as PrivacyPolicyService<br/>[Component: Service]
        participant domain as PrivacyPolicyDomain<br/>[Component: Domain]
        participant repo as PrivacyPolicyRepository<br/>[Component: Repository]
        participant log as SecurityLogger<br/>[Component: Logging]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as Privacy Policy Versions<br/>[Collection]
    end

    manager->>route: POST /privacy-policy/versions { basedOnVersion, content }
    activate route
    route->>route: requirePermission(PRIVACY_PUBLISH), then body
    alt Not authenticated or not allowed
        route->>log: ACCESS_DENIED
        route-->>manager: 401 / 403
    else Invalid body
        route-->>manager: 400
    else Valid
        route->>controller: publish(req, res, next, repository)
        activate controller
        controller->>service: publishPolicy({ basedOnVersion, content, publishedBy })
        activate service
        service->>repo: findLatest()
        repo->>db: findOne, highest version
        repo-->>service: current version or null
        service->>domain: nextPolicyVersion({ currentVersion, basedOnVersion, ... })
        domain-->>service: version + 1, or DomainError
        alt basedOnVersion is not the current version
            service-->>controller: 409 PRIVACY_POLICY_VERSION_CONFLICT, nothing stored
        else Accepted
            service->>repo: insert(version)
            repo->>db: insertOne
            alt Number taken by a simultaneous publication
                db-->>repo: duplicate key (unique index)
                service-->>controller: 409 PRIVACY_POLICY_VERSION_CONFLICT, nothing stored
            else Stored
                service-->>controller: version
            end
        end
        deactivate service
        controller->>log: PRIVACY_POLICY_PUBLICATION (user, version, result)
        controller-->>manager: 201 or the error
        deactivate controller
    end
    deactivate route
```

## Decision

```mermaid
flowchart TD
    A["basedOnVersion, content, user"] --> B{"Session with privacy:publish?"}
    B -->|No| X["401 / 403, ACCESS_DENIED recorded"]
    B -->|Yes| C{"Both texts present and<br/>within the limit?"}
    C -->|No| Y["400, nothing stored"]
    C -->|Yes| D{"basedOnVersion is the<br/>current version?"}
    D -->|No| Z["409, nothing stored"]
    D -->|Yes| E{"Insert version + 1"}
    E -->|Duplicate number| Z
    E -->|Stored| F["201: it is the current version"]
```

## Rules

- The number comes from the current version, the time from the server clock and the publisher from the authenticated user; the request provides none of them.
- `basedOnVersion` avoids replacing a text the Manager has not seen. It also covers a repeated request: the second one is 409 and publishes nothing.
- Two simultaneous publications read the same current version; the unique index on `version` accepts one of them.
- Accepted requests, and those refused with 409, are recorded as `PRIVACY_POLICY_PUBLICATION` in the security log, with the user, `basedOnVersion`, the new version when there is one, and the result. Refusals for lack of session or permission are recorded as `ACCESS_DENIED`. The text is never logged.
- The Administrator manages accounts and does not publish: the policy is a decision of the restaurant ([Authorization](../authorization/README.md#permission-matrix)).

## Errors

| Status | Code |
| ------ | ---- |
| 400 | `BAD_REQUEST` (`details` with the field and the rule) |
| 401 / 403 | No valid session / without `privacy:publish` |
| 409 | `PRIVACY_POLICY_VERSION_CONFLICT` |

## Web Application

The page shows the button "New version" to users with `privacy:publish`. Opening `/privacy-policy?mode=new` without the permission shows the policy, not the form.

```mermaid
---
title: "Publication form of the Privacy Policy page"
---
flowchart TD
    open["New version: both texts filled with the current version,<br/>basedOnVersion fixed"] --> publish["Publish"]
    publish --> valid{"Both texts filled in?"}
    valid -- No --> fields["Show the errors of the fields"]
    fields --> publish
    valid -- Yes --> confirm{"Confirm? It is public at once<br/>and cannot be changed"}
    confirm -- No --> publish
    confirm -- Yes --> answer{"Answer"}
    answer -- "201" --> done["Notify and show the new current version"]
    answer -- "409" --> conflict["Explain that another version was published;<br/>the text written is kept"]
    answer -- "Other error" --> error["Show the error; the text written is kept"]
```

- `basedOnVersion` is fixed when the form opens, so a version published meanwhile is refused and not hidden.
- `useSubmit` blocks a second submission while one is running.

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| Each version has an id and a publication timestamp | `privacy-policy.domain.test.js` (next version), `api.privacy-policy.test.js` |
| Traceable to the authorized publisher | `api.privacy-policy.test.js` (publisher stored and audited), `privacy-policy.domain.test.js` (publisher required), `privacy-policy.seeder.test.js` (seeding process of version 1) |
| A published version is never overwritten | `privacy-policy.domain.test.js` (immutable fields), `api.privacy-policy.test.js` (repeated, outdated and simultaneous publications), `privacy-policy.seeder.test.js` (existing versions are not changed) |
| Authorized publication, with the previous version still accessible | `api.privacy-policy.test.js` (two publications), front end `gdp04-privacy-policy.spec.js` |
| Unauthorized changes refused | `api.privacy-policy.test.js` (Guest, Customer, Employee, Administrator), `api.authorization-matrix.test.js`, `permissions.domain.test.js`, front end `gdp04-privacy-policy.spec.js`, flow 4 and 5.2 |
| Policy tailored to the processing of LaPrizza, with the information of GDPR Art. 13 and 14 | Not automated: text in [`docs/privacy-policy`](../../privacy-policy/), used as the first version |

The flow is `test-flows/privacy-policy-test-flow.http`. It only reads and checks refusals: it never publishes, because a version cannot be removed from the shared database.
