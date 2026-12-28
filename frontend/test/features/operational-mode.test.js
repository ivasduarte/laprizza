import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  KitchenMode,
  ReportingBlock,
  Unavailable,
  isPlanOfKitchen,
  operationalWork,
  reportingBlock,
  unavailability,
} from '../../src/features/visualization3d/operational/operational-mode.js';
import { Transition } from '../../src/features/orders/progress/pizza-progress.js';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { createSimulatedPizza } from '../../src/features/visualization3d/playback/simulated-pizzas.js';
import { messages } from '../../src/shared/i18n/message.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = readJson(
  '../../../ai-scheduling/fixtures/schedule-example.json'
);
const line = {
  content: readJson(
    '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
  ),
};
const ELEMENT_OF = {
  'emp-1': 'counter-01',
  'emp-2': 'platform-01',
  'oven-1': 'oven-01',
  'oven-2': 'oven-02',
};
const kitchen = {
  id: 'kc-demo',
  content: {
    resourceConfigVersion: 3,
    elements: [{ id: 'oven-02', type: 'equipment' }],
    operationalResources:
      example.snapshot.kitchenConfiguration.operationalResources.map(
        (resource) => ({ ...resource, elementId: ELEMENT_OF[resource.id] })
      ),
  },
};
const plan = { id: 'plan-1', result: example.result };
const { snapshotId } = example.result.versions;

const execution = (assembly, cooking, id = 'execution-1') => ({
  id,
  activities: [
    { stage: 'ASSEMBLY', status: assembly },
    { stage: 'COOKING', status: cooking },
  ],
});
const cooked = execution('COMPLETED', 'COMPLETED');
const completed = { ...cooked, completedAt: '2026-12-10T10:05:00.000Z' };
const row = (workItemId, status, acceptanceSeq) => ({
  workItemId,
  status,
  acceptanceSeq,
});

/** Viewer playing the Active plan, as the page leaves it. */
function viewerWithPlan() {
  const viewer = createKitchenPlayback({ kitchen, assemblyLine: line });
  viewer.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
  viewer.loadPlan(structuredClone(example.result));
  return viewer;
}

describe('Operational mode: when it can be used (BCK17)', () => {
  const ready = { isPending: false, isError: false, plan };
  const scene = { kitchen, assemblyLine: line };

  it('needs the Active plan and its kitchen loaded', () => {
    assert.equal(unavailability(ready, scene), null);
    assert.equal(
      unavailability({ ...ready, plan: null, isPending: true }, scene),
      Unavailable.LOADING
    );
    assert.equal(
      unavailability({ ...ready, isError: true }, scene),
      Unavailable.FAILED
    );
    assert.equal(
      unavailability({ ...ready, plan: null }, scene),
      Unavailable.NO_ACTIVE_PLAN
    );
    assert.equal(
      unavailability(ready, { ...scene, assemblyLine: null }),
      Unavailable.NO_ASSEMBLY_LINE
    );
  });

  it('refuses a plan of another kitchen or of other resources', () => {
    const changed = {
      ...kitchen,
      content: { ...kitchen.content, resourceConfigVersion: 4 },
    };
    assert.equal(isPlanOfKitchen(plan, { ...kitchen, id: 'other' }), false);
    assert.equal(
      unavailability(ready, { ...scene, kitchen: changed }),
      Unavailable.OTHER_KITCHEN
    );
  });
});

describe('Operational mode: when progress can be reported (BCK17)', () => {
  it('only with the Active plan on screen at normal speed', () => {
    const viewer = viewerWithPlan();
    const block = () => reportingBlock(viewer.getState(), snapshotId);
    assert.equal(block(), null);

    viewer.setSpeed(5);
    assert.equal(block(), ReportingBlock.ACCELERATED);
    viewer.setSpeed(1);
    viewer.pause();
    assert.equal(block(), ReportingBlock.PAUSED);
    viewer.resume();
    assert.equal(block(), null);
    viewer.setUnavailable('stale');
    assert.equal(block(), ReportingBlock.UNAVAILABLE);
  });

  it('is blocked while the viewer refuses the plan or shows another one', () => {
    const viewer = viewerWithPlan();
    assert.equal(
      reportingBlock(viewer.getState(), 'another-snapshot'),
      ReportingBlock.NOT_LOADED
    );
    viewer.loadPlan({ ...example.result, contractVersion: '9.9' });
    assert.equal(
      reportingBlock(viewer.getState(), snapshotId),
      ReportingBlock.BLOCKED
    );
  });

  it('is never possible in a simulation, nor without a viewer', () => {
    const viewer = createKitchenPlayback({ kitchen, assemblyLine: line });
    viewer.upsertPizzas([createSimulatedPizza(1, () => 0)]);
    viewer.startStandalone();
    for (const id of [snapshotId, undefined, null]) {
      assert.equal(
        reportingBlock(viewer.getState(), id),
        ReportingBlock.NOT_LOADED
      );
    }
    assert.equal(reportingBlock(null, snapshotId), ReportingBlock.NOT_LOADED);
  });

  it('continues after the plan finished playing: real work may be late', () => {
    const viewer = viewerWithPlan();
    while (viewer.frame(0.1));
    assert.equal(viewer.getState().status, 'finished');
    assert.equal(reportingBlock(viewer.getState(), snapshotId), null);
  });
});

describe('Operational mode: transitions of a pizza (BCK17)', () => {
  it('shows the started pizzas by arrival, the completed ones last, and counts the ones to start', () => {
    const [first, second, third] = example.result.activities.map(
      ({ pizzaId }) => pizzaId
    );
    const queue = [
      row('outside-open', 'IN_PROGRESS', 9),
      row('outside-completed', 'IN_PROGRESS', 1),
      row('outside-cooked', 'IN_PROGRESS', 8),
      row(second, 'IN_PROGRESS', 3),
      row(first, 'IN_PROGRESS', 2),
      row(third, 'QUEUED', 4),
      row('outside-queued', 'QUEUED', 5),
    ];
    const open = execution('IN_PROGRESS', 'PLANNED');
    const executions = new Map([
      ['outside-open', open],
      ['outside-completed', completed],
      ['outside-cooked', cooked],
      [first, completed],
      [second, open],
    ]);

    const { started, waiting } = operationalWork(queue, executions, plan);

    assert.deepEqual(
      started.map((item) => [item.row.workItemId, item.transition]),
      [
        [second, Transition.END_ASSEMBLY],
        ['outside-cooked', Transition.COMPLETE],
        ['outside-open', Transition.END_ASSEMBLY],
        [first, null],
      ]
    );
    assert.equal(waiting, 1);
  });

  it('keeps a pizza on screen, without a transition, until its execution is read', () => {
    const { started } = operationalWork(
      [row('p', 'IN_PROGRESS', 1)],
      new Map(),
      plan
    );
    assert.equal(started.length, 1);
    assert.equal(started[0].transition, null);
  });
});

describe('Operational mode: texts (BCK17)', () => {
  it('has a text for every mode, unavailability and block in both languages', () => {
    for (const language of ['en', 'pt']) {
      const texts = messages[language].kitchenConfig.viewer.operational;
      for (const [group, values] of [
        ['mode', KitchenMode],
        ['hint', KitchenMode],
        ['unavailable', Unavailable],
        ['blocked', ReportingBlock],
      ]) {
        assert.deepEqual(
          Object.keys(texts[group]).sort(),
          Object.values(values).sort(),
          `${language}.${group}`
        );
      }
    }
  });
});

describe('Operational mode: only a confirmation sends progress (BCK17)', () => {
  const folder = new URL('../../src/', import.meta.url);

  it('only the confirmation dialog can call the progress operations', () => {
    const senders = readdirSync(folder, { recursive: true })
      .filter((name) => /\.jsx?$/.test(name))
      .filter((name) =>
        /postPizzaQueueWorkItemId(Assembly|Cooking)/.test(
          readFileSync(new URL(name, folder), 'utf8')
        )
      )
      .map((name) => name.replaceAll('\\', '/'));
    assert.deepEqual(senders, [
      'features/orders/progress/confirm-transition-dialog.jsx',
    ]);
  });

  it('playing, replaying, accelerating or loading the Active plan sends nothing', (t) => {
    const fetchMock = t.mock.method(globalThis, 'fetch', () => {
      throw new Error('The playback must not call the API');
    });
    const viewer = viewerWithPlan();
    viewer.setSpeed(20);
    while (viewer.frame(0.1));
    viewer.loadPlan(structuredClone(example.result));
    viewer.startStandalone();
    while (viewer.frame(0.1));
    assert.equal(fetchMock.mock.callCount(), 0);
  });
});
