import { createHash } from 'node:crypto';
import { AppError } from '../app-error.js';
import { Permission, hasPermission } from '../../domain/auth/permissions.domain.js';
import {
  ItemKind,
  buildOrderLines,
  createConfirmedOrder,
} from '../../domain/orders/order.domain.js';
import { OrderValidationError } from '../../domain/orders/order-errors.js';
import { buildOrderMenu } from '../../domain/orders/order-menu.domain.js';
import { toOrderDto } from './order.dto.js';

export const QUEUE_COUNTER = 'pizzaQueue';

/**
 * A marker reservation without its order after this long was abandoned (the process stopped
 * between the reservation and the order insert) and may be taken by another submission.
 */
export const ABANDONED_RESERVATION_MS = 60_000;

export const OrderApiErrorCode = Object.freeze({
  MARKER_IN_USE: 'ORDER_MARKER_IN_USE',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  NOT_FOUND: 'ORDER_NOT_FOUND',
});

const notFound = () => new AppError('Order not found.', 404, null, OrderApiErrorCode.NOT_FOUND);

function toValidationError(err) {
  if (!(err instanceof OrderValidationError)) return err;
  const details = err.violations.map((v) => ({ field: v.field, type: v.code, message: v.message }));
  return new AppError('Validation failed.', 400, details, 'VALIDATION_ERROR');
}

/** JSON with sorted keys, so the same command always gives the same hash. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export const hashCommand = (command) =>
  createHash('sha256').update(canonical(command)).digest('hex');

/** References the catalogue must provide for a command. */
function referencesOf(command) {
  const items = Array.isArray(command.items) ? command.items : [];
  return {
    pizzaProductIds: items.map((i) => i.pizzaProductId).filter(Boolean),
    sizeIds: items.map((i) => i.sizeId).filter(Boolean),
    componentIds: items
      .filter((i) => i.kind === ItemKind.PERSONALIZED && Array.isArray(i.componentIds))
      .flatMap((i) => i.componentIds),
  };
}

/**
 * BCK12 application service: quote, client submission (the confirmation) and order access.
 * No transactions: the critical steps are single-document atomic writes (marker reservation,
 * counter block, order insert) with compensation when a later step fails.
 *
 * @param {{
 *   orderRepository: object, markerRepository: object, counterRepository: object,
 *   catalogueRepository: {loadCatalogue: Function, loadMenuCatalogue: Function},
 *   guestTokens: {issue: Function, verify: Function},
 *   clock?: {now: () => Date},
 * }} deps
 */
export function createOrderService({
  orderRepository,
  markerRepository,
  counterRepository,
  catalogueRepository,
  guestTokens,
  clock = { now: () => new Date() },
}) {
  async function buildLines(command, options) {
    const catalogue = await catalogueRepository.loadCatalogue(referencesOf(command));
    try {
      return buildOrderLines(command, catalogue, options);
    } catch (err) {
      throw toValidationError(err);
    }
  }

  const response = (order, created) => ({
    created,
    order: toOrderDto(order),
    ...(order.owner.type === 'GUEST' ? { guestToken: guestTokens.issue(order) } : {}),
  });

  function sameOwner(order, principal) {
    if (order.owner.type === 'GUEST') return principal.guest === true;
    return !principal.guest && String(order.owner.userId) === String(principal.userId);
  }

  /** A retry of an accepted submission: same order, same confirmation time. */
  function replay(order, principal, requestHash) {
    if (!sameOwner(order, principal) || order.requestHash !== requestHash) {
      throw new AppError(
        'This Idempotency-Key was already used for a different order submission.',
        409,
        null,
        OrderApiErrorCode.IDEMPOTENCY_KEY_REUSED,
      );
    }
    return response(order, false);
  }

  function markerInUse(code) {
    return new AppError(
      `Delivery marker ${code} is in use by another order.`,
      409,
      [{ field: 'delivery.marker', type: 'markerInUse', message: 'Marker in use.' }],
      OrderApiErrorCode.MARKER_IN_USE,
    );
  }

  /** @returns {Promise<string>} the order id bound to the reservation. */
  async function reserveMarker(code, reservation) {
    const reserved = await markerRepository.reserve(code, reservation);
    if (reserved) return reserved.active.orderId;

    const current = (await markerRepository.findByCode(code))?.active;
    const holder = current ? await orderRepository.findById(current.orderId) : null;
    // BCK18: the order is the truth. One that released its marker no longer holds it, even when
    // the marker document was not updated (the process stopped between the two writes).
    const free = holder
      ? Boolean(holder.deliveryMarker?.releasedAt)
      : current &&
        reservation.reservedAt - new Date(current.reservedAt) > ABANDONED_RESERVATION_MS;
    if (free) {
      const taken = await markerRepository.takeOver(code, current, reservation);
      if (taken) return taken.active.orderId;
    }
    throw markerInUse(code);
  }

  async function quote(command) {
    const lines = await buildLines(command, { requireDelivery: false });
    return {
      items: lines.items,
      total: lines.total,
      currency: 'EUR',
      quotedAt: clock.now(),
    };
  }

  /**
   * Client submission = confirmation. Idempotent by `submissionKey`: a retry returns the same
   * order (created: false) and never resets its confirmation time nor reserves a second marker.
   *
   * @param {{guest: boolean, userId?: string}} principal
   * @param {object} command - validated body (delivery, items).
   * @param {string} submissionKey - client Idempotency-Key.
   */
  async function submit(principal, command, submissionKey) {
    const requestHash = hashCommand(command);
    const previous = await orderRepository.findBySubmissionKey(submissionKey);
    if (previous) return replay(previous, principal, requestHash);

    const lines = await buildLines(command, { requireDelivery: true });
    const confirmedAt = clock.now();
    const marker = lines.delivery.marker;

    let orderId = orderRepository.newId();
    if (marker) {
      orderId = await reserveMarker(marker, { orderId, submissionKey, reservedAt: confirmedAt });
    }

    try {
      const firstAcceptanceSeq = await counterRepository.nextBlock(QUEUE_COUNTER, lines.pizzaCount);
      const order = createConfirmedOrder({
        id: orderId,
        owner: principal.guest
          ? { type: 'GUEST', userId: null }
          : { type: 'ACCOUNT', userId: String(principal.userId) },
        submissionKey,
        requestHash,
        lines,
        confirmedAt,
        firstAcceptanceSeq,
      });
      return response(await orderRepository.create(order), true);
    } catch (err) {
      if (orderRepository.isDuplicateKey(err, 'submissionKey')) {
        // A concurrent retry of the same submission stored it first.
        const winner = await orderRepository.findBySubmissionKey(submissionKey);
        if (winner) return replay(winner, principal, requestHash);
      }
      if (marker) await markerRepository.release(marker, orderId).catch(() => {});
      throw err;
    }
  }

  /**
   * Staff (orders:read) see any order; an account sees its own; a guest needs the order token.
   * Anything else is answered as "not found", so guessed ids reveal nothing.
   */
  async function getOrder(principal, id, guestToken) {
    const order = await orderRepository.findById(id);
    if (!order) throw notFound();
    const allowed =
      hasPermission(principal.permissions, Permission.ORDERS_READ) ||
      (order.owner.type === 'ACCOUNT' && !principal.guest && sameOwner(order, principal)) ||
      (order.owner.type === 'GUEST' && guestTokens.verify(order, guestToken));
    if (!allowed) throw notFound();
    return toOrderDto(order);
  }

  async function listMine(principal) {
    return (await orderRepository.listByOwner(principal.userId)).map(toOrderDto);
  }

  async function list(filters = {}) {
    return (await orderRepository.list(filters)).map(toOrderDto);
  }

  /** WEB08: orderable pizzas and components for a client building an order. */
  async function menu() {
    return buildOrderMenu(await catalogueRepository.loadMenuCatalogue());
  }

  return { quote, submit, getOrder, listMine, list, menu };
}
