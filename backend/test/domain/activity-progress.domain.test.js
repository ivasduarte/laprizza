import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activitiesOf,
  endAssembly,
  endCooking,
  ProgressErrorCode as Code,
  startCooking,
} from '../../src/domain/preparation-execution/activity-progress.domain.js';

const ORIGIN = new Date('2026-12-27T12:00:00.000Z');
const at = (seconds, origin = ORIGIN) => new Date(origin.getTime() + seconds * 1000);

/** Assembly 0-55 s by emp-1, cooking 55-135 s in oven-1, slot 1. */
const plan = (overrides = {}) => ({
  planVersion: 7,
  planOrigin: ORIGIN,
  input: {
    snapshot: { kitchenConfiguration: { id: 'kitchen-1', resourceConfigVersion: 3 } },
  },
  result: {
    activities: [
      { pizzaId: 'p2' },
      {
        pizzaId: 'p1',
        assembly: { employeeId: 'emp-1', startOffset: 0, endOffset: 55 },
        cooking: { ovenId: 'oven-1', slot: 1, startOffset: 55, endOffset: 135 },
      },
    ],
  },
  ...overrides,
});

const kitchen = (...resourceAvailabilityOverrides) => ({
  id: 'kitchen-1',
  resourceConfigVersion: 3,
  operationalResources: [
    { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
    { id: 'oven-1', type: 'OVEN', capacity: 2 },
    { id: 'oven-2', type: 'OVEN', capacity: 1 },
  ],
  resourceAvailabilityOverrides,
});

/** As stored by BCK16: only the start of the assembly. */
const started = (overrides = {}) => ({
  id: 'exec-1',
  workItemId: 'p1',
  planVersion: 7,
  startedAt: ORIGIN,
  startedBy: 'user-1',
  employeeId: 'emp-1',
  departures: [],
  reason: null,
  ...overrides,
});

const assemblyEnd = (overrides = {}) => ({
  execution: started(),
  plan: plan(),
  endedAt: at(55),
  endedBy: 'user-2',
  ...overrides,
});
const assembled = () => started({ assembly: endAssembly(assemblyEnd()) });

const cookingStart = (overrides = {}) => ({
  execution: assembled(),
  activePlan: plan(),
  kitchen: kitchen(),
  ovenId: 'oven-1',
  slot: 1,
  startedAt: at(55),
  startedBy: 'user-2',
  ...overrides,
});
const cooking = (overrides) => ({
  ...assembled(),
  cooking: startCooking(cookingStart(overrides)),
});

const cookingEnd = (overrides = {}) => ({
  execution: cooking(),
  plan: plan(),
  endedAt: at(135),
  endedBy: 'user-3',
  ...overrides,
});
const cooked = () => ({ ...assembled(), cooking: endCooking(cookingEnd()) });

const refused = (event, input, code) =>
  assert.throws(() => event(input), { name: 'DomainError', code });

describe('BCK17 assembly end', () => {
  it('records an end that follows the plan', () => {
    assert.deepEqual(endAssembly(assemblyEnd()), {
      endedAt: at(55),
      endedBy: 'user-2',
      planVersion: 7,
      differences: {
        startDelaySeconds: 0,
        endDelaySeconds: 0,
        plannedDurationSeconds: 55,
        actualDurationSeconds: 55,
        resources: [],
      },
    });
  });

  it('measures late and early work', () => {
    const late = endAssembly(
      assemblyEnd({ execution: started({ startedAt: at(20) }), endedAt: at(100) }),
    );
    assert.deepEqual(
      [late.differences.startDelaySeconds, late.differences.endDelaySeconds],
      [20, 45],
    );
    assert.equal(late.differences.actualDurationSeconds, 80);

    const early = endAssembly(
      assemblyEnd({ execution: started({ startedAt: at(-30) }), endedAt: at(15) }),
    );
    assert.deepEqual(
      [early.differences.startDelaySeconds, early.differences.endDelaySeconds],
      [-30, -40],
    );
  });

  it('rounds the delays to whole seconds, without a negative zero', () => {
    const { differences } = endAssembly(assemblyEnd({ endedAt: at(54.7) }));
    assert.ok(Object.is(differences.endDelaySeconds, 0));
  });

  it('records a different employee', () => {
    const execution = started({ employeeId: 'emp-2' });
    assert.deepEqual(endAssembly(assemblyEnd({ execution })).differences.resources, [
      'DIFFERENT_EMPLOYEE',
    ]);
  });

  it('refuses a pizza that has not started', () => {
    refused(endAssembly, assemblyEnd({ execution: null }), Code.PIZZA_NOT_STARTED);
  });

  it('refuses a second end', () => {
    refused(endAssembly, assemblyEnd({ execution: assembled() }), Code.ASSEMBLY_ALREADY_ENDED);
  });

  it('refuses an end that is not after the start', () => {
    for (const seconds of [0, -1]) {
      refused(endAssembly, assemblyEnd({ endedAt: at(seconds) }), Code.INVALID_CHRONOLOGY);
    }
  });
});

describe('BCK17 cooking start', () => {
  it('records a start that follows the plan, still open', () => {
    assert.deepEqual(startCooking(cookingStart()), {
      ovenId: 'oven-1',
      slot: 1,
      startedAt: at(55),
      startedBy: 'user-2',
      endedAt: null,
      endedBy: null,
      planVersion: 7,
      differences: {
        startDelaySeconds: 0,
        endDelaySeconds: null,
        plannedDurationSeconds: 80,
        actualDurationSeconds: null,
        resources: [],
      },
    });
  });

  it('compares with the Active plan, which may be newer than the plan of the assembly', () => {
    const activePlan = plan({ planVersion: 8, planOrigin: at(30) });
    const record = startCooking(cookingStart({ activePlan, startedAt: at(90) }));
    assert.equal(record.planVersion, 8);
    assert.equal(record.differences.startDelaySeconds, 5);
  });

  it('accepts another oven or slot and records it', () => {
    const resources = (overrides) => startCooking(cookingStart(overrides)).differences.resources;
    assert.deepEqual(resources({ slot: 2 }), ['DIFFERENT_SLOT']);
    assert.deepEqual(resources({ ovenId: 'oven-2' }), ['DIFFERENT_OVEN']);
  });

  it('refuses a pizza that has not started', () => {
    refused(startCooking, cookingStart({ execution: null }), Code.PIZZA_NOT_STARTED);
  });

  it('refuses while the assembly is open', () => {
    refused(startCooking, cookingStart({ execution: started() }), Code.ASSEMBLY_NOT_ENDED);
  });

  it('refuses a start before the assembly end', () => {
    refused(startCooking, cookingStart({ startedAt: at(54) }), Code.INVALID_CHRONOLOGY);
  });

  it('refuses a cooking that is open or has ended', () => {
    for (const execution of [cooking(), cooked()]) {
      refused(startCooking, cookingStart({ execution }), Code.COOKING_ALREADY_STARTED);
    }
  });

  it('refuses without a planned cooking in the Active plan', () => {
    for (const activePlan of [null, plan({ result: { activities: [{ pizzaId: 'p1' }] } })]) {
      refused(startCooking, cookingStart({ activePlan }), Code.COOKING_NOT_IN_ACTIVE_PLAN);
    }
  });

  it('refuses a kitchen that is not the one of the Active plan', () => {
    for (const change of [{ id: 'kitchen-2' }, { resourceConfigVersion: 4 }]) {
      const changed = { ...kitchen(), ...change };
      refused(startCooking, cookingStart({ kitchen: changed }), 'KITCHEN_CONFIGURATION_MISMATCH');
    }
  });

  it('refuses an unknown oven or a resource that is not an oven', () => {
    for (const ovenId of ['oven-9', 'emp-1']) {
      refused(startCooking, cookingStart({ ovenId }), Code.OVEN_NOT_FOUND);
    }
  });

  it('refuses a slot that the oven does not have', () => {
    for (const slot of [0, 3, 1.5, '1', undefined]) {
      refused(startCooking, cookingStart({ slot }), Code.OVEN_SLOT_NOT_FOUND);
    }
  });

  it('refuses an oven that is blocked now, and accepts it afterwards', () => {
    const blocked = kitchen({
      resourceId: 'oven-1',
      available: false,
      startAt: at(0),
      endAt: at(60),
    });
    refused(startCooking, cookingStart({ kitchen: blocked }), Code.OVEN_UNAVAILABLE);
    assert.ok(startCooking(cookingStart({ kitchen: blocked, startedAt: at(60) })));
  });

  it('refuses a slot above the reduced capacity', () => {
    const reduced = kitchen({
      resourceId: 'oven-1',
      available: true,
      effectiveCapacity: 1,
      effectiveAt: at(0),
    });
    refused(startCooking, cookingStart({ kitchen: reduced, slot: 2 }), Code.OVEN_SLOT_UNAVAILABLE);
    assert.ok(startCooking(cookingStart({ kitchen: reduced, slot: 1 })));
  });
});

describe('BCK17 cooking end', () => {
  it('completes the record and keeps its start', () => {
    const execution = cooking({ slot: 2 });
    assert.deepEqual(endCooking(cookingEnd({ execution, endedAt: at(150) })), {
      ...execution.cooking,
      endedAt: at(150),
      endedBy: 'user-3',
      differences: {
        startDelaySeconds: 0,
        endDelaySeconds: 15,
        plannedDurationSeconds: 80,
        actualDurationSeconds: 95,
        resources: ['DIFFERENT_SLOT'],
      },
    });
  });

  it('refuses a pizza that has not started', () => {
    refused(endCooking, cookingEnd({ execution: null }), Code.PIZZA_NOT_STARTED);
  });

  it('refuses a cooking that has not started', () => {
    refused(endCooking, cookingEnd({ execution: assembled() }), Code.COOKING_NOT_STARTED);
  });

  it('refuses a second end', () => {
    refused(endCooking, cookingEnd({ execution: cooked() }), Code.COOKING_ALREADY_ENDED);
  });

  it('refuses an end that is not after the start', () => {
    refused(endCooking, cookingEnd({ endedAt: at(55) }), Code.INVALID_CHRONOLOGY);
  });
});

describe('BCK17 activities of an execution', () => {
  const summary = (execution) =>
    activitiesOf(execution).map(({ operationId, status, resource }) => ({
      operationId,
      status,
      resource,
    }));

  it('reads an execution stored by BCK16', () => {
    assert.deepEqual(summary(started()), [
      {
        operationId: 'exec-1:assembly',
        status: 'IN_PROGRESS',
        resource: { employeeId: 'emp-1' },
      },
      { operationId: 'exec-1:cooking', status: 'PLANNED', resource: null },
    ]);
  });

  it('follows the progress until the cooking ends', () => {
    const statuses = (execution) => summary(execution).map(({ status }) => status);
    assert.deepEqual(statuses(assembled()), ['COMPLETED', 'PLANNED']);
    assert.deepEqual(statuses(cooking()), ['COMPLETED', 'IN_PROGRESS']);
    assert.deepEqual(statuses(cooked()), ['COMPLETED', 'COMPLETED']);
  });

  it('gives the resource, times and user of each event', () => {
    const [assembly, baking] = activitiesOf(cooked());
    assert.deepEqual(
      [assembly.startedAt, assembly.startedBy, assembly.endedAt, assembly.endedBy],
      [ORIGIN, 'user-1', at(55), 'user-2'],
    );
    assert.deepEqual(
      [baking.startedAt, baking.startedBy, baking.endedAt, baking.endedBy],
      [at(55), 'user-2', at(135), 'user-3'],
    );
    assert.deepEqual(baking.resource, { ovenId: 'oven-1', slot: 1 });
  });
});

describe('BCK17 progress events', () => {
  const events = [
    [endAssembly, assemblyEnd, 'endedAt', 'endedBy'],
    [startCooking, cookingStart, 'startedAt', 'startedBy'],
    [endCooking, cookingEnd, 'endedAt', 'endedBy'],
  ];

  it('change neither the execution nor the plan', () => {
    for (const [event, input] of events) {
      const value = input();
      const before = structuredClone(value);
      event(value);
      assert.deepEqual(value, before);
    }
  });

  it('fail on wiring mistakes', () => {
    for (const [event, input, time, user] of events) {
      for (const bad of [{ [time]: 'now' }, { [time]: new Date(NaN) }, { [user]: '' }]) {
        assert.throws(() => event(input(bad)), { name: 'Error' });
      }
    }
    for (const wrong of [null, plan({ planVersion: 8 }), plan({ result: { activities: [] } })]) {
      assert.throws(() => endAssembly(assemblyEnd({ plan: wrong })), { name: 'Error' });
      assert.throws(() => endCooking(cookingEnd({ plan: wrong })), { name: 'Error' });
    }
  });
});
