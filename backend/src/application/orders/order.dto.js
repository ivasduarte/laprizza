/** API views of an order (BCK12). Never include contacts or dietary profiles. */

const workItemView = (w) => ({
  id: w.id,
  itemIndex: w.itemIndex,
  unitIndex: w.unitIndex,
  acceptanceSeq: w.acceptanceSeq,
  status: w.status,
});

export function toOrderDto(order) {
  return {
    id: String(order._id),
    status: order.status,
    // The accepted client submission is the confirmation: there is no staff confirmation step.
    submission: { status: 'ACCEPTED', submittedAt: order.confirmedAt },
    confirmedAt: order.confirmedAt,
    owner: { type: order.owner.type },
    deliveryType: order.deliveryType,
    deliveryMarker: order.deliveryMarker?.code ?? null,
    group: order.group,
    items: order.items,
    total: order.total,
    currency: order.currency ?? 'EUR',
    pizzas: (order.workItems ?? []).map(workItemView),
  };
}

/**
 * State of the marker assignment of an order (BCK12/BCK18): still assigned while `releasedAt` is
 * null, released when the order completed. Null for an order without a marker (non-table).
 */
const markerAssignmentView = (marker) =>
  marker
    ? { code: marker.code, assignedAt: marker.assignedAt, releasedAt: marker.releasedAt ?? null }
    : null;

/** One row of the preparation feed: the pizza, its order references and its recipe snapshot. */
export function toQueueItemDto(row, roleByTypeId = new Map()) {
  const { workItem, item } = row;
  return {
    workItemId: workItem.id,
    acceptanceSeq: workItem.acceptanceSeq,
    enqueuedAt: workItem.enqueuedAt,
    status: workItem.status,
    order: {
      id: String(row._id),
      confirmedAt: row.confirmedAt,
      deliveryType: row.deliveryType,
      deliveryMarker: row.deliveryMarker?.code ?? null,
      markerAssignment: markerAssignmentView(row.deliveryMarker),
    },
    group: row.group,
    item: {
      index: workItem.itemIndex,
      unitIndex: workItem.unitIndex,
      kind: item.kind,
      pizza: item.pizza,
      size: item.size,
      components: item.components.map(({ price: _price, ...component }) => ({
        ...component,
        role: roleByTypeId.get(String(component.typeId)) ?? null,
      })),
      allergens: item.allergens,
    },
  };
}
