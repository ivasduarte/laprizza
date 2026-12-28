import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MappingProblem,
  armsByRole,
  buildSceneMapping,
  depositionSteps,
} from '../../src/features/visualization3d/playback/scene-mapping.js';
import { waitingExample } from '../support/schedule-example.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
// VIS03 line: platform, dispenser, conveyor, arm-01..arm-06 (left to right), oven-01.
const vis03 = readJson(
  '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
);
const example = waitingExample();
const lineElements = vis03.elements;
const kitchenElements = [{ id: 'station-01', type: 'counter' }];
const resources = [
  {
    id: 'emp-1',
    type: 'ASSEMBLY_EMPLOYEE',
    capacity: 1,
    elementId: 'station-01',
  },
  {
    id: 'emp-2',
    type: 'ASSEMBLY_EMPLOYEE',
    capacity: 1,
    elementId: 'platform-01',
  },
  { id: 'oven-1', type: 'OVEN', capacity: 2, elementId: 'oven-01' },
];
const build = (extra = {}) =>
  buildSceneMapping({ resources, kitchenElements, lineElements, ...extra });

describe('scene mapping (VIS08)', () => {
  it('maps resources to their 3D elements and finds the line parts', () => {
    const mapping = build();
    assert.equal(mapping.ok, true);
    assert.deepEqual(mapping.employees.get('emp-1'), {
      elementId: 'station-01',
    });
    assert.deepEqual(mapping.ovens.get('oven-1'), {
      elementId: 'oven-01',
      capacity: 2,
    });
    assert.deepEqual(mapping.line, {
      dispenser: 'dispenser-01',
      platform: 'platform-01',
      conveyor: 'conveyor-01',
    });
  });

  it('splits the arms along the line into sauce, cheese and topping groups', () => {
    assert.deepEqual(Object.fromEntries(build().arms), {
      SAUCE: ['arm-01', 'arm-02'],
      CHEESE: ['arm-03', 'arm-04'],
      TOPPING: ['arm-05', 'arm-06'],
    });
  });

  it('orders the arms by their position, not by their order in the JSON', () => {
    const shuffled = [...lineElements].reverse();
    assert.deepEqual(build({ lineElements: shuffled }).arms.get('SAUCE'), [
      'arm-01',
      'arm-02',
    ]);
  });

  it('shares arms between neighbouring roles when there are fewer arms than roles', () => {
    assert.deepEqual(Object.fromEntries(armsByRole(['a'])), {
      SAUCE: ['a'],
      CHEESE: ['a'],
      TOPPING: ['a'],
    });
    assert.deepEqual(Object.fromEntries(armsByRole(['a', 'b'])), {
      SAUCE: ['a'],
      CHEESE: ['a'],
      TOPPING: ['b'],
    });
    assert.deepEqual(Object.fromEntries(armsByRole(['a', 'b', 'c', 'd'])), {
      SAUCE: ['a'],
      CHEESE: ['b'],
      TOPPING: ['c', 'd'],
    });
  });

  it('blocks a resource whose 3D element does not exist, instead of remapping it', () => {
    const mapping = build({
      resources: [
        ...resources,
        { id: 'oven-2', type: 'OVEN', capacity: 1, elementId: 'gone' },
      ],
    });
    assert.equal(mapping.ok, false);
    assert.equal(mapping.ovens.has('oven-2'), false);
    assert.deepEqual(
      mapping.problems.map((p) => [p.code, p.resourceId]),
      [[MappingProblem.UNMAPPED_RESOURCE, 'oven-2']]
    );
  });

  it('blocks a line without dispenser, platform, conveyor or arms', () => {
    const mapping = build({ lineElements: [] });
    assert.deepEqual(
      mapping.problems.map((p) => p.code),
      [
        MappingProblem.UNMAPPED_RESOURCE, // platform-01 (emp-2) is gone too
        MappingProblem.UNMAPPED_RESOURCE, // oven-01
        MappingProblem.MISSING_LINE_PART,
        MappingProblem.MISSING_LINE_PART,
        MappingProblem.MISSING_LINE_PART,
        MappingProblem.NO_ROBOTIC_ARM,
      ]
    );
  });
});

describe('deposition steps (VIS08)', () => {
  // ord-0001-0-0: dough, tomato (sauce), mozzarella (cheese), ham and olives (toppings).
  const pizza = example.snapshot.queue.pizzas[0];

  it('deposits each BOM entry once with an arm of its role, sauce to toppings', () => {
    assert.deepEqual(depositionSteps(pizza, build().arms), [
      { componentId: 'c-tomato', role: 'SAUCE', armId: 'arm-01' },
      { componentId: 'c-mozzarella', role: 'CHEESE', armId: 'arm-03' },
      { componentId: 'c-ham', role: 'TOPPING', armId: 'arm-05' },
      { componentId: 'c-olives', role: 'TOPPING', armId: 'arm-06' },
    ]);
  });

  it('cycles through the role group when there are more entries than arms', () => {
    const toppings = ['a', 'b', 'c'].map((id) => ({
      id,
      role: 'TOPPING',
      stockUnits: 1,
    }));
    const steps = depositionSteps({ components: toppings }, build().arms);
    assert.deepEqual(
      steps.map((s) => s.armId),
      ['arm-05', 'arm-06', 'arm-05']
    );
  });

  it('leaves the dough to the dispenser', () => {
    const steps = depositionSteps(pizza, build().arms);
    assert.ok(steps.every((s) => s.role !== 'DOUGH'));
  });
});
