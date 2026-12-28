import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { AppError } from '../../src/application/app-error.js';
import { createPreparationExecutionService } from '../../src/application/preparation-execution/preparation-execution.service.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const COMPONENTS = [{ id: 'dough', stockUnits: 2 }];
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 3,
  operationalResources: ['emp-1', 'emp-2'].map((id) => ({
    id,
    type: 'ASSEMBLY_EMPLOYEE',
    capacity: 1,
  })),
};
const activePlan = {
  id: 'plan-1',
  status: 'SAVED', // the control document decides, not this field
  planVersion: 7,
  planOrigin: NOW,
  input: { snapshot: { kitchenConfiguration: kitchen, queue: { pizzas: [{ id: 'p1' }] } } },
  result: {
    activities: [{ pizzaId: 'p1', assembly: { employeeId: 'emp-1', startOffset: 0 } }],
  },
};
const command = { workItemId: 'p1', employeeId: 'emp-1', userId: 'user-1', idempotencyKey: 'k1' };

const queuedOrder = () => ({
  _id: 'order-1',
  status: 'CONFIRMED',
  items: [{ components: [{ id: 'other', stockUnits: 9 }] }, { components: COMPONENTS }],
  workItems: [{ id: 'p1', itemIndex: 1, status: 'QUEUED' }],
});
const startedOrder = (execution, request) => ({
  ...queuedOrder(),
  status: 'IN_PREPARATION',
  workItems: [
    {
      id: 'p1',
      itemIndex: 1,
      status: 'IN_PROGRESS',
      execution: { ...execution, ...(request ? { request } : {}) },
    },
  ],
});

/** Service over one stored order in memory; every dependency is a mock. */
function setup(overrides = {}) {
  const state = { order: queuedOrder(), nextId: 1 };
  const deps = {
    loadKitchenConfiguration: mock.fn(async () => kitchen),
    startToleranceSeconds: 60,
    orderRepository: {
      newId: () => `exec-${state.nextId++}`,
      findByWorkItemId: mock.fn(async () => state.order),
      listOrdersWithQueuedPizzas: mock.fn(async () => [
        { pizzas: [{ id: 'p1', status: 'QUEUED' }] },
      ]),
      findOpenAssemblyId: mock.fn(async () => null),
      startWorkItem: mock.fn(async ({ execution, request }) => {
        if (state.order.workItems[0].status !== 'QUEUED') return null;
        state.order = startedOrder(execution, request);
        return state.order;
      }),
    },
    planRepository: { findPlanById: mock.fn(async () => activePlan) },
    controlRepository: { findControl: mock.fn(async () => ({ activePlanId: 'plan-1' })) },
    deductPizzaStock: mock.fn(async () => {}),
    restorePizzaStock: mock.fn(async () => {}),
    assemblyEmployeeService: {
      reserve: mock.fn(async () => ({ reservationId: 'r1' })),
      cancel: mock.fn(async () => {}),
    },
    wait: mock.fn(async () => {}),
    clock: { now: () => NOW },
    logger: { error: mock.fn() },
    ...overrides,
  };
  return { state, deps, service: createPreparationExecutionService(deps) };
}
const calls = (fn) => fn.mock.callCount();

function assertNothingChanged({ deps }) {
  assert.equal(calls(deps.assemblyEmployeeService.reserve), 0);
  assert.equal(calls(deps.deductPizzaStock), 0);
  assert.equal(calls(deps.orderRepository.startWorkItem), 0);
}

describe('BCK16 start execution service', () => {
  it('stores the start with the server time, the user and the Active plan version', async () => {
    const { deps, service } = setup();

    const result = await service.startExecution({
      ...command,
      startedAt: new Date(0),
      startedBy: 'someone-else',
      planVersion: 99,
    });

    assert.deepEqual(result, {
      created: true,
      execution: {
        id: 'exec-1',
        workItemId: 'p1',
        planVersion: 7,
        startedAt: NOW,
        startedBy: 'user-1',
        employeeId: 'emp-1',
        departures: [],
        reason: null,
      },
    });
    assert.deepEqual(deps.planRepository.findPlanById.mock.calls[0].arguments, ['plan-1']);
    assert.deepEqual(deps.deductPizzaStock.mock.calls[0].arguments, [COMPONENTS]);
    assert.equal(calls(deps.restorePizzaStock), 0);
    assert.equal(deps.orderRepository.startWorkItem.mock.calls[0].arguments[0].request.key, 'k1');
  });

  it('returns the same execution to a retry, without deducting again', async () => {
    const { deps, service } = setup();
    const first = await service.startExecution(command);
    const retry = await service.startExecution(command);

    assert.deepEqual(retry, { created: false, execution: first.execution });
    assert.equal(calls(deps.deductPizzaStock), 1);
    assert.equal(calls(deps.orderRepository.startWorkItem), 1);
  });

  it('refuses the same key for another user or another request', async () => {
    const { deps, service } = setup();
    await service.startExecution(command);
    for (const change of [{ userId: 'user-2' }, { employeeId: 'emp-2' }, { reason: 'Late' }]) {
      await assert.rejects(service.startExecution({ ...command, ...change }), {
        status: 409,
        code: 'IDEMPOTENCY_KEY_REUSED',
      });
    }
    assert.equal(calls(deps.deductPizzaStock), 1);
  });

  it('refuses a started pizza with another key, or without one', async () => {
    const { deps, service } = setup();
    await service.startExecution(command);
    for (const idempotencyKey of ['k2', null]) {
      await assert.rejects(service.startExecution({ ...command, idempotencyKey }), {
        status: 409,
        code: 'PIZZA_NOT_QUEUED',
      });
    }
    assert.equal(calls(deps.deductPizzaStock), 1);
  });

  it('refuses without an Active plan, changing nothing', async () => {
    for (const overrides of [
      { controlRepository: { findControl: async () => ({ activePlanId: null }) } },
      { planRepository: { findPlanById: async () => null } },
    ]) {
      const context = setup(overrides);
      await assert.rejects(context.service.startExecution(command), {
        status: 409,
        code: 'NO_ACTIVE_PLAN',
      });
      assertNothingChanged(context);
    }
  });

  it('refuses an unknown pizza, changing nothing', async () => {
    const context = setup();
    context.state.order = null;
    await assert.rejects(context.service.startExecution(command), {
      status: 404,
      code: 'PIZZA_NOT_FOUND',
    });
    assertNothingChanged(context);
  });

  it('lists the departures when the reason is missing, changing nothing', async () => {
    const context = setup();
    await assert.rejects(context.service.startExecution({ ...command, employeeId: 'emp-2' }), {
      status: 422,
      code: 'DEPARTURE_REASON_REQUIRED',
      details: { departures: ['DIFFERENT_EMPLOYEE'] },
    });
    assertNothingChanged(context);
  });

  it('accepts a deviation up to the configured tolerance', async () => {
    const at = (seconds) => ({ now: () => new Date(NOW.getTime() + seconds * 1000) });
    const onTime = await setup({ clock: at(60) }).service.startExecution(command);
    assert.deepEqual(onTime.execution.departures, []);
    await assert.rejects(setup({ clock: at(61) }).service.startExecution(command), {
      code: 'DEPARTURE_REASON_REQUIRED',
      details: { departures: ['OUTSIDE_TIME_TOLERANCE'] },
    });
  });

  it('does not store a start without stock', async () => {
    const refusal = new AppError('Short.', 409, { productId: 'dough' }, 'STOCK_INSUFFICIENT');
    const { deps, service } = setup({
      deductPizzaStock: async () => {
        throw refusal;
      },
    });
    await assert.rejects(service.startExecution(command), refusal);
    assert.equal(calls(deps.orderRepository.startWorkItem), 0);
    assert.equal(calls(deps.restorePizzaStock), 0);
  });

  it('answers with the concurrent start of the same request when the stock ran out', async () => {
    const context = setup({
      deductPizzaStock: async () => {
        const { requestHash } = context.hash;
        context.state.order = startedOrder(
          { id: 'winner', startedBy: 'user-1' },
          { key: 'k1', requestHash },
        );
        throw new AppError('Short.', 409, null, 'STOCK_INSUFFICIENT');
      },
    });
    context.hash = await hashOf(command);
    const result = await context.service.startExecution(command);
    assert.equal(result.created, false);
    assert.equal(result.execution.id, 'winner');
  });

  it('gives the stock back and returns the winner when a retry was stored first', async () => {
    const context = setup();
    const request = await hashOf(command);
    context.deps.orderRepository.startWorkItem.mock.mockImplementation(async () => {
      context.state.order = startedOrder({ id: 'winner', startedBy: 'user-1' }, request);
      return null;
    });
    const result = await context.service.startExecution(command);
    assert.deepEqual([result.created, result.execution.id], [false, 'winner']);
    assert.deepEqual(context.deps.restorePizzaStock.mock.calls[0].arguments, [COMPONENTS]);
  });

  it('gives the stock back and refuses when another request started the pizza first', async () => {
    const context = setup();
    context.deps.orderRepository.startWorkItem.mock.mockImplementation(async () => {
      context.state.order = startedOrder({ id: 'winner', startedBy: 'user-2' });
      return null;
    });
    await assert.rejects(context.service.startExecution(command), { code: 'PIZZA_NOT_QUEUED' });
    assert.equal(calls(context.deps.restorePizzaStock), 1);
  });

  it('gives the stock back when the write failed and was not applied', async () => {
    const { deps, service } = setup();
    deps.orderRepository.startWorkItem.mock.mockImplementation(async () => {
      throw new Error('Database offline');
    });
    await assert.rejects(service.startExecution(command), /offline/);
    assert.equal(calls(deps.restorePizzaStock), 1);
  });

  it('keeps the stock deducted when the write was applied but its answer was lost', async () => {
    const { state, deps, service } = setup();
    deps.orderRepository.startWorkItem.mock.mockImplementation(async ({ execution, request }) => {
      state.order = startedOrder(execution, request);
      throw new Error('Connection lost');
    });
    const result = await service.startExecution(command);
    assert.equal(result.created, true);
    assert.equal(calls(deps.restorePizzaStock), 0);
  });

  it('logs the stock to check when it cannot tell whether the start was stored', async () => {
    const { deps, service } = setup();
    deps.orderRepository.startWorkItem.mock.mockImplementation(async () => {
      deps.orderRepository.findByWorkItemId.mock.mockImplementation(async () => {
        throw new Error('Still offline');
      });
      throw new Error('Connection lost');
    });
    await assert.rejects(service.startExecution(command), /Connection lost/);
    assert.equal(calls(deps.restorePizzaStock), 0);
    assert.match(deps.logger.error.mock.calls[0].arguments[0], /p1.*"dough","stockUnits":2/s);
  });
});

const busyWith = (workItemId) =>
  new AppError('Busy.', 409, { employeeId: 'emp-1', workItemId }, 'EMPLOYEE_BUSY');

describe('BCK17 one open assembly per employee', () => {
  it('reserves the employee before the stock and keeps them after the start', async () => {
    const { deps, service } = setup();
    deps.deductPizzaStock.mock.mockImplementation(async () => {
      assert.equal(calls(deps.assemblyEmployeeService.reserve), 1);
    });
    await service.startExecution(command);
    assert.deepEqual(deps.orderRepository.findOpenAssemblyId.mock.calls[0].arguments, ['emp-1']);
    assert.deepEqual(deps.assemblyEmployeeService.reserve.mock.calls[0].arguments, [
      'emp-1',
      { executionId: 'exec-1', workItemId: 'p1' },
    ]);
    assert.equal(calls(deps.assemblyEmployeeService.cancel), 0);
  });

  it('refuses an employee with an open assembly before asking for a reason', async () => {
    const context = setup();
    context.deps.orderRepository.findOpenAssemblyId.mock.mockImplementation(async () => 'p9');
    await assert.rejects(context.service.startExecution({ ...command, employeeId: 'emp-2' }), {
      status: 409,
      code: 'EMPLOYEE_BUSY',
      details: { employeeId: 'emp-2', workItemId: 'p9' },
    });
    assertNothingChanged(context);
  });

  it('refuses when a simultaneous start of another pizza got the employee', async () => {
    const { deps, service } = setup();
    const busy = busyWith('p9');
    deps.assemblyEmployeeService.reserve.mock.mockImplementation(async () => {
      throw busy;
    });
    await assert.rejects(service.startExecution(command), busy);
    assert.equal(calls(deps.wait), 0);
    assert.equal(calls(deps.deductPizzaStock), 0);
  });

  it('answers a simultaneous retry with the start that got the employee', async () => {
    const request = await hashOf(command);
    const winner = startedOrder({ id: 'winner', startedBy: 'user-1' }, request);

    const waiting = setup();
    waiting.deps.assemblyEmployeeService.reserve.mock.mockImplementation(async () => {
      throw busyWith('p1');
    });
    waiting.deps.wait.mock.mockImplementation(async () => {
      if (calls(waiting.deps.wait) === 2) waiting.state.order = winner;
    });
    const late = setup();
    late.deps.orderRepository.findOpenAssemblyId.mock.mockImplementation(async () => {
      late.state.order = winner;
      return 'p1';
    });

    for (const { deps, service } of [waiting, late]) {
      const result = await service.startExecution(command);
      assert.deepEqual([result.created, result.execution.id], [false, 'winner']);
      assert.equal(calls(deps.deductPizzaStock), 0);
    }
  });

  it('starts the pizza when the simultaneous request that held the employee failed', async () => {
    const { deps, service } = setup();
    deps.assemblyEmployeeService.reserve.mock.mockImplementation(async () => {
      if (calls(deps.wait) === 0) throw busyWith('p1');
      return { reservationId: 'r2' };
    });
    assert.equal((await service.startExecution(command)).created, true);
  });

  it('gives up when the simultaneous request of the same pizza does not end', async () => {
    const { deps, service } = setup();
    deps.assemblyEmployeeService.reserve.mock.mockImplementation(async () => {
      throw busyWith('p1');
    });
    await assert.rejects(service.startExecution(command), { code: 'EMPLOYEE_BUSY' });
    assert.equal(calls(deps.wait), 10);
  });

  it('frees the employee whenever the start is not stored', async () => {
    const failures = {
      'no stock': (deps) =>
        deps.deductPizzaStock.mock.mockImplementation(async () => {
          throw new AppError('Short.', 409, null, 'STOCK_INSUFFICIENT');
        }),
      'stock unavailable': (deps) =>
        deps.deductPizzaStock.mock.mockImplementation(async () => {
          throw new Error('Database offline');
        }),
      'another request was first': (deps) =>
        deps.orderRepository.startWorkItem.mock.mockImplementation(async () => null),
      'write not applied': (deps) =>
        deps.orderRepository.startWorkItem.mock.mockImplementation(async () => {
          throw new Error('Database offline');
        }),
    };
    for (const [name, fail] of Object.entries(failures)) {
      const { deps, service } = setup();
      fail(deps);
      await assert.rejects(service.startExecution(command), undefined, name);
      assert.deepEqual(
        deps.assemblyEmployeeService.cancel.mock.calls.map((call) => call.arguments),
        [['emp-1', { reservationId: 'r1' }]],
        name,
      );
    }
  });

  it('keeps the employee reserved when it cannot tell whether the start was stored', async () => {
    const { deps, service } = setup();
    deps.orderRepository.startWorkItem.mock.mockImplementation(async () => {
      deps.orderRepository.findByWorkItemId.mock.mockImplementation(async () => {
        throw new Error('Still offline');
      });
      throw new Error('Connection lost');
    });
    await assert.rejects(service.startExecution(command), /Connection lost/);
    assert.equal(calls(deps.assemblyEmployeeService.cancel), 0);
  });
});

/** The request {key, requestHash} the service stores for a command. */
async function hashOf(input) {
  const { deps, service } = setup();
  await service.startExecution(input);
  return deps.orderRepository.startWorkItem.mock.calls[0].arguments[0].request;
}
