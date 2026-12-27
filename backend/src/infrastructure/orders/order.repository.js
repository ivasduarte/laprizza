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

export async function existsById(id) {
  if (!mongoose.isValidObjectId(id)) return false;
  return (await Order.exists({ _id: id })) !== null;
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

/** BCK16: the order that contains the given pizza, or null. */
export async function findByWorkItemId(workItemId, { model = Order } = {}) {
  return model.findOne({ 'workItems.id': String(workItemId) }).lean();
}

/**
 * BCK16: the executions of the given pizzas. Pizzas that have not started, or that started
 * without a record, are left out.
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
      .map(({ id, execution: { request: _request, ...record } }) => [
        id,
        { ...record, workItemId: id },
      ]),
  );
}
