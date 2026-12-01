# UC6 - Create a Local Account (Sign-up)

| Attribute | Value |
|---|---|
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database, E-mail Server |
| Endpoint | `POST /auth/register` with body `{ "email" }` |
| Allowed roles | Public (Guest) |
| Success response | 202 Accepted `{ "code": "REGISTRATION_REQUESTED" }`, always the same |
| Error handling | 400 `VALIDATION_FAILED` (malformed e-mail), 429 `RATE_LIMITED` (`register` limiter: 3 requests per hour per IP, as `forgot`) with `Retry-After`. Nothing that depends on the e-mail is ever returned |
| ADRs | [ADR-0009](../../adr/0009-implement-rate-limiting-policies.md), [ADR-0024](../../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md), [ADR-0051](../../adr/0051-administrator-role-role-change-records-and-activation-invitations.md) |

## Description

From the login page a Guest opens "Create one" (`/register`), types an e-mail and presses "Create account". Only the e-mail is asked: the account is created inactive and the owner proves the e-mail and chooses the password through the activation link of AA06/AA07, the same flow used by the accounts created by the Administrator.

1. **Route:** `noStore`, the `register` rate limiter (same limits as the recovery request, since each request can send an e-mail) and Joi `{ email }`. Any other field (for example `roles`) is discarded.
2. **Answer first:** the controller starts `UsersService.registerCustomer` and answers `202` with the same body for every e-mail, so neither the answer nor its time tells whether the e-mail is used. The page shows "If this email can be used, a link to activate the account has been sent".
3. **After the answer**, by the state of the e-mail:
   - **new e-mail:** an `inactive` account is created with the role `CUSTOMER` only (AA03), without a password. The role is recorded by the `initial-customer-role` process and the account by `self-registration`. If the record cannot be written, the account is removed (`ROLE_CHANGE_RECORD_FAILED`);
   - **account still waiting for activation:** a new invitation is issued (the previous link stops working), so a lost e-mail can be requested again (`SELF_REGISTRATION_INVITATION_REISSUED`);
   - **active or disabled account:** nothing is sent (`SELF_REGISTRATION_IGNORED`);
   - **two requests at the same time:** the unique index on the e-mail keeps one account; the other request is ignored.
4. **Invitation:** `ActivationInvitationService.issue` stores only the SHA-256 of a 256-bit token, valid for 72 hours, and sends `{APP_BASE_URL}/activate#token=...` to the e-mail (AA06). A failed e-mail does not remove the account: a new registration with the same e-mail sends a new link.
5. **Activation:** the user opens the link and chooses the password ([Account Activation](../account-activation/README.md), AA07). Only then can the account log in (UC1). The contact phone is not asked here: it is asked when the customer data is added (My data).
6. **Log:** `USER_SELF_REGISTERED` (user id, IP, whether the e-mail was sent), `SELF_REGISTRATION_IGNORED`, `SELF_REGISTRATION_INVITATION_REISSUED` or `SELF_REGISTRATION_ERROR`. None contains the token.

## Diagram

```mermaid
---
title: "UC6 - Create a Local Account (Sign-up) - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor user as Guest<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Rate limit)<br/>[Component: Router and middleware]
        participant controller as AuthController<br/>[Component: Controller]
        participant service as UsersService<br/>[Component: Service]
        participant users as UsersRepository<br/>[Component: Repository, MongoDB]
        participant roles as RoleChangeRecorder<br/>[Component: Service]
        participant invitations as ActivationInvitationService<br/>[Component: Service]
    end
    participant mail as E-mail Server<br/>[External System: Mailpit, SMTP]

    activate user
    user->>spa: Opens "Create one" (/register), types the e-mail, presses "Create account"
    activate spa
    spa->>spa: Checks the e-mail format, one submission at a time
    spa->>route: POST /auth/register { email }
    activate route
    route->>route: noStore, register rate limiter (3 per hour per IP), Joi { email }
    route->>controller: register(req, res)
    activate controller
    controller->>service: registerCustomer({ email }, { ip }) (not awaited)
    controller-->>spa: 202 { code: REGISTRATION_REQUESTED }, the same for every e-mail
    deactivate controller
    deactivate route
    spa-->>user: "If this email can be used, a link to activate the account has been sent."
    deactivate spa

    Note over service,mail: After the answer, so its time does not depend on the e-mail
    activate service
    service->>users: findByEmail(normalized e-mail)
    users-->>service: user, or null
    alt Active or disabled account
        service->>service: securityLogger.log(SELF_REGISTRATION_IGNORED)
    else Account waiting for activation
        service->>invitations: issue(user, { issuedBy: self-registration })
        invitations->>mail: activation e-mail (new link, the previous one stops working)
        service->>service: securityLogger.log(SELF_REGISTRATION_INVITATION_REISSUED)
    else New e-mail
        service->>users: create({ email, roles: [CUSTOMER], status: inactive, no password })
        users-->>service: user (or duplicate key: ignored)
        service->>roles: recordInitialRoles(user, self-registration)
        roles-->>service: CUSTOMER recorded (initial-customer-role)
        service->>invitations: issue(user, { issuedBy: self-registration })
        invitations->>mail: activation e-mail with {APP_BASE_URL}/activate#token=...
        service->>service: securityLogger.log(USER_SELF_REGISTERED)
    end
    deactivate service
    mail-->>user: The user opens the link and chooses the password (AA07)
    deactivate user
```

See the [README](./README.md) for the notation key and the element catalogue.

## Tests

- `test/application/users.service.test.js`: new account (inactive, `CUSTOMER` only, invitation), active and disabled accounts ignored, new link for an account waiting for activation, concurrent registration, role record failure, e-mail failure.
- `test/api/auth.controller.test.js`: always `202` with the same body; a failure after the answer is only logged.
- `test/api/api.auth.test.js`: `400` for a malformed e-mail; `202` for a new and for an existing e-mail with the same body; extra fields such as `roles` are ignored.
- `test/support/authorization-matrix.js`: `POST /auth/register` is a public entry point.
- Front end: `test/features/auth-features.test.js`, `registry-permissions.test.js`, `route-protection.test.js` and `navigation.test.js` (public page `/register`, outside the main menu).
