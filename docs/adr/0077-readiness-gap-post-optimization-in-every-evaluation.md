# Readiness-Gap Post-Optimization in Every Evaluation

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-30

Technical Story: [AI12] Scheduling Heuristics, task AI12.15

## Context and Problem Statement

The objective is the total table waiting and then the total readiness gap. The shared decoder ([ADR-0068](./0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md)) starts every cooking as early as possible, so some gaps exist only because no pizza ever waits on purpose. Where should a cooking be delayed, so that the gap is smaller and the methods can still be compared?

## Decision Drivers

- The total waiting comes first and must never get worse.
- The ready times of the accepted orders (AI08) must be kept.
- No heuristic may look better than a complete exhaustive search.
- The exhaustive search evaluates N! sequences, so the step must be cheap.

## Considered Options

- After the decoder, in the evaluation of every sequence
- Only on the final plan of each method
- Inside the decoder, while it places each pizza

## Decision Outcome

Chosen option: "After the decoder, in the evaluation of every sequence".

- **One module** (`readiness_gap.pl`), used by the baseline, the exhaustive search and the heuristics. It receives a finished schedule and only moves cookings later.
- **Fixed:** assemblies, slots, order in each slot and last ready time of each table.
- **Skipped** when the waiting of the sequence is already worse than the best one, because the step cannot change it.
- **AI10** keeps measuring the enumeration without the step (`close_gaps(false)`), so its published results are still valid.

The rule and the diagrams are in [Readiness-Gap Post-Optimization](../flows/ai-preparation-scheduling/readiness-gap.md).

### Positive Consequences

- The mean gap of the best enumerated sequence went from 61.7 s to 31.9 s in the 23 small datasets, with the same waiting.
- The best sequence is chosen with the final gaps, so the reference of the heuristics is right.
- The contract of the plan did not change.

### Negative Consequences

- The evaluation of a sequence takes longer when the step is not skipped.
- A plan has less free time in the ovens before some cookings, so a delay in the kitchen can reach the table sooner.
- When replanning, a new pizza can take the slot and open the gap again.

## Pros and Cons of the Options

### After the decoder, in the evaluation of every sequence

- Good, because every method is compared with the same rules.
- Good, because the decoder and its tests did not change.
- Bad, because the step runs many times.

### Only on the final plan

- Good, because it runs once and costs almost nothing.
- Bad, because the search chooses with gaps that are not the final ones, so the "best" sequence may not be the best after the step.

### Inside the decoder

- Good, because there would be only one step.
- Bad, because the last ready time of a table is not known while its first pizzas are placed.
- Bad, because a delay chosen too early can move other tables and make the waiting worse.
