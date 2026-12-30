#!/bin/sh
# Runs the knowledge base tests (needs SWI-Prolog >= 9).
# Each file runs in its own process, so their helpers and HTTP handlers do not clash.
cd "$(dirname "$0")" || exit 1
status=0
for file in test/kb.plt test/kb_ai01.plt test/bom.plt test/requirements.plt test/service.plt test/server.plt test/schedule_model.plt test/schedule_snapshot.plt test/schedule_plan.plt test/schedule_api.plt test/schedule_service.plt test/schedule_scenarios.plt test/schedule_validator.plt test/readiness_gap.plt test/exhaustive.plt test/schedule_heuristic.plt test/constructive.plt test/insertion.plt test/best_of_both.plt test/heuristics.plt test/benchmark_instances.plt test/benchmark_datasets.plt test/heuristic_comparison.plt test/scalability.plt test/ai12_plots.plt test/ai12_benchmark.plt; do
  echo "== $file"
  swipl -q -g "(run_tests -> halt(0) ; halt(1))" "$file" || status=1
done
exit $status
