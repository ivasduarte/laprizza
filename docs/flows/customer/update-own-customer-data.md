# UC5 - Update Own Contact Data (self-service)

| Attribute | Value |
|---|---|
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database |
| Endpoint | `PATCH /customers/me` |
| Allowed roles | CUSTOMER (`customers:write:own`) |
| Request body | `{ phoneNumber?, address? }`, at least one; any other field (name, email, isActive, id...) answers 400 |
| Success response | 200 OK with the updated customer DTO, `Cache-Control: no-store` |
| Error handling | 400 validation (Joi), invalid address or `PHONE_INVALID`; 401; 403 `FORBIDDEN` (no `customers:write:own`); 404 `CUSTOMER_PROFILE_NOT_FOUND` (no linked or active record); 409 `PHONE_IN_USE` |
| ADRs | [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md) |

## Description

The customer changes the contact data of their own record on the My data page. The endpoint has no id: the record is always the one linked to the session (no IDOR), and only the phone number and the address can change.

1. **Guard and payload.** `requirePermission("customers:write:own")`, then Joi (`updateOwnCustomerSchema`): `phoneNumber` (max 20) and `address` (same `addressSchema` as the Manager endpoints, replaced as a whole); unknown fields are refused, an empty body answers 400.
2. **Ownership.** `CustomersService.updateOwnCustomer(principal, data)` uses only `principal.customerId` and `canReadCustomer`. No linked customer, or an inactive or missing record, answers `404 CUSTOMER_PROFILE_NOT_FOUND`, and nothing is written.
3. **Domain rules.** The address is validated (`validateAddress` with the postal code validator) only when sent; the phone is normalized (`normalizePhoneNumber`) only when sent, `400 PHONE_INVALID` otherwise.
4. **Persistence.** `CustomersRepository.update(customerId, changes)` writes only the sent fields. A phone used by another customer (unique index, error 11000) answers `409 PHONE_IN_USE` on the `phoneNumber` field.

## Diagram

```mermaid
---
title: "UC5 - Update Own Contact Data - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor customer as Customer<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & RBAC)<br/>[Component: Express router]
        participant controller as CustomersController<br/>[Component: Controller]
        participant service as CustomersService<br/>[Component: Service]
        participant ownership as Ownership rules<br/>[Component: Domain, pure functions]
        participant domain as CustomersDomain<br/>[Component: Domain]
        participant customers as CustomersRepository<br/>[Component: Repository, MongoDB]
    end
    box rgba(200,200,200,0.15) External System
        participant postal as PostalCodeValidator<br/>[External System]
    end

    activate customer
    customer->>spa: Edits phone and/or address on My data and saves
    activate spa
    spa->>route: PATCH /customers/me { phoneNumber?, address? }
    activate route
    route->>route: requirePermission("customers:write:own") and Joi (only phoneNumber, address; at least one)
    alt Invalid payload
        route-->>spa: 400 Validation failed (details per field)
    else Valid payload
        route->>controller: updateMe(req, res, next)
        activate controller
        controller->>service: updateOwnCustomer(principal, body)
        activate service
        service->>ownership: canReadCustomer(principal, principal.customerId)
        ownership-->>service: true / false
        opt Linked customer
            service->>customers: findById(principal.customerId)
            activate customers
            customers-->>service: customer or null
            deactivate customers
        end
        alt No linked, active customer
            service-->>controller: AppError 404 CUSTOMER_PROFILE_NOT_FOUND
        else Own record
            opt address sent
                service->>domain: validateAddress(address, validator)
                activate domain
                domain->>postal: isValidMatch(postalCode, city)
                postal-->>domain: true / false
                domain-->>service: ok or DomainError (400)
                deactivate domain
            end
            opt phoneNumber sent
                service->>domain: normalizePhoneNumber(phoneNumber)
                domain-->>service: normalized or null (400 PHONE_INVALID)
            end
            service->>customers: update(customerId, { phoneNumber?, address? })
            activate customers
            alt Phone used by another customer (11000)
                customers-->>service: duplicate key error
                service-->>controller: AppError 409 PHONE_IN_USE
            else Saved
                customers-->>service: updated customer
                service-->>controller: customer DTO
            end
            deactivate customers
        end
        deactivate service
        controller-->>spa: 200 OK (Cache-Control: no-store) or the error
        deactivate controller
    end
    deactivate route
    spa-->>customer: Toast "Contact details saved" or the field error
    deactivate spa
    deactivate customer
```

See the [README](./README.md) for the notation key and the element catalogue.
