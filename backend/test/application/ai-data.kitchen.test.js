import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSnapshot,
  buildScenarioSnapshot,
  getSnapshot,
  toSnapshotKitchenConfiguration,
} from '../../src/application/ai-data/ai-data.service.js';
import { createAiDataRepository } from '../../src/infrastructure/ai-data/ai-data.repository.js';
import { invalidate } from '../../src/infrastructure/cache/cache.js';
import { AppError } from '../../src/application/app-error.js';

// Official AI07 parameters (Sprint 3 spec pp. 19-20)
const ai07AssemblyRule = {
  doughBaseSeconds: 20,
  doughPerUnitSeconds: 5,
  sauceBaseSeconds: 10,
  saucePerDoughUnitSeconds: 3,
  perToppingOrCheeseEntrySeconds: 3,
};

// AI07 statement: 60 s for one dough unit + 10 s per additional dough unit + 5 s per topping entry.
const ai07CookingRule = {
  baseDurationSeconds: 60,
  perDoughUnitSeconds: 10,
  perToppingEntrySeconds: 5,
};

const kitchenDoc = {
  _id: '65231abcd345678901234501',
  name: 'Main Kitchen',
  isActive: true,
  content: {
    resourceConfigVersion: 2,
    resourceConfigHistory: [
      {
        version: 1,
        recordedAt: '2026-04-01T08:00:00.000Z',
        operationalResources: [
          { id: 'oven-1', type: 'OVEN', capacity: 2, availability: true, elementId: 'oven-01' },
          {
            id: 'emp-1',
            type: 'ASSEMBLY_EMPLOYEE',
            capacity: 1,
            availability: true,
            elementId: 'station-01',
          },
        ],
        preparationDefinitions: [
          {
            id: 'prep-assembly',
            name: 'Assembly',
            stage: 'ASSEMBLY',
            durationSeconds: 30,
            requiredResourceType: 'ASSEMBLY_EMPLOYEE',
            resourceIds: ['emp-1'],
            componentTypeIds: ['65231abcd345678901234561'],
            dependsOn: [],
          },
        ],
      },
      {
        version: 2,
        recordedAt: '2026-05-01T08:00:00.000Z',
        operationalResources: [
          { id: 'oven-1', type: 'OVEN', capacity: 4, availability: true, elementId: 'oven-01' },
          {
            id: 'emp-1',
            type: 'ASSEMBLY_EMPLOYEE',
            capacity: 1,
            availability: true,
            elementId: 'station-01',
          },
        ],
        preparationDefinitions: [
          {
            id: 'prep-assembly',
            name: 'Assembly',
            stage: 'ASSEMBLY',
            durationSeconds: null,
            requiredResourceType: 'ASSEMBLY_EMPLOYEE',
            resourceIds: ['emp-1'],
            componentTypeIds: ['65231abcd345678901234561'],
            dependsOn: [],
          },
          {
            id: 'prep-cooking',
            name: 'Baking',
            stage: 'COOKING',
            durationSeconds: null,
            requiredResourceType: 'OVEN',
            resourceIds: ['oven-1'],
            dependsOn: ['prep-assembly'],
          },
        ],
      },
    ],
    operationalResources: [
      { id: 'oven-1', type: 'OVEN', capacity: 4, availability: true, elementId: 'oven-01' },
      {
        id: 'emp-1',
        type: 'ASSEMBLY_EMPLOYEE',
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
    ],
    preparationDefinitions: [
      {
        id: 'prep-assembly',
        name: 'Assembly',
        stage: 'ASSEMBLY',
        durationSeconds: null,
        requiredResourceType: 'ASSEMBLY_EMPLOYEE',
        resourceIds: ['emp-1'],
        componentTypeIds: ['65231abcd345678901234561'],
        dependsOn: [],
      },
      {
        id: 'prep-cooking',
        name: 'Baking',
        stage: 'COOKING',
        durationSeconds: null,
        requiredResourceType: 'OVEN',
        resourceIds: ['oven-1'],
        dependsOn: ['prep-assembly'],
      },
    ],
    preparationRuleVersions: [
      {
        version: 1,
        effectiveFrom: '2026-04-01T08:00:00.000Z',
        sizeRules: [
          {
            pizzaSizeId: '65231abcd345678901234571',
            assemblyRule: ai07AssemblyRule,
            cookingRule: ai07CookingRule,
          },
        ],
      },
      {
        version: 2,
        effectiveFrom: '2026-05-01T08:00:00.000Z',
        sizeRules: [
          {
            pizzaSizeId: '65231abcd345678901234571',
            assemblyRule: { ...ai07AssemblyRule, doughBaseSeconds: 22 },
            cookingRule: { ...ai07CookingRule, baseDurationSeconds: 55 },
          },
        ],
      },
    ],
    resourceAvailabilityOverrides: [
      {
        id: 'avail-1',
        resourceId: 'oven-1',
        available: true,
        effectiveCapacity: 2,
        reason: 'Scheduled maintenance',
        startAt: '2026-05-02T14:00:00.000Z',
        endAt: '2026-05-02T16:00:00.000Z',
      },
    ],
  },
};

test('BCK13.5 / A6: toSnapshotKitchenConfiguration exposes resources, definitions (without durationSeconds), latest versions (without doughUnits/componentEntries) and availability constraints', () => {
  const mapped = toSnapshotKitchenConfiguration(kitchenDoc);

  assert.equal(mapped.id, '65231abcd345678901234501');
  assert.equal(mapped.name, 'Main Kitchen');
  assert.equal(mapped.resourceConfigVersion, 2);
  assert.deepEqual(
    mapped.operationalResources.map((r) => r.id),
    ['emp-1', 'oven-1'],
  );
  assert.equal(mapped.preparationDefinitions.length, 2);
  assert.equal('durationSeconds' in mapped.preparationDefinitions[0], false);
  assert.equal(mapped.activeRuleVersion.version, 2);
  assert.equal('doughUnits' in mapped.activeRuleVersion.sizeRules[0], false);
  assert.equal('componentEntries' in mapped.activeRuleVersion.sizeRules[0], false);
  assert.equal(mapped.preparationRuleVersions.length, 2);
  assert.equal(mapped.resourceAvailabilityOverrides.length, 1);
  assert.equal(mapped.resourceAvailabilityOverrides[0].effectiveCapacity, 2);
});

test('BCK13.5: selects historical resourceConfigVersion and ruleVersion and throws 404 when unknown', () => {
  const historical = toSnapshotKitchenConfiguration(kitchenDoc, {
    resourceConfigVersion: 1,
    ruleVersion: 1,
  });
  assert.equal(historical.resourceConfigVersion, 1);
  assert.equal(historical.operationalResources.find((r) => r.id === 'oven-1').capacity, 2);
  assert.equal(historical.preparationDefinitions.length, 1);
  assert.equal('durationSeconds' in historical.preparationDefinitions[0], false);
  assert.equal(historical.activeRuleVersion.version, 1);

  assert.throws(
    () => toSnapshotKitchenConfiguration(kitchenDoc, { ruleVersion: 99 }),
    (err) => err instanceof AppError && err.status === 404,
  );

  assert.throws(
    () => toSnapshotKitchenConfiguration(kitchenDoc, { resourceConfigVersion: 99 }),
    (err) => err instanceof AppError && err.status === 404,
  );
});

test('BCK13.5 / N4: buildSnapshot and buildScenarioSnapshot include kitchenConfiguration, meta.sources.kitchenConfiguration and product componentCategory', () => {
  const baseInputs = {
    products: [
      {
        _id: '65231abcd345678901234580',
        name: 'Gluten-Free Dough',
        sellable: false,
        stockControlled: true,
        pizzaComponentTypeId: {
          _id: '65231abcd345678901234561',
          name: 'Massa Especial',
          systemKey: 'BASE_DOUGH',
        },
      },
    ],
    sizes: [],
    pizzas: [],
    stock: [],
    forecast: null,
    scenario: null,
    kitchenConfiguration: kitchenDoc,
  };

  const liveSnapshot = buildSnapshot(baseInputs, new Date('2026-05-02T10:00:00.000Z'));
  assert.equal(liveSnapshot.products[0].isPizzaComponent, true);
  assert.equal(liveSnapshot.products[0].componentCategory, 'BASE_DOUGH');
  assert.equal(liveSnapshot.kitchenConfiguration.id, '65231abcd345678901234501');
  assert.equal(liveSnapshot.meta.sources.kitchenConfiguration.resourceConfigVersion, 2);
  assert.equal(liveSnapshot.meta.sources.kitchenConfiguration.ruleVersion, 2);

  const scenarioSnapshot = buildScenarioSnapshot(
    {
      ...baseInputs,
      scenario: { code: 'SCEN-01', name: 'Peak', version: 1, stock: [], orders: [] },
    },
    'scenario',
    new Date('2026-05-02T10:00:00.000Z'),
  );
  assert.equal(scenarioSnapshot.kitchenConfiguration.id, '65231abcd345678901234501');
  assert.equal(scenarioSnapshot.meta.sources.kitchenConfiguration.resourceConfigVersion, 2);
  assert.equal(scenarioSnapshot.meta.sources.kitchenConfiguration.ruleVersion, 2);
});

test('AI07 timing parameters stored in snapshot reproduce the specification examples (55s/80s, 58s/85s, 63s/90s)', () => {
  const mapped = toSnapshotKitchenConfiguration(kitchenDoc, { ruleVersion: 1 });
  const { assemblyRule, cookingRule } = mapped.activeRuleVersion.sizeRules[0];

  const computeDurations = ({ doughUnits, cheeseEntries, toppingEntries }) => {
    const assemblySeconds =
      assemblyRule.doughBaseSeconds +
      assemblyRule.doughPerUnitSeconds * doughUnits +
      assemblyRule.sauceBaseSeconds +
      assemblyRule.saucePerDoughUnitSeconds * doughUnits +
      assemblyRule.perToppingOrCheeseEntrySeconds * (cheeseEntries + toppingEntries);

    const cookingSeconds =
      cookingRule.baseDurationSeconds +
      cookingRule.perDoughUnitSeconds * (doughUnits - 1) +
      cookingRule.perToppingEntrySeconds * toppingEntries;

    return { assemblySeconds, cookingSeconds };
  };

  // Example 1: 2 dough units, sauce, 1 cheese entry, 2 topping entries -> 55s assembly, 80s cooking
  assert.deepEqual(computeDurations({ doughUnits: 2, cheeseEntries: 1, toppingEntries: 2 }), {
    assemblySeconds: 55,
    cookingSeconds: 80,
  });

  // Example 2: +1 extra topping entry (3 toppings) -> 58s assembly, 85s cooking
  assert.deepEqual(computeDurations({ doughUnits: 2, cheeseEntries: 1, toppingEntries: 3 }), {
    assemblySeconds: 58,
    cookingSeconds: 85,
  });

  // Example 3: 3 dough units, 1 cheese entry, 2 topping entries -> 63s assembly, 90s cooking
  assert.deepEqual(computeDurations({ doughUnits: 3, cheeseEntries: 1, toppingEntries: 2 }), {
    assemblySeconds: 63,
    cookingSeconds: 90,
  });
});

test('createAiDataRepository populates componentCategory on products in getSnapshot', async () => {
  await invalidate('ai-data');

  const leanQuery = (rows) => ({
    sort: () => ({ lean: async () => rows[0] ?? null }),
    lean: async () => rows,
  });

  const realRepo = createAiDataRepository({
    productModel: {
      find: () =>
        leanQuery([
          {
            _id: 'prod-dough-1',
            name: 'Classic Dough',
            sellable: false,
            stockControlled: true,
            pizzaComponentTypeId: 'type-dough',
            sizeConfigurations: [{ pizzaSizeId: 'size-m', stockUnitsConsumed: 2 }],
          },
          {
            _id: 'prod-sauce-1',
            name: 'Tomato Sauce',
            sellable: false,
            stockControlled: true,
            pizzaComponentTypeId: 'type-sauce',
            sizeConfigurations: [{ pizzaSizeId: 'size-m', stockUnitsConsumed: 1 }],
          },
        ]),
    },
    pizzaComponentTypeModel: {
      find: () =>
        leanQuery([
          { _id: 'type-dough', name: 'Massa', systemKey: 'BASE_DOUGH', assemblyOrder: 1 },
          { _id: 'type-sauce', name: 'Molho', systemKey: 'BASE_SAUCE', assemblyOrder: 2 },
        ]),
    },
    sizeModel: { find: () => leanQuery([{ _id: 'size-m', name: 'Medium' }]) },
    predefinedPizzaModel: { find: () => leanQuery([]) },
    stockModel: { find: () => leanQuery([]) },
    forecastModel: { findOne: () => leanQuery([]) },
    supplierScenarioModel: { findOne: () => leanQuery([]) },
    aiScenarioRepository: { findActiveByCode: async () => null },
    kitchenConfigurationModel: {
      findOne: () => ({ lean: async () => kitchenDoc }),
      findById: () => ({ lean: async () => kitchenDoc }),
    },
  });

  const snapshot = await getSnapshot(realRepo, () => new Date('2026-05-02T10:00:00.000Z'));

  assert.deepEqual(
    snapshot.products.map((p) => ({
      id: p.id,
      pizzaComponentTypeId: p.pizzaComponentTypeId,
      componentCategory: p.componentCategory,
    })),
    [
      {
        id: 'prod-dough-1',
        pizzaComponentTypeId: 'type-dough',
        componentCategory: 'BASE_DOUGH',
      },
      {
        id: 'prod-sauce-1',
        pizzaComponentTypeId: 'type-sauce',
        componentCategory: 'BASE_SAUCE',
      },
    ],
  );
});
