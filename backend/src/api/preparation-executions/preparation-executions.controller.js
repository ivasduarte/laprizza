const toExecutionDto = (execution) => ({
  id: execution.id,
  workItemId: execution.workItemId,
  planVersion: execution.planVersion,
  startedAt: execution.startedAt,
  startedBy: execution.startedBy,
  employeeId: execution.employeeId,
  departures: execution.departures,
  reason: execution.reason ?? null,
});

/** 201 for a new execution; 200 with the same execution when the request is retried. */
export async function start(req, res, next, service) {
  try {
    const { created, execution } = await service.startExecution({
      workItemId: req.params.workItemId,
      employeeId: req.executionStart.employeeId,
      reason: req.executionStart.reason,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.status(created ? 201 : 200).json(toExecutionDto(execution));
  } catch (err) {
    next(err);
  }
}
