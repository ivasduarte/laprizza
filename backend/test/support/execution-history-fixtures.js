/** BCK18 fixtures: one table order in the kitchen, with its pizzas in any state. */
export const ORIGIN = new Date('2026-12-27T12:00:00.000Z');
export const at = (seconds) => new Date(ORIGIN.getTime() + seconds * 1000);

export const ORDER_ID = '6750a1b2c3d4e5f6a7b8c901';
export const pizzaId = (n) => `${ORDER_ID}-1-${n}`;
export const executionId = (n) => `6750a1b2c3d4e5f6a7b8c95${n}`;

export const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 1,
  operationalResources: [
    { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
    { id: 'emp-2', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
    { id: 'oven-1', type: 'OVEN', capacity: 2 },
  ],
};

/** Assembly 0-55 s by emp-1 and cooking 55-135 s in oven-1, slot 1, for every pizza. */
export const plan = (planVersion = 7) => ({
  planVersion,
  planOrigin: ORIGIN,
  input: { snapshot: { kitchenConfiguration: kitchen } },
  result: {
    activities: [1, 2, 3].map((n) => ({
      pizzaId: pizzaId(n),
      assembly: { employeeId: 'emp-1', startOffset: 0, endOffset: 55 },
      cooking: { ovenId: 'oven-1', slot: 1, startOffset: 55, endOffset: 135 },
    })),
  },
});

const differences = (endDelaySeconds, plannedDurationSeconds, actualDurationSeconds) => ({
  startDelaySeconds: 0,
  endDelaySeconds,
  plannedDurationSeconds,
  actualDurationSeconds,
  resources: [],
});

/** Execution of the pizza `n`: assembly 0-55 s, cooking 55-140 s (5 s late). */
export function executionOf(n, progress = 'COOKED') {
  const execution = {
    id: executionId(n),
    planVersion: 7,
    startedAt: at(0),
    startedBy: 'user-1',
    employeeId: 'emp-1',
    departures: [],
    reason: null,
    request: { key: `start-${n}`, requestHash: 'h' },
  };
  if (progress === 'ASSEMBLING') return execution;
  execution.assembly = {
    endedAt: at(55),
    endedBy: 'user-1',
    planVersion: 7,
    differences: differences(0, 55, 55),
  };
  if (progress === 'ASSEMBLED') return execution;
  const cooked = progress !== 'COOKING';
  execution.cooking = {
    ovenId: 'oven-1',
    slot: 1,
    startedAt: at(55),
    startedBy: 'user-1',
    endedAt: cooked ? at(140) : null,
    endedBy: cooked ? 'user-1' : null,
    planVersion: 7,
    differences: cooked ? differences(5, 80, 85) : differences(null, 80, null),
  };
  if (progress === 'COMPLETED') {
    execution.completion = {
      completedAt: at(150),
      completedBy: 'user-1',
      request: { key: `complete-${n}`, requestHash: 'h' },
    };
  }
  return execution;
}

/**
 * @param {string[]} progress - Of each pizza: QUEUED, ASSEMBLING, ASSEMBLED, COOKING, COOKED or
 *   COMPLETED.
 */
export function orderWith(progress, overrides = {}) {
  const ready = progress.every((p) => p === 'COMPLETED');
  return {
    _id: ORDER_ID,
    owner: { type: 'ACCOUNT', userId: 'customer-1' },
    submissionKey: 's1',
    requestHash: 'h1',
    status: ready ? 'READY' : 'IN_PREPARATION',
    confirmedAt: at(-60),
    deliveryType: 'TABLE',
    deliveryMarker: { code: 'M07', assignedAt: at(-60), releasedAt: ready ? at(150) : null },
    group: { kind: 'ORDER', id: ORDER_ID },
    items: [
      {
        index: 0,
        kind: 'PREDEFINED',
        quantity: progress.length,
        pizza: { productId: 'x', name: 'Margherita' },
        size: { id: 'm', name: 'Medium' },
        components: [],
        allergens: [],
        unitPrice: 9,
        lineTotal: 9 * progress.length,
      },
    ],
    total: 9 * progress.length,
    workItems: progress.map((state, i) => ({
      id: pizzaId(i + 1),
      itemIndex: 0,
      unitIndex: i + 1,
      acceptanceSeq: i + 1,
      enqueuedAt: at(-60),
      status: ['QUEUED', 'COMPLETED'].includes(state) ? state : 'IN_PROGRESS',
      ...(state === 'QUEUED' ? {} : { execution: executionOf(i + 1, state) }),
    })),
    ...overrides,
  };
}
