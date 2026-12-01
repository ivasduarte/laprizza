# External Identity Model and Account Resolution

* Status: accepted (revised 2026-11-21 by the AA02/AA07 clarification; contact phone revised 2026-12-01)
* Deciders: Development Team
* Date: 2026-11-21 (records the decisions taken when AA02 was implemented; previously cited as "ADR 0034", a number already used)

Technical Story: [AA02] External Identity Provider Integration, [AA03] Internal Role Resolution

## Context and Problem Statement

After a valid ID token, the back end must decide which internal account the identity belongs to, without duplicate accounts and without letting a provider take over an existing account. The client clarified that the first external login creates an active account, that an existing e-mail must not be linked automatically, and that a missing phone is asked before the customer features.

## Decision Drivers

* No duplicate accounts; no account takeover through an e-mail claimed by a provider.
* Roles always internal (AA03): never taken from the provider.
* The verified provider identity validates the account (AA07 clarification).

## Considered Options

* Identity key: (A) `(issuer, sub)` in a separate `External Identities` collection, (B) the e-mail.
* Unknown identity whose e-mail already has an account: (A) refuse (`ACCOUNT_LINK_REQUIRED`), (B) link automatically.
* New account: (A) active with a session, (B) inactive with an activation invitation.

## Decision Outcome

* **`(issuer, sub)` (A).** The e-mail can change at the provider; issuer and subject cannot. The pair is unique.
* **Refuse (A).** Linking only by e-mail would let a provider that claims someone's e-mail sign in to that account. Linking an existing account requires a mechanism already bound to it (proposed: from the account page, after re-entering the local password).
* **Active with a session (A), revised 2026-11-21.** A verified e-mail that no account uses creates an `active` account with `CUSTOMER` only and opens the session. If the identity link fails, the new account is deleted (no transactions on the standalone MongoDB). A linked account still waiting for activation is activated by its next external login; disabled or deactivated accounts are never reactivated.
* **Contact phone, revised 2026-12-01.** The phone is not asked at login. It is required only when the customer creates the customer data in My data (`POST /customers/me`), where it is stored in the Customer record. Before, a `CUSTOMER` without phone or Customer record had the customer permissions withheld until `PUT /auth/me/phone`; that step, the endpoint and `Users.phoneNumber` were removed after the feedback that the phone should be optional at login.

### Consequences

* An existing local user cannot use a provider until account linking is implemented.
* No extra step after the first external login; the phone is asked once, with the customer data.

## Links

* [External Authentication (AA02)](../flows/authentication/external-authentication.md)
* [ADR 0052 - Account activation](./0052-account-activation-method-session-and-oidc-transaction.md)
