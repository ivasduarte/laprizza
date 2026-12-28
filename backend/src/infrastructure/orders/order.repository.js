import mongoose from 'mongoose';
import Order from './order.model.js';
import { OrderStatus, WorkItemStatus } from '../../domain/orders/order.domain.js';
import {
  orderStatusAfterStart,
  STARTABLE_ORDER_STATUSES,
} from '../../domain/preparation-execution/preparation-execution.domain.js';

const MAX_LISTED = 100;
const MAX_QUEUE = 500;
export const MAX_PENDING_ORDERS = 200;
const UNFINISHED_STATUSES = [WorkItemStatus.QUEUED, WorkItemStatus.IN_PROGRESS];

/** One queue row: the work item with its order references and its item snapshot. */
const WORK_ITEM_ROW = {
  $project: {
    _id: 1,
    confirmedAt: 1,
    deliveryType: 1,
    deliveryMarker: 1,
    group: 1,
    workItem: '$workItems',
    item: { $arrayElemAt: ['$items', '$workItems.itemIndex'] },
  },
};

export function newId() {
  return new mongoose.Types.ObjectId().toString();
}

/** Duplicate key on the given field (E11000), e.g. a concurrent retry of the same submission. */
export function isDuplicateKey(err, field) {
  return err?.code === 11000 && Object.keys(err.keyPattern ?? err.keyValue ?? {}).includes(field);
}

export async function create(data) {
  return (await Order.create(data)).toObject();
}

export async function findBySubmissionKey(submissionKey) {
  return Order.findOne({ submissionKey }).lean();
}

export async function findById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Order.findById(id).lean();
}

/** Orders of one account, most recent first. */
export async function listByOwner(userId) {
  return Order.find({ 'owner.type': 'ACCOUNT', 'owner.userId': String(userId) })
    .sort({ confirmedAt: -1 })
    .limit(MAX_LISTED)
    .lean();
}

/** Internal order view: optional status and marker filters, most recent first. */
export async function list({ status, marker } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (marker) filter['deliveryMarker.code'] = marker;
  return Order.find(filter).sort({ confirmedAt: -1 }).limit(MAX_LISTED).lean();
}

/**
 * Pizza work items with the given statuses, by acceptance sequence, each with its order
 * references and its item snapshot. Read-only: polling never changes the queue.
 */
export async function listWorkItems({ statuses }) {
  return Order.aggregate([
    { $match: { 'workItems.status': { $in: statuses } } },
    { $unwind: '$workItems' },
    { $match: { 'workItems.status': { $in: statuses } } },
    { $sort: { 'workItems.acceptanceSeq': 1 } },
    { $limit: MAX_QUEUE },
    WORK_ITEM_ROW,
  ]);
}

/**
 * Every work item, of any status, of the orders that still have a QUEUED or IN_PROGRESS pizza
 * (AI07 planning). BCK16: an order whose last pizzas are in progress still counts, because they
 * occupy resources and a new plan must include them.
 * The limit counts orders, not rows: an order is never cut in half, and the completed history of
 * other orders never takes the place of pending work. Oldest pending order first (smallest
 * acceptance sequence); `truncated` says that more pending orders exist than were returned.
 * @param {{maxOrders?: number}} [options]
 * @returns {Promise<{rows: object[], truncated: boolean, maxOrders: number}>}
 */
export async function listWorkItemsOfPendingOrders({ maxOrders = MAX_PENDING_ORDERS } = {}) {
  const pending = await Order.aggregate([
    { $match: { 'workItems.status': { $in: UNFINISHED_STATUSES } } },
    { $project: { firstSeq: { $min: '$workItems.acceptanceSeq' } } },
    { $sort: { firstSeq: 1, _id: 1 } },
    { $limit: maxOrders + 1 },
  ]);
  const truncated = pending.length > maxOrders;
  const ids = pending.slice(0, maxOrders).map((o) => o._id);
  if (ids.length === 0) return { rows: [], truncated: false, maxOrders };
  const rows = await Order.aggregate([
    { $match: { _id: { $in: ids } } },
    { $unwind: '$workItems' },
    { $sort: { 'workItems.acceptanceSeq': 1 } },
    WORK_ITEM_ROW,
  ]);
  return { rows, truncated, maxOrders };
}

/**
 * Orders with QUEUED pizzas, with the state of each pizza (BCK14 alert). No customer data.
 * @returns {Promise<{id: string, confirmedAt: Date, deliveryMarker: string|null,
 *   pizzas: {id: string, status: string, acceptanceSeq: number}[]}[]>}
 */
export async function listOrdersWithQueuedPizzas() {
  const orders = await Order.find(
    { 'workItems.status': WorkItemStatus.QUEUED, status: { $ne: OrderStatus.CANCELLED } },
    {
      confirmedAt: 1,
      'deliveryMarker.code': 1,
      'workItems.id': 1,
      'workItems.status': 1,
      'workItems.acceptanceSeq': 1,
    },
  ).lean();
  return orders.map((order) => ({
    id: String(order._id),
    confirmedAt: order.confirmedAt,
    deliveryMarker: order.deliveryMarker?.code ?? null,
    pizzas: order.workItems,
  }));
}

/**
 * The current state of every pizza of the given orders (BCK14 checks it before an activation).
 * @param {string[]} orderIds
 * @returns {Promise<{id: string, status: string, orderStatus: string}[]>}
 */
export async function listWorkItemStates(orderIds) {
  const ids = orderIds.filter((id) => mongoose.isValidObjectId(id));
  if (ids.length === 0) return [];
  const orders = await Order.find(
    { _id: { $in: ids } },
    { status: 1, 'workItems.id': 1, 'workItems.status': 1 },
  ).lean();
  return orders.flatMap((order) =>
    order.workItems.map(({ id, status }) => ({ id, status, orderStatus: order.status })),
  );
}

/**
 * BCK16: stores the execution, the IN_PROGRESS pizza and the order status in one conditional
 * write (ADR-0064). The filter repeats the rules that a concurrent request can invalidate, so
 * only one of several simultaneous starts of the same pizza matches. The stock must already be
 * deducted: `stockDeducted` is set in the same write.
 * @param {{order: object, execution: object, request?: {key: string, requestHash: string}|null}}
 *   start - The order as read, the record of createExecution and its Idempotency-Key.
 * @returns {Promise<object|null>} The updated order, or null when nothing was written because
 *   the pizza is no longer QUEUED or the order can no longer start.
 */
export async function startWorkItem({ order, execution, request = null }, { model = Order } = {}) {
  const { workItemId, ...record } = execution;
  return model
    .findOneAndUpdate(
      {
        _id: order._id,
        status: { $in: STARTABLE_ORDER_STATUSES },
        workItems: {
          $elemMatch: {
            id: workItemId,
            status: WorkItemStatus.QUEUED,
            stockDeducted: { $ne: true },
          },
        },
      },
      {
        $set: {
          status: orderStatusAfterStart(order, workItemId),
          'workItems.$.status': WorkItemStatus.IN_PROGRESS,
          'workItems.$.stockDeducted': true,
          'workItems.$.execution': request ? { ...record, request } : record,
        },
      },
      { returnDocument: 'after' },
    )
    .lean();
}

/**
 * BCK17: stores one progress event in one conditional write (ADR-0065). It changes only the
 * execution: never the pizza status, the order status nor the stock.
 * @param {{workItemId: string, executionId: string}} target
 * @param {object} expected - State the execution must still have, by path inside it.
 * @param {object} changes - New values, by path inside the execution.
 * @returns {Promise<object|null>} The updated order, or null when nothing was written because
 *   the execution is another one or is no longer in the expected state.
 */
async function writeProgress({ workItemId, executionId }, expected, changes, model) {
  const inExecution = (prefix, values) =>
    Object.fromEntries(
      Object.entries(values).map(([path, value]) => [`${prefix}execution.${path}`, value]),
    );
  return model
    .findOneAndUpdate(
      {
        workItems: {
          $elemMatch: {
            id: workItemId,
            status: WorkItemStatus.IN_PROGRESS,
            ...inExecution('', { id: executionId, ...expected }),
          },
        },
      },
      { $set: inExecution('workItems.$.', changes) },
      { returnDocument: 'after' },
    )
    .lean();
}

/**
 * BCK17: stores the end of the assembly, if it is still open.
 * @param {{workItemId: string, executionId: string, record: object,
 *   request?: {key: string, requestHash: string}|null}} event - `record` of endAssembly.
 * @returns {Promise<object|null>} See writeProgress.
 */
export async function storeAssemblyEnd(
  { record, request = null, ...target },
  { model = Order } = {},
) {
  return writeProgress(
    target,
    { 'assembly.endedAt': null },
    { assembly: request ? { ...record, endRequest: request } : record },
    model,
  );
}

/**
 * BCK17: stores the start of the cooking, if the assembly has ended and no cooking exists.
 * @param {object} event - As in storeAssemblyEnd, with the `record` of startCooking.
 * @returns {Promise<object|null>} See writeProgress.
 */
export async function storeCookingStart(
  { record, request = null, ...target },
  { model = Order } = {},
) {
  return writeProgress(
    target,
    { 'assembly.endedAt': { $ne: null }, cooking: null },
    { cooking: request ? { ...record, startRequest: request } : record },
    model,
  );
}

/**
 * BCK17: stores the end of the cooking, if it is open. Only the end is written, so the start
 * and its Idempotency-Key stay as they were stored.
 * @param {object} event - As in storeAssemblyEnd, with the `record` of endCooking.
 * @returns {Promise<object|null>} See writeProgress.
 */
export async function storeCookingEnd(
  { record, request = null, ...target },
  { model = Order } = {},
) {
  const { endedAt, endedBy, differences } = record;
  return writeProgress(
    target,
    { 'cooking.startedAt': { $ne: null }, 'cooking.endedAt': null },
    {
      'cooking.endedAt': endedAt,
      'cooking.endedBy': endedBy,
      'cooking.differences': differences,
      ...(request ? { 'cooking.endRequest': request } : {}),
    },
    model,
  );
}

const withoutEventRequests = ({ startRequest: _start, endRequest: _end, ...record }) => record;

/** The start and progress of an execution, without Idempotency-Keys nor the BCK18 records. */
const withoutRequests = ({
  request: _request,
  completion: _completion,
  corrections: _corrections,
  assembly,
  cooking,
  ...record
}) => ({
  ...record,
  ...(assembly ? { assembly: withoutEventRequests(assembly) } : {}),
  ...(cooking ? { cooking: withoutEventRequests(cooking) } : {}),
});

/** BCK16: the order that contains the given pizza, or null. */
export async function findByWorkItemId(workItemId, { model = Order } = {}) {
  return model.findOne({ 'workItems.id': String(workItemId) }).lean();
}

/**
 * BCK17: the pizza that the employee is still assembling, or null. The orders are the truth: they
 * also have the assemblies started before the employees were reserved (ADR-0067).
 * @param {string} employeeId
 * @returns {Promise<string|null>} Pizza id.
 */
export async function findOpenAssemblyId(employeeId, { model = Order } = {}) {
  const order = await model
    .findOne(
      {
        workItems: {
          $elemMatch: {
            status: WorkItemStatus.IN_PROGRESS,
            'execution.employeeId': String(employeeId),
            'execution.assembly.endedAt': null,
          },
        },
      },
      { 'workItems.$': 1 },
    )
    .lean();
  return order?.workItems[0].id ?? null;
}

/**
 * BCK16: the executions of the given pizzas, with the progress recorded so far (BCK17). Pizzas
 * that have not started, or that started without a record, are left out.
 * @param {string[]} workItemIds
 * @returns {Promise<Map<string, object>>} Execution by pizza id.
 */
export async function findExecutionsByWorkItemIds(workItemIds, { model = Order } = {}) {
  if (workItemIds.length === 0) return new Map();
  const orders = await model
    .find({ 'workItems.id': { $in: workItemIds } }, { 'workItems.id': 1, 'workItems.execution': 1 })
    .lean();
  const wanted = new Set(workItemIds);
  return new Map(
    orders
      .flatMap((order) => order.workItems)
      .filter(({ id, execution }) => wanted.has(id) && execution)
      .map(({ id, execution }) => [id, { ...withoutRequests(execution), workItemId: id }]),
  );
}

/**
 * BCK18: stores the completion of a pizza, the derived order status and, with the last pizza, the
 * release of the delivery marker, in one conditional write. The filter repeats what `orderStatus`
 * was derived from: whether another pizza of the order is unfinished. Of two last pizzas completed
 * at the same time, the second one matches nothing and must be decided again.
 * @param {{order: object, workItemId: string, executionId: string, orderStatus: string,
 *   record: {completedAt: Date, completedBy: string},
 *   request?: {key: string, requestHash: string}|null}} completion - `orderStatus` and `record`
 *   of completePizza.
 * @returns {Promise<object|null>} The updated order, or null when nothing was written.
 */
export async function storeCompletion(
  { order, workItemId, executionId, orderStatus, record, request = null },
  { model = Order } = {},
) {
  const ready = orderStatus === OrderStatus.READY;
  const anotherUnfinished = {
    $elemMatch: { id: { $ne: workItemId }, status: { $ne: WorkItemStatus.COMPLETED } },
  };
  return model
    .findOneAndUpdate(
      {
        _id: order._id,
        status: OrderStatus.IN_PREPARATION,
        $and: [
          {
            workItems: {
              $elemMatch: {
                id: workItemId,
                status: WorkItemStatus.IN_PROGRESS,
                'execution.id': executionId,
                'execution.cooking.endedAt': { $ne: null },
              },
            },
          },
          { workItems: ready ? { $not: anotherUnfinished } : anotherUnfinished },
        ],
      },
      {
        $set: {
          status: orderStatus,
          'workItems.$[pizza].status': WorkItemStatus.COMPLETED,
          'workItems.$[pizza].execution.completion': request ? { ...record, request } : record,
          ...(ready && order.deliveryMarker
            ? { 'deliveryMarker.releasedAt': record.completedAt }
            : {}),
        },
      },
      { arrayFilters: [{ 'pizza.id': workItemId }], returnDocument: 'after' },
    )
    .lean();
}

/**
 * BCK18: stores the corrected values and appends the correction, in one conditional write.
 * `revision` is the number of corrections the author has seen: a newer one makes it stale.
 * @param {{workItemId: string, executionId: string, revision: number, values: object,
 *   correction: object}} input - `values` of correctExecution, by path inside the execution.
 * @returns {Promise<object|null>} The updated order, or null when nothing was written.
 */
export async function storeCorrection(
  { workItemId, executionId, revision, values, correction },
  { model = Order } = {},
) {
  return model
    .findOneAndUpdate(
      {
        workItems: {
          $elemMatch: {
            id: workItemId,
            status: WorkItemStatus.COMPLETED,
            'execution.id': executionId,
            [`execution.corrections.${revision}`]: { $exists: false },
          },
        },
      },
      {
        $set: Object.fromEntries(
          Object.entries(values).map(([path, value]) => [`workItems.$.execution.${path}`, value]),
        ),
        $push: { 'workItems.$.execution.corrections': correction },
      },
      { returnDocument: 'after' },
    )
    .lean();
}

/** BCK18: the order that contains the given execution, or null. */
export async function findByExecutionId(executionId, { model = Order } = {}) {
  return model.findOne({ 'workItems.execution.id': String(executionId) }).lean();
}

/** Conditions of a history search over one work item; `at` places them inside the document. */
function executionCriteria({ from, to, resourceId, status }, at) {
  return {
    [at('execution.startedAt')]: {
      $ne: null,
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lt: to } : {}),
    },
    ...(status ? { [at('status')]: status } : {}),
    ...(resourceId
      ? {
          $or: [
            { [at('execution.employeeId')]: resourceId },
            { [at('execution.cooking.ovenId')]: resourceId },
          ],
        }
      : {}),
  };
}

/**
 * BCK18: started pizzas, the most recently started first. Read only.
 * @param {{from?: Date, to?: Date, orderId?: string, resourceId?: string, status?: string,
 *   skip: number, limit: number}} search - The period is [from, to) over the start of the pizza;
 *   the resource is an assembly employee or an oven.
 * @returns {Promise<{total: number, rows: {order: object, workItemId: string}[]}>}
 */
export async function searchExecutions(
  { skip, limit, orderId, ...filters },
  { model = Order } = {},
) {
  const [{ total, page }] = await model.aggregate([
    {
      $match: {
        // An aggregation does not cast the ids.
        ...(orderId ? { _id: new mongoose.Types.ObjectId(orderId) } : {}),
        workItems: { $elemMatch: executionCriteria(filters, (path) => path) },
      },
    },
    { $unwind: '$workItems' },
    { $match: executionCriteria(filters, (path) => `workItems.${path}`) },
    { $project: { workItemId: '$workItems.id', startedAt: '$workItems.execution.startedAt' } },
    { $sort: { startedAt: -1, workItemId: 1 } },
    { $facet: { total: [{ $count: 'count' }], page: [{ $skip: skip }, { $limit: limit }] } },
  ]);
  const orders = await model.find({ _id: { $in: page.map(({ _id }) => _id) } }).lean();
  const byId = new Map(orders.map((order) => [String(order._id), order]));
  return {
    total: total[0]?.count ?? 0,
    rows: page.map(({ _id, workItemId }) => ({ order: byId.get(String(_id)), workItemId })),
  };
}
