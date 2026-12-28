import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AmendmentWarning,
  PizzaChange,
  SupersessionReason,
  activityWindows,
  changeWindow,
  comparePlans,
  comparisonWarnings,
  compareAvailability,
  findStartedWorkOnChangedResources,
  orderIdsOf,
  pizzaIdsOf,
  plansToSupersede,
  resourceStateAt,
  startedWorkWarnings,
  withAvailabilityChanges,
} from '../../src/domain/plan-amendment/plan-amendment.domain.js';

const ORIGIN = '2026-12-16T12:00:00.000Z';
const NEW_ORIGIN = '2026-12-16T12:00:30.000Z';
const later = (seconds, origin = ORIGIN) =>
  new Date(new Date(origin).getTime() + seconds * 1000).toISOString();

const activity = (pizzaId, { employee = 'emp-1', oven = 'oven-1', slot = 1, start = 0 } = {}) => ({
  pizzaId,
  groupId: `g-${pizzaId}`,
  assembly: { employeeId: employee, startOffset: start, endOffset: start + 55 },
  cooking: { ovenId: oven, slot, startOffset: start + 55, endOffset: start + 135 },
});

const plan = (id, activities, { origin = ORIGIN, objective, tables = [], groups = [] } = {}) => ({
  id,
  status: 'ACTIVE',
  planOrigin: new Date(origin),
  input: {
    snapshot: {
      queue: {
        groups,
        pizzas: activities.map((a) => ({ id: a.pizzaId, groupId: a.groupId })),
      },
    },
  },
  result: {
    activities,
    tables,
    objective: objective ?? {
      totalWaitingSeconds: 200,
      totalReadinessGapSeconds: 0,
      planFinishSeconds: 135,
    },
  },
});

test('BCK15 domain: a change acts in its blocking interval, or from effectiveAt on', () => {
  assert.deepEqual(changeWindow({ startAt: ORIGIN, endAt: later(60) }), {
    start: new Date(ORIGIN),
    end: new Date(later(60)),
  });
  assert.deepEqual(changeWindow({ effectiveAt: ORIGIN }), { start: new Date(ORIGIN), end: null });
});

test('BCK15 domain: activity windows are absolute and name the resource of each stage', () => {
  const windows = activityWindows(plan('a', [activity('p1')]));

  assert.deepEqual(
    windows.map((w) => [w.stage, w.resourceId, w.start.toISOString(), w.end.toISOString()]),
    [
      ['assembly', 'emp-1', ORIGIN, later(55)],
      ['cooking', 'oven-1', later(55), later(135)],
    ],
  );
  assert.deepEqual(activityWindows(null), []);
});

test('BCK15 domain: in-progress work planned on a changed resource is reported, not refused', () => {
  const active = plan('a', [activity('p1'), activity('p2', { start: 200 })]);
  const statusById = new Map([
    ['p1', 'IN_PROGRESS'],
    ['p2', 'QUEUED'],
  ]);
  const change = { id: 'avail-1', resourceId: 'oven-1', startAt: later(60), endAt: later(70) };

  const entries = findStartedWorkOnChangedResources([change], active, statusById);

  assert.deepEqual(entries, [
    {
      changeIndex: 0,
      changeId: 'avail-1',
      resourceId: 'oven-1',
      pizzaId: 'p1',
      stage: 'cooking',
      plannedStartAt: later(55),
      plannedEndAt: later(135),
    },
  ]);
  assert.deepEqual(startedWorkWarnings(entries), [
    {
      code: AmendmentWarning.STARTED_WORK_ON_CHANGED_RESOURCE,
      pizzaIds: ['p1'],
      activities: entries,
    },
  ]);
  assert.deepEqual(startedWorkWarnings([]), []);
});

test('BCK15 domain: completed work, unstarted work, other resources and other times are not reported', () => {
  const active = plan('a', [activity('p1'), activity('p2', { start: 200 })]);
  const statusById = new Map([
    ['p1', 'COMPLETED'],
    ['p2', 'QUEUED'],
  ]);
  const changes = [
    { resourceId: 'oven-1', startAt: later(60), endAt: later(70) }, // p1 is history
    { resourceId: 'oven-2', startAt: later(60), endAt: later(70) }, // another resource
    { resourceId: 'oven-1', startAt: later(135), endAt: later(400) }, // p2 has not started
    { resourceId: 'emp-1', effectiveAt: later(-10) }, // p1 completed
  ];

  assert.deepEqual(findStartedWorkOnChangedResources(changes, active, statusById), []);
  assert.deepEqual(
    findStartedWorkOnChangedResources(changes, null, new Map([['p1', 'IN_PROGRESS']])),
    [],
  );
});

test('BCK15 domain: in-progress work that ends exactly when the change starts is not reported', () => {
  const active = plan('a', [activity('p1')]);

  const entries = findStartedWorkOnChangedResources(
    [{ resourceId: 'emp-1', effectiveAt: later(55) }],
    active,
    new Map([['p1', 'IN_PROGRESS']]),
  );

  assert.deepEqual(entries, []);
});

test('BCK17 domain: only the open activity counts, on its real resource and time', () => {
  const active = plan('a', [activity('p1')]);
  const inProgress = new Map([['p1', 'IN_PROGRESS']]);
  const now = new Date(later(100));
  const changes = ['emp-1', 'emp-2', 'oven-1', 'oven-2'].map((resourceId) => ({
    resourceId,
    effectiveAt: later(100),
  }));
  const reported = (assemblyEnd, cooking, options = {}) =>
    findStartedWorkOnChangedResources(
      options.changes ?? changes,
      active,
      inProgress,
      new Map([
        [
          'p1',
          {
            assembly: { employeeId: 'emp-2', startedAt: later(20), endedAt: assemblyEnd },
            cooking: cooking && { ovenId: 'oven-2', slot: 1, endedAt: null, ...cooking },
          },
        ],
      ]),
      now,
    );
  const found = (...args) => reported(...args).map((e) => [e.stage, e.resourceId]);

  // Planned to end at 75 s, but still open at 100 s.
  assert.deepEqual(found(null, null), [['assembly', 'emp-2']]);
  assert.deepEqual(found(later(80), null), []);
  assert.deepEqual(found(later(80), { startedAt: later(90) }), [['cooking', 'oven-2']]);
  assert.deepEqual(found(later(80), { startedAt: later(85), endedAt: later(99) }), []);

  // The cooking started at 90 s and lasts 80 s, so it is expected to end at 170 s.
  const [entry] = reported(later(80), { startedAt: later(90) });
  assert.deepEqual([entry.plannedStartAt, entry.plannedEndAt], [later(55), later(135)]);
  for (const [seconds, count] of [
    [169, 1],
    [170, 0],
  ]) {
    const change = { resourceId: 'oven-2', effectiveAt: later(seconds) };
    const entries = reported(later(80), { startedAt: later(90) }, { changes: [change] });
    assert.equal(entries.length, count);
  }
});

test('BCK15 domain: the resource state reads base values, overrides in force and intervals', () => {
  const oven = { id: 'oven-1', type: 'OVEN', capacity: 4 };
  const overrides = [
    { resourceId: 'oven-1', available: true, effectiveCapacity: 3, effectiveAt: later(-600) },
    { resourceId: 'oven-1', available: true, effectiveCapacity: 2, effectiveAt: later(600) },
    {
      resourceId: 'oven-1',
      available: true,
      effectiveCapacity: 1,
      startAt: later(0),
      endAt: later(60),
    },
    { resourceId: 'oven-1', available: false, startAt: later(300), endAt: later(400) },
    { resourceId: 'oven-2', available: false, effectiveAt: later(-600) },
  ];
  const at = (seconds) => new Date(later(seconds));

  assert.deepEqual(resourceStateAt(oven, [], at(0)), { available: true, capacity: 4 });
  assert.deepEqual(resourceStateAt(oven, overrides, at(-700)), { available: true, capacity: 4 });
  assert.deepEqual(resourceStateAt(oven, overrides, at(-100)), { available: true, capacity: 3 });
  assert.deepEqual(resourceStateAt(oven, overrides, at(30)), { available: true, capacity: 1 });
  assert.deepEqual(resourceStateAt(oven, overrides, at(350)), { available: false, capacity: 0 });
  assert.deepEqual(resourceStateAt(oven, overrides, at(700)), { available: true, capacity: 2 });
  assert.deepEqual(resourceStateAt({ id: 'emp-1', capacity: 1, availability: false }, [], at(0)), {
    available: false,
    capacity: 0,
  });
});

test('BCK15 domain: each availability change keeps the old and the new state of its resource', () => {
  const resources = [
    { id: 'oven-1', type: 'OVEN', capacity: 4 },
    { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
  ];
  const recorded = [
    { resourceId: 'oven-1', available: true, effectiveCapacity: 3, effectiveAt: later(-600) },
  ];
  const changes = [
    {
      id: 'c1',
      resourceId: 'oven-1',
      available: false,
      effectiveCapacity: 0,
      startAt: later(60),
      endAt: later(120),
    },
    {
      id: 'c2',
      resourceId: 'oven-1',
      available: true,
      effectiveCapacity: 2,
      effectiveAt: later(30),
    },
    { id: 'c3', resourceId: 'emp-1', available: true, effectiveAt: later(30) },
  ];

  assert.deepEqual(compareAvailability(changes, resources, recorded), [
    {
      changeId: 'c1',
      resourceId: 'oven-1',
      startAt: later(60),
      endAt: later(120),
      previous: { available: true, capacity: 3 },
      revision: { available: false, capacity: 0 },
    },
    {
      changeId: 'c2',
      resourceId: 'oven-1',
      startAt: later(30),
      endAt: null,
      previous: { available: true, capacity: 3 },
      revision: { available: true, capacity: 2 },
    },
    {
      changeId: 'c3',
      resourceId: 'emp-1',
      startAt: later(30),
      endAt: null,
      previous: { available: true, capacity: 1 },
      revision: { available: true, capacity: 1 },
    },
  ]);
});

test('BCK15 domain: the comparison classifies every pizza with absolute old/new values', () => {
  const previous = plan(
    'a',
    [activity('p1'), activity('p2', { start: 100 }), activity('p3'), activity('p4')],
    {
      tables: [
        {
          groupId: 'g-p2',
          deliveryMarker: 'M07',
          waitingSeconds: 300,
          readinessGapSeconds: 0,
          lastReadyOffset: 235,
        },
      ],
    },
  );
  // Same absolute times for p1 although the origin is 30 s later.
  const revision = plan(
    'r',
    [activity('p1', { start: -30 }), activity('p2', { oven: 'oven-2', start: 70 }), activity('p5')],
    {
      origin: NEW_ORIGIN,
      objective: { totalWaitingSeconds: 150, totalReadinessGapSeconds: 5, planFinishSeconds: 205 },
      tables: [
        {
          groupId: 'g-p2',
          deliveryMarker: 'M07',
          waitingSeconds: 270,
          readinessGapSeconds: 0,
          lastReadyOffset: 205,
        },
      ],
    },
  );
  const statusById = new Map([
    ['p3', 'COMPLETED'],
    ['p4', 'QUEUED'],
  ]);

  const comparison = comparePlans(previous, revision, statusById);

  assert.deepEqual(
    comparison.pizzas.map((p) => [p.pizzaId, p.change]),
    [
      ['p1', PizzaChange.UNCHANGED],
      ['p2', PizzaChange.CHANGED],
      ['p3', PizzaChange.KEPT],
      ['p4', PizzaChange.REMOVED],
      ['p5', PizzaChange.ADDED],
    ],
  );
  const p2 = comparison.pizzas[1];
  assert.equal(p2.previous.cooking.ovenId, 'oven-1');
  assert.equal(p2.revision.cooking.ovenId, 'oven-2');
  assert.equal(p2.revision.cooking.startAt, later(125, NEW_ORIGIN));
  assert.deepEqual(comparison.summary, { added: 1, changed: 1, unchanged: 1, kept: 1, removed: 1 });
  assert.deepEqual(comparison.availability, []);
  assert.deepEqual(comparison.objective, {
    previous: { totalWaitingSeconds: 200, totalReadinessGapSeconds: 0, planFinishAt: later(135) },
    revision: {
      totalWaitingSeconds: 150,
      totalReadinessGapSeconds: 5,
      planFinishAt: later(205, NEW_ORIGIN),
    },
  });
  assert.deepEqual(comparison.tables, [
    {
      groupId: 'g-p2',
      deliveryMarker: 'M07',
      previous: {
        deliveryMarker: 'M07',
        waitingSeconds: 300,
        readinessGapSeconds: 0,
        lastReadyAt: later(235),
      },
      revision: {
        deliveryMarker: 'M07',
        waitingSeconds: 270,
        readinessGapSeconds: 0,
        lastReadyAt: later(205, NEW_ORIGIN),
      },
    },
  ]);
});

test('BCK15 domain: without an Active plan every pizza is ADDED and the previous values are null', () => {
  const comparison = comparePlans(null, plan('r', [activity('p1')]));

  assert.equal(comparison.pizzas[0].change, PizzaChange.ADDED);
  assert.equal(comparison.pizzas[0].previous, null);
  assert.equal(comparison.objective.previous, null);
});

test('BCK15 domain: unfinished work left out of the revision is warned about before confirming', () => {
  const comparison = comparePlans(
    plan('a', [activity('p1'), activity('p2')]),
    plan('r', []),
    new Map([
      ['p1', 'IN_PROGRESS'],
      ['p2', 'QUEUED'],
    ]),
  );

  assert.deepEqual(comparisonWarnings(comparison), [
    { code: AmendmentWarning.STARTED_WORK_NOT_IN_REVISION, pizzaIds: ['p1'] },
    { code: AmendmentWarning.UNFINISHED_WORK_NOT_IN_REVISION, pizzaIds: ['p2'] },
  ]);
  assert.deepEqual(comparisonWarnings(comparePlans(null, plan('r', [activity('p1')]))), []);
});

test('BCK15 domain: activating the revision supersedes the Active plan and the older saved ones', () => {
  const at = new Date('2026-12-16T12:00:00Z');
  const active = {
    id: 'a',
    status: 'ACTIVE',
    planVersion: 4,
    savedAt: new Date('2026-12-16T11:00:00Z'),
  };
  const saved = [
    { id: 's1', status: 'SAVED', planVersion: 5, savedAt: new Date('2026-12-16T11:30:00Z') },
    { id: 's2', status: 'SAVED', planVersion: 6, savedAt: new Date('2026-12-16T12:05:00Z') },
    { id: 'r', status: 'SAVED', planVersion: 7, savedAt: new Date('2026-12-16T11:59:00Z') },
    { id: 'x', status: 'SUPERSEDED', planVersion: 3, savedAt: new Date('2026-12-16T10:00:00Z') },
  ];

  assert.deepEqual(
    plansToSupersede({ activePlan: active, savedPlans: saved, revisionPlanId: 'r', at }),
    [
      {
        id: 'a',
        status: 'ACTIVE',
        planVersion: 4,
        savedAt: '2026-12-16T11:00:00.000Z',
        reason: SupersessionReason.REPLACED_ACTIVE,
      },
      {
        id: 's1',
        status: 'SAVED',
        planVersion: 5,
        savedAt: '2026-12-16T11:30:00.000Z',
        reason: SupersessionReason.OLDER_SAVED,
      },
    ],
  );
  assert.deepEqual(
    plansToSupersede({ activePlan: null, savedPlans: [], revisionPlanId: 'r', at }),
    [],
  );
});

test('BCK15 domain: the kitchen with the changes keeps its overrides and is not mutated', () => {
  const kitchen = { _id: 'k', __v: 3, content: { resourceAvailabilityOverrides: [{ id: 'o1' }] } };

  const changed = withAvailabilityChanges(kitchen, [{ id: 'o2' }]);

  assert.deepEqual(changed.content.resourceAvailabilityOverrides, [{ id: 'o1' }, { id: 'o2' }]);
  assert.deepEqual(kitchen.content.resourceAvailabilityOverrides, [{ id: 'o1' }]);
  assert.equal(changed.__v, 3);
  assert.deepEqual(withAvailabilityChanges({ content: {} }, [{ id: 'o2' }]).content, {
    resourceAvailabilityOverrides: [{ id: 'o2' }],
  });
});

test('BCK15 domain: pizza and order ids come from the plan input queue', () => {
  const p = plan('a', [activity('p1')], { groups: [{ id: 'g-p1', orderId: 'o1' }] });

  assert.deepEqual(pizzaIdsOf(p), ['p1']);
  assert.deepEqual(orderIdsOf(p), ['o1']);
  assert.deepEqual(pizzaIdsOf(null), []);
});

test('BCK15 domain: started work is matched by its real employee, start and stage (BCK16)', () => {
  const active = plan('a', [activity('p1')]);
  const execution = {
    assembly: { employeeId: 'emp-2', startedAt: later(300), endedAt: null },
    cooking: null,
  };
  const reported = (resourceId) =>
    findStartedWorkOnChangedResources(
      [{ resourceId, startAt: later(310), endAt: later(900) }],
      active,
      new Map([['p1', 'IN_PROGRESS']]),
      new Map([['p1', execution]]),
      new Date(later(305)),
    ).map((entry) => [entry.stage, entry.resourceId, entry.plannedStartAt]);

  assert.deepEqual(reported('emp-2'), [['assembly', 'emp-2', ORIGIN]]);
  assert.deepEqual(reported('emp-1'), []); // planned, but not the one working
  assert.deepEqual(reported('oven-1'), []); // the cooking has not started
});
