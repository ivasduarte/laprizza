# Privacy Policy as Append-Only Versions

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-29

Technical Story: [GDP04] Privacy Policy Presentation

## Context and Problem Statement

The Privacy Policy must be public, with every previous version available. Each version needs a number, a publication time and an authorized publisher, and a published version can never be overwritten. Two Managers may publish at the same time, and the MongoDB deployment has no multi-document transactions ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)). Where do the versions live, and how does the first one get there?

## Decision Drivers

- A published version must be impossible to change through the application.
- Publication restricted by permission and traceable to its author.
- No lost publication under simultaneous requests.
- A new installation must show a policy without a manual step.

## Considered Options

- One document per version in the database
- Markdown files served by the Web Application, with the Git history as the archive
- One document with the current text and a list of old ones

## Decision Outcome

Chosen option: "One document per version in the database", because the publication becomes an authorized operation of the application and each version is stored with a single insert.

- **Write** (`insert`, `privacy-policy.repository.js`): the repository has no update nor delete, and every field of the schema is immutable.
- **Current version**: the one with the highest number. It is not marked, so publishing never touches the previous version.
- **Concurrency**: the request says which version it is based on (`basedOnVersion`), and `version` has a unique index. An outdated, repeated or simultaneous publication is 409.
- **First version**: the seeder publishes it from `backend/seed` when there is none, and records the process instead of a user.
- **Text**: Markdown in English and Portuguese, both required. The Web Application renders it without HTML.

### Positive Consequences

- The history needs no extra work: it is the collection itself.
- Every publication and refused attempt can be shown in the security log.

### Negative Consequences

- A mistake in a published text can only be corrected with a new version.
- The text of version 1 exists twice, in `docs/privacy-policy` and in `backend/seed`, because only `backend` is deployed. They only matter for the first version of a new database.
- Someone with direct access to the database can still change a version.

## Pros and Cons of the Options

### One document per version in the database

- Good, because the publisher, the time and the permission are checked by the back end.
- Good, because publishing needs no deployment.
- Bad, because the text is outside the review process of the repository.

### Markdown files with the Git history

- Good, because there is no back end, and changes go through a review.
- Bad, because the publisher would be a developer and not an authorized role of the application (AA08).
- Bad, because refusing an unauthorized publication could not be shown in the application.

### One document with a list of old texts

- Good, because one read gives everything.
- Bad, because every publication rewrites the document that holds the old versions.
