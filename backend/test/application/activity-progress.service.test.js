import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { AppError } from '../../src/application/app-error.js';
import { createActivityProgressService } from '../../src/application/preparation-execution/activity-progress.service.js';

const ORIGIN = new Date('2026-12-27T12:00:00.000Z');
const at = (seconds) => new Date(ORIGIN.getTime() + seconds * 1000);
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 3,
  operationalResources: [
    { id: 'oven-1', type: 'OVEN', capacity: 2 },
    { id: 'oven-2', type: 'OVEN', capacity: 1 },
  ],
  resourceAvailabilityOverrides: [],
};
/** Assembly 0-55 s and cooking 55-135 s, moved by `shift` seconds. */
const plan = (planVersion, shift = 0, kitchenConfiguration = kitchen) => ({
  planVersion,
  planOrigin: ORIGIN,
  input: { snapshot: { kitchenConfiguration } },
  result: {
    activities: [
      {
        pizzaId: 'p1',
        assembly: { employeeId: 'emp-1', startOffset: shift, endOffset: 55 + shift },
        cooking: { ovenId: 'oven-1', slot: 1, startOffset: 55 + shift, endOffset: 135 + shift },
      },
    ],
  },
});
const SLOT = { kitchenConfigurationId: 'kitchen-1', ovenId: 'oven-1', slot: 1 };
const occupied = (workItemId) =>
  new AppError('In use.', 409, { ovenId: 'oven-1', slot: 1, workItemId }, 'OVEN_SLOT_OCCUPIED');

const input = (idempotencyKey, overrides) => ({
  workItemId: 'p1',
  executionId: 'exec-1',
  userId: 'user-2',
  idempotencyKey,
  ...overrides,
});
const cookingInput = (idempotencyKey, overrides) =>
  input(idempotencyKey, { ovenId: 'oven-1', slot: 1, ...overrides });

/** Service over one started pizza in memory; every dependency is a mock. */
function setup(overrides = {}) {
  const state = {
    now: at(55),
    activePlan: plan(7),
    plans: [plan(7)],
    kitchen,
    order: {
      workItems: [
        {
          id: 'p1',
          status: 'IN_PROGRESS',
          execution: {
            id: 'exec-1',
            planVersion: 7,
            startedAt: ORIGIN,
            startedBy: 'user-1',
            employeeId: 'emp-1',
            departures: [],
            reason: null,
            request: { key: 'start', requestHash: 'h0' },
          },
        },
      ],
    },
  };
  const execution = () => state.order.workItems[0].execution;
  const write = (allowed, changes) =>
    mock.fn(async ({ record, request }) => {
      if (!allowed(execution())) return null;
      const updated = { ...execution(), ...changes(record, request, execution()) };
      state.order = { workItems: [{ ...state.order.workItems[0], execution: updated }] };
      return state.order;
    });
  const deps = {
    loadKitchenConfiguration: mock.fn(async () => state.kitchen),
    orderRepository: {
      findByWorkItemId: mock.fn(async () => state.order),
      storeAssemblyEnd: write(
        ({ assembly }) => !assembly,
        (record, endRequest) => ({ assembly: { ...record, endRequest } }),
      ),
      storeCookingStart: write(
        ({ assembly, cooking }) => assembly && !cooking,
        (record, startRequest) => ({ cooking: { ...record, startRequest } }),
      ),
      storeCookingEnd: write(
        ({ cooking }) => cooking && !cooking.endedAt,
        ({ endedAt, endedBy, differences }, endRequest, { cooking }) => ({
          cooking: { ...cooking, endedAt, endedBy, differences, endRequest },
        }),
      ),
    },
    planRepository: {
      findPlanById: mock.fn(async () => state.activePlan),
      findPlanByVersion: mock.fn(
        async (version) => state.plans.find((p) => p.planVersion === version) ?? null,
      ),
    },
    controlRepository: { findControl: mock.fn(async () => ({ activePlanId: 'plan-7' })) },
    ovenSlotService: {
      reserve: mock.fn(async () => ({ reservationId: 'r1' })),
      cancel: mock.fn(async () => {}),
      release: mock.fn(async () => {}),
    },
    assemblyEmployeeService: { release: mock.fn(async () => {}) },
    clock: { now: () => state.now },
    logger: { error: mock.fn() },
    wait: mock.fn(async () => {}),
    ...overrides,
  };
  return { state, deps, execution, service: createActivityProgressService(deps) };
}
const calls = (fn) => fn.mock.callCount();
const argumentsOf = (fn, call = 0) => fn.mock.calls[call].arguments;

async function setupAssembled(overrides) {
  const context = setup(overrides);
  await context.service.endAssembly(input('a1'));
  return context;
}
async function setupCooking(overrides) {
  const context = await setupAssembled(overrides);
  await context.service.startCooking(cookingInput('c1'));
  context.state.now = at(135);
  return context;
}

describe('BCK17 activity progress service', () => {
  it('frees the employee once the end of the assembly is stored, and only then', async () => {
    const { state, deps, service } = setup();
    const { release } = deps.assemblyEmployeeService;
    deps.orderRepository.storeAssemblyEnd.mock.mockImplementationOnce(async () => {
      throw new Error('Database offline');
    });
    await assert.rejects(service.endAssembly(input('a1')), /offline/);
    assert.equal(calls(release), 0);

    await service.endAssembly(input('a1'));
    const [employeeId, { executionId }] = argumentsOf(release);
    assert.deepEqual([employeeId, executionId], ['emp-1', 'exec-1']);

    await service.startCooking(cookingInput('c1'));
    state.now = at(135);
    await service.endCooking(input('e1'));
    assert.equal(calls(release), 1);
  });

  it('records the three events with the server time and the authenticated user', async () => {
    const { state, deps, service } = setup();
    const forged = { endedAt: at(1), startedAt: at(1), endedBy: 'x', startedBy: 'x' };

    const assembled = await service.endAssembly(input('a1', forged));
    assert.equal(assembled.created, true);
    assert.deepEqual(Object.keys(assembled.execution), [
      'id',
      'workItemId',
      'planVersion',
      'activities',
      'completedAt',
    ]);
    const [assembly] = assembled.execution.activities;
    assert.deepEqual([assembly.endedAt, assembly.endedBy], [at(55), 'user-2']);

    const started = await service.startCooking(cookingInput('c1', forged));
    const open = started.execution.activities[1];
    assert.deepEqual([open.startedAt, open.startedBy], [at(55), 'user-2']);
    assert.deepEqual(argumentsOf(deps.ovenSlotService.reserve), [
      SLOT,
      { executionId: 'exec-1', workItemId: 'p1' },
    ]);
    assert.equal(calls(deps.ovenSlotService.release), 0);

    state.now = at(140);
    const ended = await service.endCooking(input('e1', { ...forged, userId: 'user-3' }));
    const cooking = ended.execution.activities[1];
    assert.deepEqual([cooking.endedAt, cooking.endedBy], [at(140), 'user-3']);
    const [slot, { executionId }] = argumentsOf(deps.ovenSlotService.release);
    assert.deepEqual([slot, executionId], [SLOT, 'exec-1']);
    assert.equal(calls(deps.ovenSlotService.cancel), 0);
  });

  it('returns the current execution to a retry of any event and records nothing', async () => {
    const { deps, service } = await setupCooking();
    const last = await service.endCooking(input('e1'));

    for (const retry of [
      () => service.endAssembly(input('a1')),
      () => service.startCooking(cookingInput('c1')),
      () => service.endCooking(input('e1')),
    ]) {
      assert.deepEqual(await retry(), { created: false, execution: last.execution });
    }
    const { storeAssemblyEnd, storeCookingStart, storeCookingEnd } = deps.orderRepository;
    assert.deepEqual([storeAssemblyEnd, storeCookingStart, storeCookingEnd].map(calls), [1, 1, 1]);
    assert.equal(calls(deps.ovenSlotService.reserve), 1);
    assert.equal(calls(deps.ovenSlotService.release), 1);
    assert.doesNotMatch(JSON.stringify(last), /requestHash|Request/);
  });

  it('refuses a key already used for another user, event, slot or start of the pizza', async () => {
    const { deps, service } = await setupCooking();
    for (const reuse of [
      () => service.endAssembly(input('a1', { userId: 'user-9' })),
      () => service.endCooking(input('a1')),
      () => service.startCooking(cookingInput('c1', { slot: 2 })),
      () => service.endCooking(input('start', { userId: 'user-1' })),
    ]) {
      await assert.rejects(reuse(), { status: 409, code: 'IDEMPOTENCY_KEY_REUSED' });
    }
    assert.equal(calls(deps.orderRepository.storeCookingEnd), 0);
  });

  it('refuses a stale event with the current state and without idempotency data', async () => {
    const { service } = await setupCooking();
    const refusals = [
      [() => service.endAssembly(input('a2')), 'ASSEMBLY_ALREADY_ENDED'],
      [() => service.startCooking(cookingInput(null)), 'COOKING_ALREADY_STARTED'],
    ];
    for (const [event, code] of refusals) {
      await assert.rejects(event(), (err) => {
        assert.deepEqual([err.status, err.code], [409, code]);
        assert.deepEqual(err.details.execution.activities[1].startedAt, at(55));
        assert.doesNotMatch(JSON.stringify(err.details), /requestHash|Request/);
        return true;
      });
    }
  });

  it('refuses an unknown pizza, one that has not started and another execution', async () => {
    const { state, deps, service } = setup();
    await assert.rejects(service.endAssembly(input('a1', { executionId: 'exec-9' })), {
      status: 409,
      code: 'EXECUTION_MISMATCH',
    });
    state.order = { workItems: [{ id: 'p1', status: 'QUEUED' }] };
    for (const event of ['endAssembly', 'startCooking', 'endCooking']) {
      await assert.rejects(service[event](cookingInput('a1')), {
        status: 409,
        code: 'PIZZA_NOT_STARTED',
        details: { execution: null },
      });
    }
    state.order = null;
    await assert.rejects(service.endAssembly(input('a1')), {
      status: 404,
      code: 'PIZZA_NOT_FOUND',
    });
    assert.equal(calls(deps.orderRepository.storeAssemblyEnd), 0);
    assert.equal(calls(deps.ovenSlotService.reserve), 0);
  });

  it('refuses a cooking that the domain does not accept, without reserving a slot', async () => {
    const { state, deps, service } = await setupAssembled();
    const start = (overrides) => service.startCooking(cookingInput('c1', overrides));

    await assert.rejects(start({ ovenId: 'x' }), { status: 422, code: 'OVEN_NOT_FOUND' });
    await assert.rejects(start({ slot: 3 }), { status: 422, code: 'OVEN_SLOT_NOT_FOUND' });
    state.kitchen = { ...kitchen, resourceConfigVersion: 4 };
    await assert.rejects(start(), { status: 409, code: 'KITCHEN_CONFIGURATION_MISMATCH' });
    state.activePlan = null;
    await assert.rejects(start(), { status: 409, code: 'COOKING_NOT_IN_ACTIVE_PLAN' });
    assert.equal(calls(deps.ovenSlotService.reserve), 0);
    assert.equal(calls(deps.orderRepository.storeCookingStart), 0);
  });

  it('refuses an oven or a slot that is unavailable at the server time, without reserving it', async () => {
    const { state, deps, service, execution } = await setupAssembled();
    const during = (change) => {
      state.kitchen = {
        ...kitchen,
        resourceAvailabilityOverrides: [
          { id: 'o1', resourceId: 'oven-1', startAt: at(0), endAt: at(100), ...change },
        ],
      };
    };
    const refusal = (code) => (err) => {
      assert.deepEqual([err.status, err.code], [409, code]);
      assert.equal(err.details.execution.activities[1].status, 'PLANNED');
      return true;
    };

    during({ available: false });
    await assert.rejects(service.startCooking(cookingInput('c1')), refusal('OVEN_UNAVAILABLE'));
    during({ available: true, effectiveCapacity: 1 });
    await assert.rejects(
      service.startCooking(cookingInput('c1', { slot: 2 })),
      refusal('OVEN_SLOT_UNAVAILABLE'),
    );
    assert.equal(calls(deps.ovenSlotService.reserve), 0);

    // The same request is accepted once the oven is back.
    during({ available: false });
    state.now = at(100);
    assert.equal((await service.startCooking(cookingInput('c1'))).created, true);
    assert.equal(execution().cooking.slot, 1);
  });

  it('compares each activity with its own plan after a replan and a kitchen change', async () => {
    const { state, deps, service, execution } = setup();
    state.activePlan = plan(8, 30);
    state.plans.push(state.activePlan);

    await service.endAssembly(input('a1'));
    assert.equal(execution().assembly.planVersion, 7);
    assert.equal(execution().assembly.differences.endDelaySeconds, 0);

    await service.startCooking(cookingInput('c1'));
    assert.equal(execution().cooking.planVersion, 8);

    // An open cooking can end in any case, and frees the slot of the kitchen where it started.
    state.activePlan = null;
    state.kitchen = { ...kitchen, id: 'kitchen-2' };
    state.now = at(175);
    await service.endCooking(input('e1'));
    assert.equal(execution().cooking.differences.endDelaySeconds, 10);
    assert.deepEqual(argumentsOf(deps.ovenSlotService.release)[0], SLOT);
  });

  it('gives a lost race the result of the retry that won, or the refusal of the domain', async () => {
    const { deps, service } = setup();
    const { storeAssemblyEnd } = deps.orderRepository;
    deps.orderRepository.storeAssemblyEnd = async (event) => {
      await storeAssemblyEnd({ ...event, request: { ...event.request, key: 'a1' } });
      return null;
    };
    const late = createActivityProgressService(deps);
    assert.equal((await late.endAssembly(input('a1'))).created, false);
    assert.equal(calls(storeAssemblyEnd), 1);

    const other = setup();
    const store = other.deps.orderRepository.storeAssemblyEnd;
    other.deps.orderRepository.storeAssemblyEnd = async (event) => {
      await store(event);
      return null;
    };
    const loser = createActivityProgressService(other.deps);
    await assert.rejects(loser.endAssembly(input(null)), { code: 'ASSEMBLY_ALREADY_ENDED' });
    await assert.rejects(service.endAssembly(input('a2')), { code: 'ASSEMBLY_ALREADY_ENDED' });
  });

  it('refuses when nothing was written although the event is still allowed', async () => {
    const context = await setupAssembled();
    context.deps.orderRepository.storeCookingStart = async () => null;
    const service = createActivityProgressService(context.deps);
    await assert.rejects(service.startCooking(cookingInput('c1')), {
      status: 409,
      code: 'EXECUTION_CHANGED',
    });
    assert.deepEqual(argumentsOf(context.deps.ovenSlotService.cancel), [
      SLOT,
      { reservationId: 'r1' },
    ]);
  });

  it('refuses a slot in use by another pizza, storing nothing', async () => {
    const { deps, service } = await setupAssembled();
    deps.ovenSlotService.reserve.mock.mockImplementation(async () => {
      throw occupied('p2');
    });
    await assert.rejects(service.startCooking(cookingInput('c1')), {
      status: 409,
      code: 'OVEN_SLOT_OCCUPIED',
      details: { ovenId: 'oven-1', slot: 1, workItemId: 'p2' },
    });
    assert.equal(calls(deps.orderRepository.storeCookingStart), 0);
    assert.equal(calls(deps.ovenSlotService.cancel), 0);
    assert.equal(calls(deps.wait), 0);
  });

  it('waits for a simultaneous request of the same pizza that holds the slot', async () => {
    const { deps, service } = await setupAssembled();
    const { reserve } = deps.ovenSlotService;
    reserve.mock.mockImplementationOnce(async () => {
      throw occupied('p1');
    });
    // The other request stores its cooking during the wait.
    deps.wait.mock.mockImplementationOnce(() => service.startCooking(cookingInput('c1')));
    assert.equal((await service.startCooking(cookingInput('c1'))).created, false);
    assert.equal(calls(deps.orderRepository.storeCookingStart), 1);
    assert.equal(calls(deps.ovenSlotService.cancel), 0);
  });

  it('stops waiting when the same pizza holds the slot without a cooking', async () => {
    const { deps, service } = await setupAssembled();
    deps.ovenSlotService.reserve.mock.mockImplementation(async () => {
      throw occupied('p1');
    });
    await assert.rejects(service.startCooking(cookingInput('c1')), { code: 'OVEN_SLOT_OCCUPIED' });
    assert.equal(calls(deps.wait), 10);
  });

  it('continues when a write that failed was applied', async () => {
    const context = await setupAssembled();
    const { orderRepository, ovenSlotService } = context.deps;
    for (const name of ['storeCookingStart', 'storeCookingEnd']) {
      const write = orderRepository[name];
      orderRepository[name] = async (event) => {
        await write(event);
        throw new Error('Connection lost');
      };
    }
    const service = createActivityProgressService(context.deps);
    assert.equal((await service.startCooking(cookingInput('c1'))).created, true);
    assert.equal(calls(ovenSlotService.cancel), 0);
    context.state.now = at(135);
    assert.equal((await service.endCooking(input('e1'))).created, true);
    assert.equal(calls(ovenSlotService.release), 1);
  });

  it('cancels the reservation when the failed write was not applied', async () => {
    const { deps, service } = await setupAssembled();
    const failure = new Error('Write refused');
    const failing = createActivityProgressService({
      ...deps,
      orderRepository: {
        ...deps.orderRepository,
        storeCookingStart: async () => {
          throw failure;
        },
      },
    });
    await assert.rejects(failing.startCooking(cookingInput('c1')), failure);
    assert.equal(calls(deps.ovenSlotService.cancel), 1);
    assert.equal((await service.startCooking(cookingInput('c1'))).created, true);
  });

  it('keeps the reservation when it cannot check whether the write was applied', async () => {
    const { state, deps } = await setupAssembled();
    const failure = new Error('Connection lost');
    let connected = true;
    const service = createActivityProgressService({
      ...deps,
      orderRepository: {
        ...deps.orderRepository,
        findByWorkItemId: async () => {
          if (!connected) throw new Error('Not connected');
          return state.order;
        },
        storeCookingStart: async () => {
          connected = false;
          throw failure;
        },
      },
    });
    await assert.rejects(service.startCooking(cookingInput('c1')), failure);
    assert.equal(calls(deps.ovenSlotService.cancel), 0);
    assert.equal(calls(deps.logger.error), 1);
  });

  it('does not free the slot when the end of the cooking was not stored', async () => {
    const { deps } = await setupCooking();
    const failure = new Error('Write refused');
    deps.orderRepository.storeCookingEnd = async () => {
      throw failure;
    };
    const service = createActivityProgressService(deps);
    await assert.rejects(service.endCooking(input('e1')), failure);
    assert.equal(calls(deps.ovenSlotService.release), 0);
  });

  it('reads the current execution without idempotency data and writes nothing', async () => {
    const { state, deps, service } = await setupCooking();
    const execution = await service.findExecution('p1');
    assert.deepEqual(
      [execution.id, execution.workItemId, execution.planVersion],
      ['exec-1', 'p1', 7],
    );
    assert.deepEqual(
      execution.activities.map(({ status, resource }) => [status, resource]),
      [
        ['COMPLETED', { employeeId: 'emp-1' }],
        ['IN_PROGRESS', { ovenId: 'oven-1', slot: 1 }],
      ],
    );
    assert.ok(!JSON.stringify(execution).includes('equest'));
    assert.equal(calls(deps.orderRepository.storeCookingEnd), 0);

    state.order = { workItems: [{ id: 'p1', status: 'QUEUED' }] };
    await assert.rejects(service.findExecution('p1'), { status: 404, code: 'EXECUTION_NOT_FOUND' });
    state.order = null;
    await assert.rejects(service.findExecution('p1'), { status: 404, code: 'PIZZA_NOT_FOUND' });
  });

  it('says when the pizza was completed (BCK18)', async () => {
    const { state, service } = await setupCooking();
    assert.equal((await service.endCooking(input('e1'))).execution.completedAt, null);
    state.order.workItems[0].execution.completion = { completedAt: at(140), completedBy: 'u' };
    assert.deepEqual((await service.findExecution('p1')).completedAt, at(140));
  });

  it('does not hide a missing plan as a refusal of the event', async () => {
    const { state, deps, service } = setup();
    state.plans = [];
    await assert.rejects(service.endAssembly(input('a1')), (err) => !(err instanceof AppError));
    assert.equal(calls(deps.orderRepository.storeAssemblyEnd), 0);
  });
});
