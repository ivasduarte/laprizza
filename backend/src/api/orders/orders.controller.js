export async function menu(_req, res, next, orderService) {
  try {
    res.json(await orderService.menu());
  } catch (err) {
    next(err);
  }
}

export async function quote(req, res, next, orderService) {
  try {
    res.json(await orderService.quote(req.orderCommand));
  } catch (err) {
    next(err);
  }
}

/** 201 for a new order; 200 when the same submission is retried (same order, same time). */
export async function submit(req, res, next, orderService) {
  try {
    const result = await orderService.submit(req.principal, req.orderCommand, req.submissionKey);
    const body = { order: result.order };
    if (result.guestToken) body.guestToken = result.guestToken;
    if (result.created) res.location(`${req.baseUrl}/${result.order.id}`);
    res.status(result.created ? 201 : 200).json(body);
  } catch (err) {
    next(err);
  }
}

export async function listMine(req, res, next, orderService) {
  try {
    res.json(await orderService.listMine(req.principal));
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next, orderService) {
  try {
    res.json(await orderService.list(req.orderFilters));
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next, orderService) {
  try {
    res.json(await orderService.getOrder(req.principal, req.params.id, req.get('X-Order-Token')));
  } catch (err) {
    next(err);
  }
}

export async function listQueue(req, res, next, pizzaQueueService) {
  try {
    res.json(await pizzaQueueService.list(req.queueFilters));
  } catch (err) {
    next(err);
  }
}
