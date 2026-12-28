import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { createExecutionHistoryService } from '../../src/application/preparation-execution/execution-history.service.js';
import {
  at,
  executionId,
  ORDER_ID,
  orderWith,
  pizzaId,
  plan,
} from '../support/execution-history-fixtures.js';

/** Service over one order in memory, with the conditional writes of the repository. */
function setup(progress) {
  const state = { order: orderWith(progress), now: at(150) };
  const replace = (workItemId, change) => {
    state.order = {
      ...state.order,
      workItems: state.order.workItems.map((w) => (w.id === workItemId ? change(w) : w)),
    };
  };
  const deps = {
    orderRepository: {
      findByWorkItemId: mock.fn(async (id) =>
        state.order.workItems.some((w) => w.id === id) ? state.order : null,
      ),
      findByExecutionId: mock.fn(async (id) =>
        state.order.workItems.some((w) => w.execution?.id === id) ? state.order : null,
      ),
      storeCompletion: mock.fn(async ({ workItemId, orderStatus, record, request }) => {
        const others = state.order.workItems.filter((w) => w.id !== workItemId);
        const last = others.every((w) => w.status === 'COMPLETED');
        const target = state.order.workItems.find((w) => w.id === workItemId);
        if (target.status !== 'IN_PROGRESS' || last !== (orderStatus === 'READY')) return null;
        replace(workItemId, (w) => ({
          ...w,
          status: 'COMPLETED',
          execution: { ...w.execution, completion: { ...record, request } },
        }));
        const { deliveryMarker } = state.order;
        state.order = {
          ...state.order,
          status: orderStatus,
          deliveryMarker:
            last && deliveryMarker
              ? { ...deliveryMarker, releasedAt: record.completedAt }
              : deliveryMarker,
        };
        return state.order;
      }),
      storeCorrection: mock.fn(async ({ workItemId, revision, correction }) => {
        const { execution } = state.order.workItems.find((w) => w.id === workItemId);
        const corrections = execution.corrections ?? [];
        if (corrections.length > revision) return null;
        replace(workItemId, (w) => ({
          ...w,
          execution: { ...w.execution, corrections: [...corrections, correction] },
        }));
        return state.order;
      }),
      searchExecutions: mock.fn(async () => ({
        total: 7,
        rows: [{ order: state.order, workItemId: pizzaId(1) }],
      })),
    },
    planRepository: { findPlanByVersion: mock.fn(async (version) => plan(version)) },
    markerRepository: { release: mock.fn(async () => true) },
    clock: { now: () => state.now },
    logger: { error: mock.fn() },
  };
  return { state, deps, service: createExecutionHistoryService(deps) };
}
const calls = (fn) => fn.mock.callCount();
const completion = (n = 1, overrides) => ({
  workItemId: pizzaId(n),
  executionId: executionId(n),
  userId: 'user-2',
  idempotencyKey: `c${n}`,
  ...overrides,
});
const correction = (overrides) => ({
  executionId: executionId(1),
  revision: 0,
  reason: 'Recorded late',
  cooking: { endedAt: at(135) },
  userId: 'manager-1',
  idempotencyKey: 'k1',
  ...overrides,
});

describe('BCK18 completion service', () => {
  it('distinguishes pizza-ready from order-ready and keeps the marker until the last pizza', async () => {
    const { deps, service } = setup(['COOKED', 'COOKED']);
    const first = await service.completePizza(completion(1));
    assert.deepEqual(first.readiness, { pizzaReady: true, orderReady: false, orderServed: false });
    assert.deepEqual(
      [first.item.status, first.order.status, first.order.readyAt],
      ['IN_PREPARATION', 'IN_PREPARATION', null],
    );
    assert.equal(first.order.markerAssignment.releasedAt, null);
    assert.equal(calls(deps.markerRepository.release), 0);

    const last = await service.completePizza(completion(2));
    assert.deepEqual(last.readiness, { pizzaReady: true, orderReady: true, orderServed: false });
    assert.deepEqual([last.item.status, last.order.status], ['READY', 'READY']);
    assert.deepEqual(last.order.markerAssignment, {
      code: 'M07',
      assignedAt: at(-60),
      releasedAt: at(150),
    });
    assert.deepEqual(deps.markerRepository.release.mock.calls[0].arguments, ['M07', ORDER_ID]);
  });

  it('answers without the data of the history, also in a refusal', async () => {
    const { service } = setup(['COOKED']);
    const historyOnly = /corrections|revision|waitingSeconds|queuedSeconds|departure/i;
    assert.doesNotMatch(JSON.stringify(await service.completePizza(completion())), historyOnly);
    await assert.rejects(service.completePizza(completion(1, { idempotencyKey: 'x' })), (err) => {
      assert.equal(err.details.execution.id, executionId(1));
      assert.doesNotMatch(JSON.stringify(err.details), historyOnly);
      return true;
    });
  });

  it('takes the time from the clock and the user from the session', async () => {
    const { service } = setup(['COOKED']);
    const result = await service.completePizza(completion(1, { completedAt: at(1) }));
    assert.deepEqual([result.completedAt, result.completedBy], [at(150), 'user-2']);
  });

  it('returns the same result to a retry, stores nothing and frees the marker again', async () => {
    const { state, deps, service } = setup(['COOKED']);
    const first = await service.completePizza(completion());
    state.now = at(999);
    assert.deepEqual(await service.completePizza(completion()), first);
    assert.equal(calls(deps.orderRepository.storeCompletion), 1);
    assert.equal(calls(deps.markerRepository.release), 2);
  });

  it('refuses a key used by another user or another event, and a second completion', async () => {
    const { service } = setup(['COOKED']);
    await assert.rejects(service.completePizza(completion(1, { idempotencyKey: 'start-1' })), {
      status: 409,
      code: 'IDEMPOTENCY_KEY_REUSED',
    });
    await service.completePizza(completion());
    await assert.rejects(service.completePizza(completion(1, { userId: 'user-9' })), {
      code: 'IDEMPOTENCY_KEY_REUSED',
    });
    await assert.rejects(service.completePizza(completion(1, { idempotencyKey: 'other' })), {
      status: 409,
      code: 'PIZZA_ALREADY_COMPLETED',
    });
  });

  it('refuses unfinished work with the current execution and stores nothing', async () => {
    const { deps, service } = setup(['COOKING', 'QUEUED']);
    await assert.rejects(service.completePizza(completion(1)), (err) => {
      assert.deepEqual([err.status, err.code], [409, 'ACTIVITIES_NOT_FINISHED']);
      assert.deepEqual(err.details.pendingStages, ['COOKING']);
      assert.equal(err.details.execution.id, executionId(1));
      assert.doesNotMatch(JSON.stringify(err.details), /requestHash/);
      return true;
    });
    await assert.rejects(service.completePizza(completion(2)), {
      status: 409,
      code: 'PIZZA_NOT_STARTED',
      details: { execution: null },
    });
    await assert.rejects(service.completePizza(completion(1, { executionId: executionId(9) })), {
      status: 409,
      code: 'EXECUTION_MISMATCH',
    });
    await assert.rejects(service.completePizza(completion(1, { workItemId: 'x' })), {
      status: 404,
      code: 'PIZZA_NOT_FOUND',
    });
    assert.equal(calls(deps.orderRepository.storeCompletion), 0);
  });

  it('decides again when the other last pizza was completed between the read and the write', async () => {
    const { deps, service } = setup(['COOKED', 'COOKED']);
    const store = deps.orderRepository.storeCompletion;
    let raced = false;
    deps.orderRepository.storeCompletion = async (input) => {
      if (!raced) {
        raced = true;
        await service.completePizza(completion(2));
      }
      return store(input);
    };
    const racing = createExecutionHistoryService(deps);
    const result = await racing.completePizza(completion(1));
    assert.equal(result.order.status, 'READY');
    assert.deepEqual(result.order.markerAssignment.releasedAt, at(150));
  });

  it('gives up with EXECUTION_CHANGED when the state never settles', async () => {
    const { deps } = setup(['COOKED']);
    deps.orderRepository.storeCompletion = mock.fn(async () => null);
    const service = createExecutionHistoryService(deps);
    await assert.rejects(service.completePizza(completion()), { code: 'EXECUTION_CHANGED' });
    assert.equal(calls(deps.orderRepository.storeCompletion), 3);
  });

  it('completes the order even when the marker document cannot be freed now', async () => {
    const { deps, service } = setup(['COOKED']);
    deps.markerRepository.release.mock.mockImplementation(async () => {
      throw new Error('Database offline');
    });
    assert.equal((await service.completePizza(completion())).order.status, 'READY');
    assert.equal(calls(deps.logger.error), 1);
  });

  it('has no marker to release in an order without a table', async () => {
    const { state, deps, service } = setup(['COOKED']);
    state.order = { ...state.order, deliveryType: 'NON_TABLE', deliveryMarker: null };
    const result = await service.completePizza(completion());
    assert.deepEqual([result.order.status, result.order.markerAssignment], ['READY', null]);
    assert.equal(calls(deps.markerRepository.release), 0);
  });
});

describe('BCK18 history service', () => {
  it('shows waiting time, durations and differences from the plan, without private data', async () => {
    const { service } = setup(['COMPLETED', 'COOKING']);
    const entry = await service.findExecution(executionId(1));
    assert.deepEqual([entry.queuedSeconds, entry.waitingSeconds], [60, 200]);
    assert.deepEqual(
      entry.activities.map(({ differences: d }) => [d.actualDurationSeconds, d.endDelaySeconds]),
      [
        [55, 0],
        [85, 5],
      ],
    );
    assert.deepEqual([entry.item.pizza, entry.item.size], ['Margherita', 'Medium']);
    assert.doesNotMatch(JSON.stringify(entry), /customer-1|requestHash|submissionKey|"key"/);

    const open = await service.findExecution(executionId(2));
    assert.deepEqual(
      [open.status, open.waitingSeconds, open.completedAt],
      ['IN_PROGRESS', null, null],
    );
    await assert.rejects(service.findExecution(executionId(9)), {
      status: 404,
      code: 'EXECUTION_NOT_FOUND',
    });
  });

  it('gives the waiting time of the order when its last pizza is completed', async () => {
    const { service } = setup(['COMPLETED', 'COMPLETED']);
    const { order } = await service.findExecution(executionId(1));
    assert.deepEqual([order.readyAt, order.waitingSeconds], [at(150), 200]);
  });

  it('shows a served order apart from a ready one', async () => {
    const { state, service } = setup(['COMPLETED']);
    state.order = { ...state.order, status: 'SERVED' };
    const { readiness } = await service.findExecution(executionId(1));
    assert.deepEqual(readiness, { pizzaReady: true, orderReady: true, orderServed: true });
  });

  it('searches one page and passes the filters on', async () => {
    const { deps, service } = setup(['COOKED']);
    const page = await service.searchExecutions({ resourceId: 'emp-1', page: 3, pageSize: 2 });
    assert.deepEqual([page.page, page.pageSize, page.total, page.items.length], [3, 2, 7, 1]);
    assert.deepEqual(deps.orderRepository.searchExecutions.mock.calls[0].arguments, [
      { resourceId: 'emp-1', skip: 4, limit: 2 },
    ]);
  });
});

describe('BCK18 correction service', () => {
  it('records author, time, reason and old and new values, and changes no state', async () => {
    const { state, deps, service } = setup(['COMPLETED']);
    const entry = await service.correctExecution(correction());
    assert.equal(entry.revision, 1);
    assert.deepEqual(entry.corrections, [
      {
        correctedAt: at(150),
        correctedBy: 'manager-1',
        reason: 'Recorded late',
        changes: [{ field: 'cooking.endedAt', from: at(140), to: at(135) }],
      },
    ]);
    assert.deepEqual([state.order.status, entry.status], ['READY', 'COMPLETED']);
    assert.equal(calls(deps.markerRepository.release), 0);
  });

  it('records a retry once and refuses its key for another correction', async () => {
    const { deps, service } = setup(['COMPLETED']);
    const first = await service.correctExecution(correction());
    assert.deepEqual(await service.correctExecution(correction()), first);
    assert.equal(calls(deps.orderRepository.storeCorrection), 1);
    await assert.rejects(service.correctExecution(correction({ reason: 'Other' })), {
      code: 'IDEMPOTENCY_KEY_REUSED',
    });
  });

  it('refuses a correction over a revision the Manager has not seen', async () => {
    const { deps, service } = setup(['COMPLETED']);
    await service.correctExecution(correction());
    await assert.rejects(service.correctExecution(correction({ idempotencyKey: 'k2' })), (err) => {
      assert.deepEqual([err.status, err.code], [409, 'EXECUTION_CHANGED']);
      assert.equal(err.details.execution.revision, 1);
      return true;
    });
    assert.equal(calls(deps.orderRepository.storeCorrection), 1);
  });

  it('explains a write lost to a simultaneous correction, or returns the retry that won', async () => {
    for (const [winner, expected] of [
      [correction({ idempotencyKey: 'k2' }), 'EXECUTION_CHANGED'],
      [correction(), null],
    ]) {
      const { deps, service } = setup(['COMPLETED']);
      const store = deps.orderRepository.storeCorrection;
      deps.orderRepository.storeCorrection = async (input) => {
        deps.orderRepository.storeCorrection = store;
        await service.correctExecution(winner);
        return store(input);
      };
      const loser = service.correctExecution(correction());
      if (expected) await assert.rejects(loser, { code: expected });
      else assert.equal((await loser).revision, 1);
    }
  });

  it('refuses an open execution and an invalid correction, storing nothing', async () => {
    const open = setup(['COOKING']);
    await assert.rejects(open.service.correctExecution(correction()), {
      status: 409,
      code: 'PIZZA_NOT_COMPLETED',
    });
    const { deps, service } = setup(['COMPLETED']);
    for (const [change, status, code] of [
      [{ cooking: { endedAt: at(151) } }, 409, 'INVALID_CHRONOLOGY'],
      [{ cooking: { endedAt: at(140) } }, 422, 'CORRECTION_WITHOUT_CHANGES'],
      [{ cooking: { slot: 9 } }, 422, 'OVEN_SLOT_NOT_FOUND'],
    ]) {
      await assert.rejects(service.correctExecution(correction(change)), { status, code });
    }
    assert.equal(calls(deps.orderRepository.storeCorrection), 0);
  });
});
