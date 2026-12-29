# WEB11 - Demonstration Scenarios

The five scenarios of WEB11, in the browser, with the real back end and AI service.

## Preparation

1. Start the back end (`npm run dev:flows`), the AI service (`ai-scheduling/start-server.sh`) and the Web Application (`npm run dev`). The database needs `npm run migrate:up`, `npm run seed:ai01-demo -- --confirm` and `npm run seed:dev-users -- --confirm`.
2. Prepare the data, in `backend`:

   ```bash
   npx httpyac send --all -o short test-flows/planning-viewer-test-flow.http
   ```

3. Log in as `manager@laprizza.pt`.

The flow creates and activates a kitchen with a complete assembly line, two employees and two ovens, submits the orders of three tables and generates two plans: an **old** one, calculated before oven 2 got a second slot, and the **current** one, which is the most recent of the list.

Each run adds three orders to the queue, and the plan includes every pending order. Use a new database for the presentation: with the orders left by the other test flows the plan lasts more than an hour and the three tables come last. If one of those orders has a pizza already started in another kitchen, the viewer also blocks the plan, because this kitchen does not have that employee.

Use the pizzas and sizes of the AI01 seed (S and M), also for the special pizza. The doughs of the menu seed (`npm run seed:menu`) use 1, 2 and 3 dough units in the small, medium and family sizes, with 50 units in stock of each dough (set again whenever the seed runs). To plan those pizzas the active kitchen needs timing rules for the sizes of that seed (without them the orders are left out of the plan, with a warning). A proposed plan can only be confirmed for 90 seconds after its data was read; later it still plays, with a warning. Generate another one to demonstrate it without the warning.

## Scenarios

| #   | Scenario                         | Steps                                                                             | Expected result                                                                                                                                                                 |
| --- | -------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Regular plan with several tables | `/ai?tab=preparation`, "Generate plan", then "View this plan in the 3D kitchen"   | The tables, both totals in priority order and the activities. In the viewer, the crusts, arms and ovens follow the timeline                                                     |
| 2   | Parallel use of the ovens        | In the same plan choose 10× and watch the ovens and the timeline                  | Several oven slots cook at the same time, for the durations of the plan. A bake of 60 s takes 6 s. "Pause" and "Resume" keep the instant                                        |
| 3   | Special pizza                    | "Special pizza (simulation)", choose a pizza and a size, "Simulate special pizza" | Its position, oven and cooking time; bars marked "Special" and the badge "Simulation". "Leave the simulation" returns to the previous plan. No order, plan or stock was created |
| 4   | Plan of an old kitchen version   | Choose the old plan in "Preparation plan" (the one before the most recent)        | It plays with the resources and the layout it was calculated with (one slot in oven 2, and the oven and the line as they were) and warns that both changed. If that version did not exist, the plan would not be shown                 |
| 5   | Leaving and returning            | Go to another page and return                                                     | One scene and one playback, from the start of the plan                                                                                                                          |
| 6   | Incompatible plan | With an active plan, choose "Operational" and change the capacity of an oven in another tab | In about 10 seconds the recording is blocked, the reason is shown and "Generate a new plan" opens the plan form. It continues after the new plan is activated (with the API, until WEB09) |

Below 10 frames per second the playback is slower than the speed shown. On a slow computer choose the quality "Normal" in the viewer.

## Automatic verification

| Scenario | Mocked API, in the browser (`npm run test:e2e`)                      | Real API (`planning-viewer-test-flow.http`) |
| -------- | -------------------------------------------------------------------- | ------------------------------------------- |
| 1        | `multi-table plan`                                                   | Sections 2 and 4                            |
| 2        | `multi-table plan`; speed in `visualization3d-ai-plan-speed.test.js` | Step 4.3                                    |
| 3        | `special pizza`                                                      | Sections 5 and 6                            |
| 4        | `old plan` (three tests)                                             | Section 3, steps 4.5 and 4.6                |
| 5        | `leaving and returning`                                              | -                                           |
| 6        | `web10-incompatible-plan.spec.js` | `planning-viewer-incompatible-plan-test-flow.http` |
