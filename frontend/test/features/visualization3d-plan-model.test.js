import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInstance } from 'i18next';
import {
  PlanNote,
  kitchenOf,
  kitchenOfPlan,
  lineOfPlan,
  missingPart,
  MissingPart,
  planNotes,
  planOptions,
  lastCheckedAt,
  refreshFailed,
  toViewerInput,
} from '../../src/features/visualization3d/plan/plan-model.js';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { RejectReason } from '../../src/features/visualization3d/playback/pizza-registry.js';
import { ProblemCode } from '../../src/features/visualization3d/playback/plan-validator.js';
import { MappingProblem } from '../../src/features/visualization3d/playback/scene-mapping.js';
import { messages } from '../../src/shared/i18n/message.js';
import { sharedExample } from '../support/schedule-example.js';

const { request, snapshot, result } = sharedExample();
const VERSIONS = { ...result.versions, layoutVersion: 1 };
/** GET /preparation-plans/:id of the shared example. */
const plan = (overrides = {}) => ({
  id: 'plan-1',
  status: 'ACTIVE',
  expired: true,
  inputVersions: VERSIONS,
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
        kitchen({
          resourceConfigVersion: planned.resourceConfigVersion + 1,
        }),
        PlanNote.RESOURCES_CHANGED,
      ],
      [plan(), kitchen({ layoutVersion: 2 }), PlanNote.LAYOUT_CHANGED],
      [
        plan({ inputVersions: result.versions }),
        kitchen(),
        PlanNote.LAYOUT_UNKNOWN,
      ],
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

  it('says when only the assembly line changed', () => {
    const value = plan({
      inputVersions: { ...VERSIONS, assemblyLineVersion: 1 },
    });
    const line = (layoutVersion) => ({
      id: 'line-1',
      content: { layoutVersion },
    });
    assert.deepEqual(planNotes(value, kitchen(), line(1)), []);
    assert.deepEqual(planNotes(value, kitchen(), line(2)), [
      PlanNote.LAYOUT_CHANGED,
    ]);
  });

  it('a proposal that can still be confirmed is not out of date', () => {
    const proposal = plan({ status: 'PROPOSED', expired: false });
    assert.deepEqual(planNotes(proposal, kitchen()), []);
  });
});

describe('kitchen version of the plan (WEB10)', () => {
  const version = planned.resourceConfigVersion;
  const resources = planned.operationalResources.map((resource) => ({
    ...resource,
    elementId: `element-of-${resource.id}`,
  }));
  const elements = resources.map(({ elementId }) => ({ id: elementId }));
  const definitions = [{ id: 'assembly' }];
  const entry = (
    number,
    operationalResources,
    preparationDefinitions = []
  ) => ({
    version: number,
    operationalResources,
    preparationDefinitions,
  });
  /** The kitchen after its ovens were removed: a newer version of the resources. */
  const changed = (history) =>
    kitchen({
      elements,
      resourceConfigVersion: version + 1,
      operationalResources: resources.filter(({ type }) => type !== 'OVEN'),
      preparationDefinitions: [],
      resourceConfigHistory: history,
    });

  it('is the kitchen as it is when the version is the current one', () => {
    const current = kitchen();
    assert.equal(kitchenOfPlan(current, VERSIONS), current);
    const unversioned = kitchen({ resourceConfigVersion: undefined });
    const first = { ...VERSIONS, resourceConfigVersion: 1 };
    assert.equal(kitchenOfPlan(unversioned, first), unversioned);
  });

  it('takes the resources and definitions of that version from the history', () => {
    const current = changed([
      entry(version, resources, definitions),
      entry(version + 1, []),
    ]);
    const before = structuredClone(current);
    const { id, content } = kitchenOfPlan(current, VERSIONS);
    assert.equal(id, planned.id);
    assert.equal(content.resourceConfigVersion, version);
    assert.deepEqual(content.operationalResources, resources);
    assert.deepEqual(content.preparationDefinitions, definitions);
    assert.deepEqual(content.elements, elements);
    assert.deepEqual(current, before);
  });

  it('is nothing without that exact version or with another kitchen', () => {
    const others = [entry(version - 1, resources), entry(version + 1, [])];
    assert.equal(kitchenOfPlan(changed(others), VERSIONS), null);
    assert.equal(kitchenOfPlan(changed(undefined), VERSIONS), null);
    assert.equal(kitchenOfPlan(kitchen({}, { id: 'other' }), VERSIONS), null);
    assert.equal(kitchenOfPlan(kitchen(), {}), null);
    assert.equal(kitchenOfPlan(null, VERSIONS), null);
  });

  it('takes the whole layout of its version, also what it no longer has', () => {
    const old = {
      version: 1,
      dimensions: { width: 10 },
      walls: [{ id: 'old' }],
      elements: [{ id: 'oven' }],
      assemblyLine: { configurationId: 'line-1' },
    };
    const current = kitchen({
      dimensions: { width: 20 },
      walls: [],
      floor: { material: {} },
      elements: [],
      assemblyLine: { configurationId: 'line-2' },
      layoutVersion: 2,
      layoutHistory: [old, { version: 2 }],
    });
    const { content } = kitchenOfPlan(current, VERSIONS);
    for (const field of ['dimensions', 'walls', 'elements', 'assemblyLine'])
      assert.equal(content[field], old[field], field);
    assert.equal(content.floor, undefined);
    assert.equal(content.layoutVersion, 1);
    const unknown = { ...VERSIONS, layoutVersion: 9 };
    assert.equal(kitchenOfPlan(current, unknown), null);
    // A plan from before the layout versions keeps the current layout.
    assert.equal(kitchenOfPlan(current, result.versions), current);
  });

  it('says which part of the kitchen is not available', () => {
    const { resourceConfigVersion } = VERSIONS;
    assert.deepEqual(missingPart(kitchen(), {}), { part: MissingPart.UNKNOWN });
    assert.deepEqual(missingPart(changed([]), VERSIONS), {
      part: MissingPart.RESOURCES,
      version: resourceConfigVersion,
    });
    assert.deepEqual(
      missingPart(kitchen(), { ...VERSIONS, layoutVersion: 9 }),
      { part: MissingPart.LAYOUT, version: 9 }
    );
    for (const { viewerPlan } of [messages.en, messages.pt].map(
      (language) => language.translation ?? language
    ))
      assert.deepEqual(
        Object.keys(viewerPlan.versionUnavailable).sort(),
        Object.values(MissingPart).sort()
      );
  });

  it('takes the assembly line in its version, where the kitchen had it', () => {
    const placement = { configurationId: 'line-1', position: { x: 1 } };
    const old = { version: 1, dimensions: {}, elements: [{ id: 'belt' }] };
    const line = {
      id: 'line-1',
      content: {
        dimensions: {},
        elements: [],
        layoutVersion: 2,
        layoutHistory: [old],
      },
    };
    const planned = lineOfPlan(line, 1, placement);
    assert.equal(planned.content.elements, old.elements);
    assert.equal(planned.placement, placement);
    assert.equal(lineOfPlan(line, 2, placement).content, line.content);
    assert.equal(lineOfPlan(line, null, placement).content, line.content);
    assert.equal(lineOfPlan(line, 3, placement), null);
  });

  it('gives the viewer the resources the plan uses', () => {
    const current = changed([entry(version, resources)]);
    const mappingOf = (config) => {
      const playback = createKitchenPlayback({
        kitchen: config,
        assemblyLine: null,
      });
      const { employees, ovens } = playback.mapping;
      playback.dispose();
      return { employees, ovens };
    };
    const { employees, ovens } = mappingOf(kitchenOfPlan(current, VERSIONS));
    for (const { assembly, cooking } of result.activities) {
      assert.ok(employees.has(assembly.employeeId));
      assert.ok(ovens.has(cooking.ovenId));
    }
    assert.equal(mappingOf(current).ovens.size, 0);
  });
});

describe('plan refresh (WEB11)', () => {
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

  it('explains every reason to reject a pizza in every language', async () => {
    for (const [language, translation] of Object.entries(messages)) {
      const i18n = createInstance();
      await i18n.init({
        lng: language,
        resources: { [language]: { translation } },
        interpolation: { escapeValue: false },
      });
      for (const reason of Object.values(RejectReason)) {
        const explained = translation.viewerPlan.rejectReasons[reason];
        assert.ok(explained, `${language}: ${reason}`);
        const text = i18n.t('viewerPlan.problems.REJECTED_PIZZA', {
          pizzaId: 'ord-1-1',
          reason,
        });
        assert.ok(text.includes('ord-1-1'), text);
        assert.ok(text.endsWith(`: ${explained}.`), text);
      }
    }
  });
});

describe('lastCheckedAt (WEB10)', () => {
  it('is the oldest read, so nothing on screen is older than it says', () => {
    assert.equal(
      lastCheckedAt([{ dataUpdatedAt: 20 }, { dataUpdatedAt: 10 }]),
      10
    );
  });

  it('is unknown when a read never succeeded', () => {
    assert.equal(
      lastCheckedAt([{ dataUpdatedAt: 20 }, { dataUpdatedAt: 0 }]),
      null
    );
  });
});
