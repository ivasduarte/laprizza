/** The results are already explicit views (execution-history.dto.js). */
export async function search(req, res, next, service) {
  try {
    res.status(200).json(await service.searchExecutions(req.historyFilters));
  } catch (err) {
    next(err);
  }
}

export async function findById(req, res, next, service) {
  try {
    res.status(200).json(await service.findExecution(req.params.executionId));
  } catch (err) {
    next(err);
  }
}

/** The time and the user are never read from the body. */
export async function complete(req, res, next, service) {
  try {
    const execution = await service.completePizza({
      workItemId: req.params.workItemId,
      executionId: req.command.executionId,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.status(200).json(execution);
  } catch (err) {
    next(err);
  }
}

export async function correct(req, res, next, service) {
  try {
    const execution = await service.correctExecution({
      ...req.command,
      executionId: req.params.executionId,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.status(200).json(execution);
  } catch (err) {
    next(err);
  }
}
