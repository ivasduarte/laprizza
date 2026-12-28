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

/** Explicit fields: a field added to the service result is never exposed by accident. */
const toActivityDto = (activity) => ({
  operationId: activity.operationId,
  stage: activity.stage,
  status: activity.status,
  resource: activity.resource,
  startedAt: activity.startedAt,
  startedBy: activity.startedBy,
  endedAt: activity.endedAt,
  endedBy: activity.endedBy,
  planVersion: activity.planVersion,
  differences: activity.differences,
});

const toProgressDto = (execution) => ({
  id: execution.id,
  workItemId: execution.workItemId,
  planVersion: execution.planVersion,
  activities: execution.activities.map(toActivityDto),
  completedAt: execution.completedAt,
});

/** 201 for a new execution; 200 with the same execution when the request is retried. */
export async function start(req, res, next, service) {
  try {
    const { created, execution } = await service.startExecution({
      workItemId: req.params.workItemId,
      employeeId: req.command.employeeId,
      reason: req.command.reason,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.status(created ? 201 : 200).json(toExecutionDto(execution));
  } catch (err) {
    next(err);
  }
}

/**
 * Handler of one progress event (BCK17): 200 with the current execution, also for a retry. The
 * time and the user are never read from the body.
 * @param {(input: object) => Promise<{execution: object}>} recordEvent
 */
export const progressHandler = (recordEvent) => async (req, res, next) => {
  try {
    const { execution } = await recordEvent({
      ...req.command,
      workItemId: req.params.workItemId,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.status(200).json(toProgressDto(execution));
  } catch (err) {
    next(err);
  }
};

export async function findExecution(req, res, next, service) {
  try {
    res.status(200).json(toProgressDto(await service.findExecution(req.params.workItemId)));
  } catch (err) {
    next(err);
  }
}
