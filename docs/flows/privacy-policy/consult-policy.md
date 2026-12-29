# UC1 and UC2 - Consult the Privacy Policy and its Previous Versions (GDP04)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database |
| Endpoints | `GET /privacy-policy`, `GET /privacy-policy/versions`, `GET /privacy-policy/versions/{version}` |
| Page | `/privacy-policy` |
| Allowed roles | Public: Guests and every authenticated user |
| Success response | 200 OK |
| Error handling | 400, 404, 429 ([API Errors](./README.md#api-errors)) |
| ADRs | [ADR-0073](../../adr/0073-privacy-policy-as-append-only-versions.md) |

## Description

Anyone reads the policy in force and the versions that were in force before. Reading records nothing and does not check the session, so an expired session never hides the policy.

## UC1 - Consult the Privacy Policy

The answer has `version`, `publishedAt` and `content` (`en`, `pt`) of the version with the highest number. Before the first publication it is 404 `PRIVACY_POLICY_NOT_FOUND`.

## UC2 - Consult a Previous Version

| Request | Answer |
| ------- | ------ |
| `GET /privacy-policy/versions` | `version` and `publishedAt` of every version, newest first; an empty list when there is none |
| `GET /privacy-policy/versions/{version}` | The complete version, as it was published. `version` is an integer from 1; otherwise 400 |

## Sequence

```mermaid
---
title: "UC1 and UC2 - Consult the Privacy Policy - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor visitor as Guest / Authenticated user<br/>[Person]
    participant page as PrivacyPolicyPage<br/>[Web Application]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (rate limit & Joi)<br/>[Component: privacy-policy.routes.js]
        participant controller as Controller<br/>[Component: privacy-policy.controller.js]
        participant service as PrivacyPolicyService<br/>[Component: Service]
        participant repo as PrivacyPolicyRepository<br/>[Component: Repository]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as Privacy Policy Versions<br/>[Collection]
    end

    visitor->>page: "Privacy Policy" link of the footer
    par Current version
        page->>route: GET /privacy-policy
        route->>controller: getCurrent
        controller->>service: getCurrentPolicy()
        service->>repo: findLatest()
        repo->>db: findOne, highest version
        repo-->>service: version or null
        service-->>page: 200, or 404 PRIVACY_POLICY_NOT_FOUND
    and History
        page->>route: GET /privacy-policy/versions
        route->>controller: list
        controller->>service: listPolicyVersions()
        service->>repo: listVersions()
        repo->>db: find, newest first
        service-->>page: 200 with version and publishedAt
    end
    page-->>visitor: Text in the language of the application, and the history
    opt Another version chosen in the history
        visitor->>page: /privacy-policy?version=1
        page->>route: GET /privacy-policy/versions/1
        alt Not an integer from 1
            route-->>page: 400
        else Valid
            route->>controller: getByVersion
            controller->>service: getPolicyVersion(1)
            service->>repo: findByVersion(1)
            service-->>page: 200, or 404 PRIVACY_POLICY_NOT_FOUND
        end
        page-->>visitor: Text, with the notice that it is no longer in force
    end
```

## Web Application

| Element | Behaviour |
| ------- | --------- |
| Footer (`site-footer.jsx`) | Link "Privacy Policy" in every page, with or without a session |
| Page (`privacy-policy-page.jsx`) | Version number, publication date, text and history |
| Previous version | Notice "no longer in force" and a link to the current one |
| Text (`policy-text.jsx`) | Markdown with tables (`react-markdown`, `remark-gfm`). HTML inside the text is never rendered |
| No version published | "No Privacy Policy has been published yet." |

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| Current policy and accessible history, with number and publication time | `api.privacy-policy.test.js` (current and archived versions, empty history), flow 1 to 3 |
| Accessible before and after the login | `api.privacy-policy.test.js` (Guest and Customer), `api.route-permissions.test.js` (public entry points), front end `gdp04-privacy-policy.spec.js` (Guest and Customer, from the footer) |

The other criteria are in [UC3 - Publish a Version](./publish-version.md#tests-by-acceptance-criterion).
