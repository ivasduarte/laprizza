import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PlanNote,
  kitchenOf,
  planNotes,
  planOptions,
  refreshFailed,
  resourcesChanged,
  toViewerInput,
} from '../../src/features/visualization3d/plan/plan-model.js';
import { ProblemCode } from '../../src/features/visualization3d/playback/plan-validator.js';
import { MappingProblem } from '../../src/features/visualization3d/playback/scene-mapping.js';
import { messages } from '../../src/shared/i18n/message.js';
import { sharedExample } from '../support/schedule-example.js';

const { request, snapshot, result } = sharedExample();
/** GET /preparation-plans/:id of the shared example. */
const plan = (overrides = {}) => ({
  id: 'plan-1',
  status: 'ACTIVE',
  expired: true,
  inputVersions: result.versions,
  input: { request, snapshot },
  result,
  ...overrides,
});
const planned = snapshot.kitchenConfiguration;
const kitchen = (content = {}, overrides = {}) => ({
  id: planned.id,
  isActive: true,
  content: {
    resourceConfigVersion: planned.resourceConfigVersion,
    preparationRuleVersions: [{ version: 1 }, { version: 2 }],
    resourceAvailabilityOverrides: planned.resourceAvailabilityOverrides,
    ...content,
  },
  ...overrides,
});

describe('plan for the viewer (WEB11)', () => {
  it('passes the result of the AI on untouched, with the pizzas of its snapshot', () => {
    const input = toViewerInput(plan());
    assert.equal(input.result, result);
    assert.deepEqual(input.pizzas, snapshot.queue.pizzas);
    assert.equal(kitchenOf(plan()), 'kc-demo');
  });

  it('marks the special pizza of a simulation, whose queue comes with the answer', () => {
    const { pizzas } = toViewerInput({
      queue: snapshot.queue,
      result,
      specialPizza: { pizzaId: 'ord-0002-0-0', groupId: 'grp-t02' },
    });
    assert.deepEqual(
      pizzas.filter((p) => p.special).map((p) => p.id),
      ['ord-0002-0-0']
    );
  });

  it('has nothing to show without a result', () => {
    assert.equal(toViewerInput(null), null);
    assert.equal(toViewerInput({ id: 'p' }), null);
  });
});

describe('plan notes (WEB11)', () => {
  it('has none for the active plan of an unchanged kitchen', () => {
    assert.deepEqual(planNotes(plan(), kitchen()), []);
  });

  it('says why a plan is out of date', () => {
    const cases = [
      [plan({ status: 'SUPERSEDED' }), kitchen(), PlanNote.SUPERSEDED],
      [plan({ status: 'PROPOSED' }), kitchen(), PlanNote.EXPIRED],
      [plan(), kitchen({}, { isActive: false }), PlanNote.KITCHEN_NOT_ACTIVE],
      [
        plan(),
        kitchen({ preparationRuleVersions: [{ version: 3 }] }),
        PlanNote.RULES_CHANGED,
      ],
      [
        plan(),
        kitchen({ resourceAvailabilityOverrides: [] }),
        PlanNote.AVAILABILITY_CHANGED,
      ],
    ];
    for (const [value, config, note] of cases) {
      assert.deepEqual(planNotes(value, config), [note]);
    }
  });

  it('a proposal that can still be confirmed is not out of date', () => {
    const proposal = plan({ status: 'PROPOSED', expired: false });
    assert.deepEqual(planNotes(proposal, kitchen()), []);
  });
});

describe('plan refresh (WEB11)', () => {
  it('reads the kitchen again only when its resources changed', () => {
    const newer = kitchen({
      resourceConfigVersion: planned.resourceConfigVersion + 1,
    });
    assert.equal(resourcesChanged(kitchen(), newer), true);
    assert.equal(resourcesChanged(kitchen(), kitchen()), false);
    assert.equal(resourcesChanged(newer, kitchen()), false);
    assert.equal(resourcesChanged(null, newer), false);
    assert.equal(resourcesChanged(kitchen(), null), false);
  });

  it('tells a failed or offline refresh from a first load', () => {
    const data = plan();
    const read = { data, isError: false, fetchStatus: 'idle' };
    assert.equal(refreshFailed(read), false);
    assert.equal(refreshFailed({ ...read, fetchStatus: 'fetching' }), false);
    assert.equal(refreshFailed({ ...read, isError: true }), true);
    assert.equal(refreshFailed({ ...read, fetchStatus: 'paused' }), true);
    assert.equal(refreshFailed({ isError: true, fetchStatus: 'idle' }), false);
  });
});

describe('plan texts and options (WEB11)', () => {
  it('lists the active plan first and keeps the order of the others', () => {
    const ids = planOptions([
      { id: 'c', active: false },
      { id: 'b', active: true },
      { id: 'a', active: false },
    ]).map(({ id }) => id);
    assert.deepEqual(ids, ['b', 'c', 'a']);
  });

  it('explains every note and every problem of the viewer in every language', () => {
    const codes = [
      ...Object.values(ProblemCode),
      ...Object.values(MappingProblem),
    ];
    for (const [language, { viewerPlan }] of Object.entries(messages)) {
      for (const code of codes)
        assert.ok(viewerPlan.problems[code], `${language}: ${code}`);
      for (const note of Object.values(PlanNote))
        assert.ok(viewerPlan.notes[note], `${language}: ${note}`);
    }
  });
});
