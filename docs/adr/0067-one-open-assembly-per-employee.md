# One Open Assembly per Employee

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-27

Technical Story: [BCK17] Record Activity Progress and Actual Resource Use

## Context and Problem Statement

The capacity of an assembly employee is 1. BCK16 accepted a second start while the first assembly was open, because its end was not recorded. BCK17 records it. How is an employee kept to one open assembly, also under simultaneous starts, when each pizza is in the document of its own order?

## Decision Drivers

- Of several simultaneous starts with one employee, exactly one succeeds.
- The refusal says which pizza is open.
- Assemblies that were open before the rule are respected, without a migration.
- A crash must not block an employee forever.

## Considered Options

- One document per employee, reserved with a conditional update
- Query the open assemblies before storing the start
- Only warn, and accept the second start

## Decision Outcome

Chosen option: "One document per employee, reserved with a conditional update", the mechanism of the oven slots ([ADR-0066](./0066-one-document-per-oven-slot.md)), with a query of the open assemblies before it.

- **Shared code**: `reservation.service.js`, `reservation.repository.js` and `reservation.schema.js` serve both resources. Each one defines its key, its refusal and when its reservation is abandoned.
- **Document** (`assemblyEmployees`): the id is the employee id. The kitchen configuration is not part of it, because an execution only keeps the employee id and an assembly stays open when the configuration changes.
- **Start** (`preparation-execution.service.js`):

```mermaid
flowchart TD
    A["Start of a pizza"] --> B{"findOpenAssemblyId:<br/>open assembly in the orders?"}
    B -->|"Of another pizza"| R["409 EMPLOYEE_BUSY<br/>details: employeeId, workItemId"]
    B -->|No| C{"reserve(employeeId)"}
    C -->|"Held by another pizza"| R
    C -->|"Held by a request of the same pizza"| W["Wait up to 500 ms:<br/>answer from its start, or reserve"]
    C -->|Reserved| D["Deduct the stock and store the start"]
    D -->|Stored| E["Employee held until assembly/end"]
    D -->|"Not stored"| F["cancel: employee free"]
```

- **End of the assembly** (`activity-progress.service.js`): releases the employee after the end is stored.
- **Existing open assemblies**: the query finds them in the orders. They stay valid, and their employee can start another pizza only after all of them have ended.
- **Recovery** (`isEmployeeReservationAbandoned`): the next start takes over a reservation whose assembly has ended, or whose start was not stored 60 s after the reservation.

### Positive Consequences

- The database decides between simultaneous starts, without locks or transactions.
- The real assemblies of an employee no longer overlap, so the plans and the 3D viewer do not receive that conflict from new pizzas.

### Negative Consequences

- Whoever forgets to record the end of an assembly cannot start another pizza until it is recorded. The queue page and the operational mode offer that step.
- The end recorded late is the time of the record, not of the real end. The Manager can correct it after the pizza is completed ([ADR-0072](./0072-corrections-appended-to-the-corrected-execution.md)).
- The limits of ADR-0066 also apply: up to 60 s blocked after a crash, and a process that stops for more than 60 s before storing the start can break the rule.

## Pros and Cons of the Options

### One document per employee

- Good, because it reuses a mechanism that is already tested.
- Bad, because the occupation is in two places. The orders are the truth; the document only protects simultaneous starts.

### Query the open assemblies first

- Good, because there is no extra state.
- Bad, because two simultaneous starts can both find the employee free. It is kept as the first step, for the assemblies without a document.

### Only warn

- Good, because nobody is blocked by a forgotten record.
- Bad, because the data would keep showing one person assembling two pizzas at the same time, and the planning would receive it as fixed work.
