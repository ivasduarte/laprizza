import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import { toSchedulingQueue } from '../../src/application/planning/schedule-planning.service.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const schema = readJson(
  '../../../docs/flows/ai-preparation-scheduling/schedule-contract.schema.json',
);
const example = readJson('../../../ai-scheduling/fixtures/schedule-example.json');

const ajv = new Ajv({ allErrors: true });
const validateDocument = ajv.compile(schema);
const validateQueue = ajv.compile({ $ref: `${schema.$id}#/definitions/queue` });

/** Paths of the schema errors of a copy of the example with one change. */
const errorsAfter = (change) => {
  const copy = structuredClone(example);
  change(copy);
  return validateDocument(copy) ? [] : validateDocument.errors.map((e) => e.dataPath);
};
const { queue } = example.snapshot;
const { activities, tables, objective, dispatchSequence, planOrigin } = example.result;
const sum = (key) => tables.reduce((total, table) => total + table[key], 0);
const offsetOf = (timestamp) => (Date.parse(timestamp) - Date.parse(planOrigin)) / 1000;

describe('scheduling contract schema (WEB11)', () => {
  it('accepts the shared example', () => {
    assert.ok(validateDocument(example), ajv.errorsText(validateDocument.errors));
  });

  const refused = {
    'an unknown contract version': [(d) => (d.result.contractVersion = '2.0'), '.contractVersion'],
    'a plan origin without timezone': [
      (d) => (d.result.planOrigin = '2026-12-10T10:00:00'),
      '.result.planOrigin',
    ],
    'a zero duration': [
      (d) => (d.result.activities[2].cooking.duration = 0),
      '.result.activities[2].cooking.duration',
    ],
    'planned work before the origin': [
      (d) => (d.result.activities[2].assembly.startOffset = -1),
      '.result.activities[2].assembly.startOffset',
    ],
    'a started pizza without its execution': [
      (d) => delete d.snapshot.queue.pizzas[0].execution,
      '.snapshot.queue.pizzas[0]',
    ],
    'a waiting pizza with an execution': [
      (d) => (d.snapshot.queue.pizzas[2].execution = d.snapshot.queue.pizzas[0].execution),
      '.snapshot.queue.pizzas[2]',
    ],
    'an invalid delivery marker': [
      (d) => (d.snapshot.queue.groups[0].deliveryMarker = 'M00'),
      '.snapshot.queue.groups[0].deliveryMarker',
    ],
    'a component without role': [
      (d) => (d.snapshot.queue.pizzas[0].components[0].role = null),
      '.snapshot.queue.pizzas[0].components[0].role',
    ],
    'a missing objective': [(d) => delete d.result.objective, '.result'],
  };
  for (const [name, [change, path]] of Object.entries(refused)) {
    it(`refuses ${name}`, () => {
      const paths = errorsAfter(change);
      assert.ok(
        paths.some((p) => p.endsWith(path)),
        `expected an error at ${path}, got ${JSON.stringify(paths)}`,
      );
    });
  }

  it('accepts the queue that the back end builds, with waiting and started pizzas', () => {
    const at = new Date('2026-12-10T10:00:00Z');
    const row = (workItemId, acceptanceSeq, status) => ({
      workItemId,
      acceptanceSeq,
      enqueuedAt: at,
      status,
      order: {
        id: 'o1',
        confirmedAt: at,
        deliveryType: 'TABLE',
        deliveryMarker: 'M07',
        markerAssignment: { code: 'M07', assignedAt: at, releasedAt: null },
      },
      group: { id: 'g1' },
      item: { size: { id: 's-m' }, components: [{ id: 'c1', role: 'DOUGH', stockUnits: 2 }] },
    });
    const executions = new Map([['p1', queue.pizzas[1].execution]]);
    const built = toSchedulingQueue(
      [row('p1', 1, 'IN_PROGRESS'), row('p2', 2, 'QUEUED')],
      executions,
    );
    assert.ok(validateQueue(built), ajv.errorsText(validateQueue.errors));
  });
});

/** What a JSON Schema cannot say: the values of the example agree with each other. */
describe('shared scheduling example (WEB11)', () => {
  it('has waiting, in-progress and completed pizzas, all of them in the result', () => {
    assert.deepEqual(
      new Set(queue.pizzas.map((p) => p.status)),
      new Set(['QUEUED', 'IN_PROGRESS', 'COMPLETED']),
    );
    const ids = queue.pizzas.map((p) => p.id);
    assert.deepEqual(
      activities.map((a) => a.pizzaId),
      ids,
    );
    assert.deepEqual([...dispatchSequence].sort(), [...ids].sort());
  });

  it('uses the versions of its snapshot', () => {
    const { meta, kitchenConfiguration: kitchen } = example.snapshot;
    assert.deepEqual(example.result.versions, {
      snapshotId: meta.snapshotId,
      kitchenConfigurationId: kitchen.id,
      resourceConfigVersion: kitchen.resourceConfigVersion,
      ruleVersion: kitchen.activeRuleVersion.version,
    });
  });

  it('has offsets that agree with the durations and with the absolute timestamps', () => {
    const pizzas = new Map(queue.pizzas.map((p) => [p.id, p]));
    for (const { pizzaId, releaseOffset, assembly, cooking } of activities) {
      const { releaseAt, execution } = pizzas.get(pizzaId);
      assert.equal(releaseOffset, offsetOf(releaseAt), pizzaId);
      for (const interval of [assembly, cooking]) {
        assert.equal(interval.endOffset, interval.startOffset + interval.duration, pizzaId);
      }
      if (!execution) continue;
      assert.equal(assembly.startOffset, offsetOf(execution.assembly.startedAt), pizzaId);
      assert.equal(cooking.startOffset, offsetOf(execution.cooking.startedAt), pizzaId);
    }
  });

  it('has table values and totals that agree with the activities', () => {
    const groups = new Map(queue.groups.map((g) => [g.id, g]));
    for (const table of tables) {
      const ends = activities
        .filter((a) => a.groupId === table.groupId)
        .map((a) => a.cooking.endOffset);
      assert.equal(table.confirmedOffset, offsetOf(groups.get(table.groupId).confirmedAt));
      assert.equal(table.firstReadyOffset, Math.min(...ends));
      assert.equal(table.lastReadyOffset, Math.max(...ends));
      assert.equal(table.waitingSeconds, table.lastReadyOffset - table.confirmedOffset);
      assert.equal(table.readinessGapSeconds, table.lastReadyOffset - table.firstReadyOffset);
    }
    assert.equal(objective.totalWaitingSeconds, sum('waitingSeconds'));
    assert.equal(objective.totalReadinessGapSeconds, sum('readinessGapSeconds'));
  });
});
