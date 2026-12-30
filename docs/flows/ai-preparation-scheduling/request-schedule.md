# AI07 UC2 - Request a Schedule from the AI Service

| Attribute | Value |
|---|---|
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | AI Scheduling Module, Back-end API |
| Endpoint | `POST /service/schedule` with `{ request: { planOrigin, algorithm: { name, parameters }, simulation }, snapshot: { meta, kitchenConfiguration, queue } }` |
| Allowed roles | The Back-End Application with `X-Api-Key: <AI_SERVICE_KEY>`. The service listens only on `127.0.0.1` |
| Success response | 200 OK, the plan of [Scheduling Contract](./schedule-contract.md#3-result) (`status: "ok"`) |
| Error handling | 401 `SERVICE_UNAUTHORIZED`; 400 `VALIDATION_ERROR` (body, `request`, `snapshot`, algorithm and its parameters); 422 `AI_INVALID_DATA` (`details { kind: "snapshot" \| "instance", problems }`); 422 `AI_SEARCH_BUDGET_EXHAUSTED` (`details { timeLimitSeconds }`); 405 `METHOD_NOT_ALLOWED`; 500 `INTERNAL_ERROR` |
| ADRs | [ADR-0020](../../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0018](../../adr/0018-secrets-management-strategy.md) |

## Description

This is the scheduling calculation itself, as seen by its only caller, the back end. The route uses the same service identity as the BOM and the requirements ([AI05 UC4](../ai-service-access/request-calculation.md)), but it does not load the knowledge base: the snapshot is turned into a Prolog term and calculated directly, so nothing is asserted and nothing is written.

`route/2` (`server.pl`) checks the method (`route_method(service_schedule, post)`, otherwise 405), runs the handler, turns an unexpected exception into 500 `INTERNAL_ERROR` and writes one log line with the algorithm name as label (`schedule_label/2`), never the headers nor the body.

1. **Service key.** `service_key_ok/1` compares `X-Api-Key` with `AI_SERVICE_KEY`. Without a configured key, with a missing or wrong key, or with a user token: 401 `SERVICE_UNAUTHORIZED`. The back end turns it into 503 `service_auth_failed`.
2. **Body.** `read_body/2` reads the JSON; a body that is not a JSON object becomes `invalid_body`. `schedule_response/3` (`schedule_api.pl`) requires `request` and `snapshot` as objects (400 `VALIDATION_ERROR`, `object.base` / `any.required`).
3. **Algorithm.** `plan_schedule/2` (`schedule_plan.pl`) reads `request.algorithm`: an unknown name (`any.only`), parameters for `baseline` or a parameter other than `timeLimitSeconds` (`object.unknown`), or a time limit outside 1..300 (`number.range`) answer 400 `VALIDATION_ERROR`. The values sent are never repeated in the messages.
4. **Snapshot → instance.** `instance_from_request/3` (`schedule_snapshot.pl`):
   - checks the required parts and versions (`planOrigin` with a timezone, `kitchenConfiguration`, `operationalResources`, `activeRuleVersion.sizeRules`, `queue.groups`, `queue.pizzas`, `meta.snapshotId`, `kitchenConfiguration.id`, `resourceConfigVersion`, `activeRuleVersion.version`);
   - converts the times to integer seconds from `planOrigin` (confirmation rounded down and possibly negative; release rounded up and at least 0);
   - calculates the durations of each pizza from the rule of its size and its components (`rule_for_size/3`, `recipe_from_components/2`, `pizza_durations/4`);
   - applies the availability overrides to the employees and ovens (see the [README](./README.md#resource-availability));
   - sorts the pizzas by `acceptanceSeq` and rejects a repeated one.
   Every problem is collected and reported together: 422 `AI_INVALID_DATA`, `kind: "snapshot"`. The instance is then validated by `validate_instance/1` (for example no available employee, an empty group, a release before the confirmation): 422, `kind: "instance"`. Problems keep their structure as `{ code, arguments }`.
5. **Algorithm run.** `baseline` decodes the acceptance order once (`decode_closing_gaps/4`: the decoder and then the [Readiness-Gap Post-Optimization](./readiness-gap.md)). `exhaustive` runs `exhaustive_best/3` with the time limit and decodes the best sequence; a search that evaluated nothing in time answers 422 `AI_SEARCH_BUDGET_EXHAUSTED`. `constructive`, `insertion-local-search` and `best-of-both` run through `run_heuristic/3` ([Heuristic Interface](./heuristic-interface.md)).
6. **Check and result.** `check_schedule/3` verifies the schedule independently of the decoder. A rejected schedule is an internal error (500), never a plan. `schedule_metrics/3` and `result_dict/10` build the plan: versions, algorithm (with its restriction and, except for `baseline`, the search status), dispatch sequence, activities (with the `releaseOffset` of each pizza), tables, objective and diagnostics (availability notes and timeout as warnings).

## Diagram

```mermaid
---
title: "UC2 - Request a Schedule from the AI Service - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant client as AiServiceClient<br/>[Component: fetch]
    end
    box rgba(170,130,190,0.15) AI Scheduling Module [Container: SWI-Prolog]
        participant server as AI HTTP Server<br/>[Component: SWI-Prolog HTTP server]
        participant api as Schedule API<br/>[Component: Prolog module]
        participant plan as Schedule Plan<br/>[Component: Prolog rules]
        participant snap as Schedule Snapshot<br/>[Component: Prolog rules]
        participant model as Schedule Model<br/>[Component: Prolog rules]
        participant gap as Readiness Gap<br/>[Component: Prolog rules]
        participant search as Exhaustive Search<br/>[Component: Prolog rules]
        participant heuristic as Heuristic Interface<br/>[Component: Prolog rules]
    end

    client->>server: POST /service/schedule { request, snapshot }, X-Api-Key
    activate server
    server->>server: route_method/2, service_key_ok/1
    alt Wrong method / missing or wrong key
      server-->>client: 405 METHOD_NOT_ALLOWED / 401 SERVICE_UNAUTHORIZED
    else Key accepted
      server->>server: read_body/2, schedule_label/2
      server->>api: schedule_response(Input, Status, Body)
      activate api
      api->>api: shape_details/2 (request and snapshot are objects)
      alt Invalid shape
        api-->>server: 400 VALIDATION_ERROR
      else Valid shape
        api->>plan: plan_schedule(Input, Result)
        activate plan
        plan->>plan: algorithm_request/3 (name, parameters, defaults)
        plan->>snap: instance_from_request(Body, Instance, Info)
        activate snap
        snap->>model: rule_for_size/3, recipe_from_components/2, pizza_durations/4
        activate model
        model-->>snap: Durations or schedule_error(...)
        deactivate model
        snap->>snap: times in seconds, availability overrides, acceptance order, versions
        snap->>model: validate_instance/1
        activate model
        model-->>snap: ok or schedule_error(invalid_instance(Problems))
        deactivate model
        snap-->>plan: Instance and Info, or schedule_error(invalid_snapshot(Problems))
        deactivate snap
        alt baseline
          plan->>gap: decode_closing_gaps(Prepared, Groups, AcceptanceOrder, Schedule)
          activate gap
          gap->>model: decode_prepared/3
          model-->>gap: Schedule of the decoder
          gap-->>plan: Schedule
          deactivate gap
        else exhaustive
          plan->>search: exhaustive_best(Instance, Result, [time_limit(L)])
          activate search
          search-->>plan: complete / timed_out with best or bestEvaluated, evaluated, theoretical
          deactivate search
          plan->>gap: decode_closing_gaps(Prepared, Groups, BestSequence, Schedule)
          activate gap
          gap->>model: decode_prepared/3
          model-->>gap: Schedule of the decoder
          gap-->>plan: Schedule
          deactivate gap
        else constructive / insertion-local-search / best-of-both
          plan->>heuristic: run_heuristic(Heuristic, Problem, Solution)
          activate heuristic
          heuristic-->>plan: solution(Sequence, Schedule, Search)
          deactivate heuristic
        end
        plan->>model: check_schedule/3, schedule_metrics/3
        activate model
        model-->>plan: [] and metrics (or problems → internal error)
        deactivate model
        plan-->>api: Result, or schedule_error(Error)
        deactivate plan
        alt Plan
          api-->>server: 200 plan
        else invalid_algorithm
          api-->>server: 400 VALIDATION_ERROR (details[{ field, type, message }])
        else invalid_snapshot / invalid_instance
          api-->>server: 422 AI_INVALID_DATA { kind, problems[{ code, arguments }] }
        else search_budget_exhausted
          api-->>server: 422 AI_SEARCH_BUDGET_EXHAUSTED { timeLimitSeconds }
        end
      end
      deactivate api
      server-->>client: Status and JSON body (500 INTERNAL_ERROR on an unexpected error)
    end
    deactivate server

    Note over server,search: The snapshot is a Prolog term: no fact is asserted, nothing is written.
```

See the [README](./README.md) for the notation key and the element catalogue.
