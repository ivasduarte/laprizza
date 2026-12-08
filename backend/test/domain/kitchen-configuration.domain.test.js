import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/domain/domain-error.js';
import {
  validateKitchenConfigurationContent,
  createKitchenConfigurationData,
  isValidAssetReference,
  OperationalResourceType,
  PreparationStage,
  assertHistoricalRuleVersionsPreserved,
  assertHistoricalAvailabilityOverridesPreserved,
} from '../../src/domain/kitchen-configuration/kitchen-configuration.domain.js';

import validStandardLayout from './fixtures/kitchen-configurations/valid-standard-layout.json' with { type: 'json' };
import validAutomatedLine from './fixtures/kitchen-configurations/valid-automated-line.json' with { type: 'json' };
import invalidMissingDimensions from './fixtures/kitchen-configurations/invalid-missing-dimensions.json' with { type: 'json' };
import invalidNegativeScale from './fixtures/kitchen-configurations/invalid-negative-scale.json' with { type: 'json' };
import invalidDuplicateIds from './fixtures/kitchen-configurations/invalid-duplicate-ids.json' with { type: 'json' };
import { perimeterWalls } from '../support/kitchen-walls.js';

test('validateKitchenConfigurationContent accepts valid configurations', () => {
  assert.doesNotThrow(() => validateKitchenConfigurationContent(validStandardLayout));
  assert.doesNotThrow(() => validateKitchenConfigurationContent(validAutomatedLine));
});

test('validateKitchenConfigurationContent rejects missing required properties', () => {
  assert.throws(
    () => validateKitchenConfigurationContent(invalidMissingDimensions),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(err.message.includes('dimensions'));
      assert.ok(err.message.includes('required') || err.message.includes('must have'));
      return true;
    },
  );
});

test('validateKitchenConfigurationContent rejects negative scales (schema validation)', () => {
  assert.throws(
    () => validateKitchenConfigurationContent(invalidNegativeScale),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(err.message.includes('scale'));
      return true;
    },
  );
});

/** The valid standard layout with other kitchen dimensions. */
const withDimensions = (dimensions) => ({
  ...validStandardLayout,
  dimensions: { ...validStandardLayout.dimensions, ...dimensions },
});

test('validateKitchenConfigurationContent rejects kitchen dimensions <= 0', () => {
  for (const value of [0, -5]) {
    for (const side of ['width', 'length', 'height']) {
      assert.throws(
        () => validateKitchenConfigurationContent(withDimensions({ [side]: value })),
        (err) => {
          assert.ok(err instanceof DomainError);
          assert.deepEqual(err.details, [`.dimensions.${side} should be > 0`]);
          return true;
        },
        `${side} = ${value}`,
      );
    }
  }
});

test('validateKitchenConfigurationContent rejects width/length above 50 m and height above 5 m, all at once', () => {
  assert.throws(
    () =>
      validateKitchenConfigurationContent(withDimensions({ width: 50.1, length: 60, height: 5.1 })),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.deepEqual(err.details, [
        '.dimensions.width should be <= 50',
        '.dimensions.length should be <= 50',
        '.dimensions.height should be <= 5',
      ]);
      return true;
    },
  );
});

test('validateKitchenConfigurationContent accepts the maximum dimensions (50 x 50 x 5 m)', () => {
  assert.doesNotThrow(() =>
    validateKitchenConfigurationContent(withDimensions({ width: 50, length: 50, height: 5 })),
  );
});

test('validateKitchenConfigurationContent rejects duplicate element IDs (domain validation)', () => {
  assert.throws(
    () => validateKitchenConfigurationContent(invalidDuplicateIds),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(err.message.includes("/elements/1/id duplicate element id 'duplicate-id-01'"));
      return true;
    },
  );
});

test('createKitchenConfigurationData creates the aggregate with normalized data', () => {
  const data = createKitchenConfigurationData('  Main Kitchen ', validStandardLayout, true);

  assert.equal(data.name, 'Main Kitchen');
  assert.equal(data.isActive, true);
  assert.deepEqual(data.content, validStandardLayout);
});

test('createKitchenConfigurationData rejects missing or blank names', () => {
  const invalidNames = ['', '   ', null, undefined, 123];

  for (const name of invalidNames) {
    assert.throws(
      () => createKitchenConfigurationData(name, validStandardLayout),
      (err) => {
        assert.ok(err instanceof DomainError);
        assert.ok(err.message.includes('Name is required and cannot be empty'));
        return true;
      },
    );
  }
});

// --- Asset reference rules (ADR-0026: absolute http(s) URL or root-relative path) ---

const TEXTURED = {
  colorMap: '/textures/metal_plate/diffuse.jpg',
  normalMap: '/textures/metal_plate/normal.jpg',
};

const buildContent = (elementOverrides = {}) => ({
  dimensions: { width: 10, length: 15, height: 3 },
  walls: perimeterWalls({ width: 10, length: 15, height: 3 }),
  floor: { material: TEXTURED },
  elements: [
    {
      id: 'oven-01',
      type: 'equipment',
      modelReference: '/assets/models/oven.gltf',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      material: TEXTURED,
      ...elementOverrides,
    },
    {
      id: 'station-01',
      type: 'equipment',
      modelReference: '/assets/models/station.gltf',
      position: { x: 1, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      material: TEXTURED,
    },
    {
      id: 'station-02',
      type: 'equipment',
      modelReference: '/assets/models/station.gltf',
      position: { x: 2, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      material: TEXTURED,
    },
    {
      id: 'oven-02',
      type: 'equipment',
      modelReference: '/assets/models/oven.gltf',
      position: { x: -2, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      material: TEXTURED,
    },
  ],
});

test('isValidAssetReference accepts http(s) URLs and root-relative paths only', () => {
  const valid = [
    '/assets/oven.gltf',
    'https://cdn.laprizza.pt/oven.gltf',
    'http://localhost:3000/a.glb',
  ];
  const invalid = [
    'assets/oven.gltf',
    '//evil.example/x.gltf',
    'javascript:alert(1)',
    'data:text/plain,x',
    'file:///etc/passwd',
    '',
    '   ',
    null,
    undefined,
    42,
  ];

  for (const ref of valid) assert.equal(isValidAssetReference(ref), true, ref);
  for (const ref of invalid) assert.equal(isValidAssetReference(ref), false, String(ref));
});

test('validateKitchenConfigurationContent accepts an absolute URL as modelReference', () => {
  const content = buildContent({ modelReference: 'https://cdn.laprizza.pt/models/oven.gltf' });
  assert.doesNotThrow(() => validateKitchenConfigurationContent(content));
});

test('validateKitchenConfigurationContent accepts a procedural element without modelReference', () => {
  const content = buildContent();
  delete content.elements[0].modelReference;
  assert.doesNotThrow(() => validateKitchenConfigurationContent(content));
});

test('validateKitchenConfigurationContent rejects an empty modelReference when present', () => {
  assert.throws(
    () => validateKitchenConfigurationContent(buildContent({ modelReference: '' })),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(err.details.some((d) => d.startsWith('/elements/0/modelReference')));
      return true;
    },
  );
});

test('validateKitchenConfigurationContent rejects a relative modelReference and reports its path in details', () => {
  assert.throws(
    () => validateKitchenConfigurationContent(buildContent({ modelReference: 'models/oven.gltf' })),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.deepEqual(err.details, [
        '/elements/0/modelReference must be an absolute http(s) URL or a root-relative path',
      ]);
      return true;
    },
  );
});

test('validateKitchenConfigurationContent rejects invalid texture references', () => {
  const content = buildContent({
    material: { color: '#aabbcc', normalMap: 'javascript:alert(1)' },
  });
  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(err.details.some((d) => d.startsWith('/elements/0/material/normalMap')));
      return true;
    },
  );
});

test('validateKitchenConfigurationContent reports every domain violation at once', () => {
  const content = buildContent();
  content.elements.push({ ...content.elements[0], modelReference: 'bad' });

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.equal(err.details.length, 2);
      assert.ok(err.details[0].startsWith("/elements/4/id duplicate element id 'oven-01'"));
      assert.ok(err.details[1].startsWith('/elements/4/modelReference'));
      return true;
    },
  );
});

test('validateKitchenConfigurationContent exposes schema violations in details', () => {
  assert.throws(
    () => validateKitchenConfigurationContent({ elements: [] }),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(Array.isArray(err.details) && err.details.length > 0);
      return true;
    },
  );
});

test('WEB04/VIS04: every object and the floor need textures (colorMap + detail map)', () => {
  const content = buildContent({ material: undefined });
  delete content.elements[0].material;
  content.floor = { material: { color: '#ffffff' } };
  content.elements.push({
    ...buildContent().elements[0],
    id: 'flat',
    material: { colorMap: '/t/c.jpg' },
  });

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err.details.some((d) => d.startsWith('/elements/0/material is required')));
      assert.ok(err.details.some((d) => d.startsWith('/elements/4/material must include')));
      assert.ok(err.details.some((d) => d.startsWith('/floor/material must have textures')));
      return true;
    },
  );
});

test('WEB04: positions, sizes and the assembly line placement must be inside the kitchen', () => {
  const content = buildContent({
    position: { x: 5.5, y: -1, z: 0 },
    scale: { x: 11, y: 1, z: 1 },
  });
  content.assemblyLine = {
    configurationId: 'a'.repeat(24),
    position: { x: 0, y: 0, z: 8 },
    rotation: { x: 0, y: 0, z: 0 },
  };
  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.deepEqual(err.details, [
        '/elements/0/position/x must be between -5 and 5 (inside the kitchen)',
        '/elements/0/position/y must be between 0 and 3 (inside the kitchen)',
        '/elements/0/scale/x must be at most 10 (the size of the kitchen)',
        '/assemblyLine/position/z must be between -7.5 and 7.5 (inside the kitchen)',
      ]);
      return true;
    },
  );
  assert.doesNotThrow(() =>
    validateKitchenConfigurationContent(buildContent({ position: { x: -5, y: 3, z: 7.5 } })),
  );
});

test('kitchen furniture model (VIS03): known models are accepted, unknown ones rejected', () => {
  const content = (model) => ({
    dimensions: { width: 10, length: 15, height: 3 },
    walls: perimeterWalls({ width: 10, length: 15, height: 3 }),
    floor: { material: TEXTURED },
    elements: [
      {
        id: 'fridge-01',
        type: 'decoration',
        model,
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 90, z: 0 },
        scale: { x: 0.9, y: 2, z: 0.8 },
        material: TEXTURED,
      },
    ],
  });
  assert.doesNotThrow(() => validateKitchenConfigurationContent(content('fridge')));
  assert.throws(() => validateKitchenConfigurationContent(content('spaceship')), DomainError);
});

test('walls are required: a kitchen without walls or with an empty list is rejected', () => {
  const content = buildContent();
  delete content.walls;
  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => err instanceof DomainError && err.details.some((d) => d.includes('walls')),
  );
  assert.throws(
    () => validateKitchenConfigurationContent({ ...buildContent(), walls: [] }),
    (err) => err instanceof DomainError && err.details[0].includes('.walls'),
  );
});

test('walls: thickness above 1 m and unknown properties are schema violations', () => {
  const [wall] = buildContent().walls;
  assert.throws(
    () =>
      validateKitchenConfigurationContent({
        ...buildContent(),
        walls: [{ ...wall, thickness: 1.5 }],
      }),
    (err) => err.details.some((d) => d.includes('thickness should be <= 1')),
  );
  assert.throws(
    () =>
      validateKitchenConfigurationContent({
        ...buildContent(),
        walls: [{ ...wall, start: { x: 0, y: 1, z: 0 } }],
      }),
    DomainError,
  );
});

test('walls: every domain violation is reported at once with its path', () => {
  const [wall] = buildContent().walls;
  const content = {
    ...buildContent(),
    walls: [
      {
        ...wall,
        id: 'w',
        start: { x: -6, z: 0 },
        end: { x: -6, z: 0 },
        height: 4,
        material: undefined,
      },
      { ...wall, id: 'w' },
    ],
  };
  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.deepEqual(err.details, [
        '/walls/0/end must be different from start (the wall needs a length)',
        '/walls/0/start/x must be between -5.1 and 5.1 (inside the kitchen)',
        '/walls/0/end/x must be between -5.1 and 5.1 (inside the kitchen)',
        '/walls/0/height must be at most 3 (the height of the kitchen)',
        '/walls/0/material is required: every object needs textures (colorMap and a roughnessMap, bumpMap or normalMap)',
        "/walls/1/id duplicate wall id 'w'",
      ]);
      return true;
    },
  );
});

test('walls: an interior wall lower than the kitchen is accepted', () => {
  const [wall] = buildContent().walls;
  const content = buildContent();
  content.walls.push({
    ...wall,
    id: 'partition',
    start: { x: 0, z: -2 },
    end: { x: 0, z: 3 },
    height: 1.2,
  });
  assert.doesNotThrow(() => validateKitchenConfigurationContent(content));
});

test('walls: the centre line may be up to half the thickness outside the floor, not more', () => {
  const [wall] = buildContent().walls;
  const at = (x) => ({
    ...buildContent(),
    walls: [{ ...wall, start: { x, z: 0 }, end: { x, z: 5 } }],
  });
  assert.doesNotThrow(() => validateKitchenConfigurationContent(at(5.1)));
  assert.throws(() => validateKitchenConfigurationContent(at(5.2)), DomainError);
});

test('BCK13.1: accepts configurable assembly employees and ovens mapped to 3D elements', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'assembler-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
      {
        id: 'assembler-2',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: false,
        elementId: 'station-02',
      },
      {
        id: 'oven-main',
        type: OperationalResourceType.OVEN,
        capacity: 4,
        availability: true,
        elementId: 'oven-01',
      },
      {
        id: 'oven-secondary',
        type: OperationalResourceType.OVEN,
        capacity: 2,
        availability: true,
        elementId: 'oven-02',
      },
    ],
  };

  assert.doesNotThrow(() => validateKitchenConfigurationContent(content));
});

test('BCK13.1: requires elementId and accepts elementId mapped to the placed assembly line configuration', () => {
  const missingElementId = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'oven-no-el',
        type: OperationalResourceType.OVEN,
        capacity: 4,
        availability: true,
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(missingElementId),
    (err) => err instanceof DomainError && err.details.some((d) => d.includes('elementId')),
  );

  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'oven-line',
        type: OperationalResourceType.OVEN,
        capacity: 6,
        availability: true,
        elementId: 'line-oven-01',
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.deepEqual(err.details, [
        "/operationalResources/0/elementId references unknown 3D element 'line-oven-01'",
      ]);
      return true;
    },
  );

  assert.doesNotThrow(() =>
    validateKitchenConfigurationContent(content, {
      assemblyLineElementIds: ['line-oven-01'],
    }),
  );
});

test('BCK13.1: rejects finishing employees and invalid resource types', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'finisher-1',
        type: 'FINISHING_EMPLOYEE',
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(err.details.some((d) => d.includes('operationalResources')));
      return true;
    },
  );
});

test('BCK13.1: rejects duplicate resource IDs, invalid capacities and unknown 3D elements', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'emp-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 2,
        availability: true,
        elementId: 'station-01',
      },
      {
        id: 'emp-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: true,
        elementId: 'missing-3d-object',
      },
      {
        id: '   ',
        type: OperationalResourceType.OVEN,
        capacity: 3,
        availability: true,
        elementId: 'oven-01',
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.deepEqual(err.details, [
        '/operationalResources/0/capacity must be 1 for ASSEMBLY_EMPLOYEE',
        "/operationalResources/1/id duplicate operational resource id 'emp-1'",
        "/operationalResources/1/elementId references unknown 3D element 'missing-3d-object'",
        '/operationalResources/2/id must be a non-blank string',
      ]);
      return true;
    },
  );
});

test('BCK13.2: accepts valid preparation definitions with precedence and BOM componentTypeIds', () => {
  const doughTypeId = '65231abcd345678901234561';
  const toppingTypeId = '65231abcd345678901234562';

  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'assembler-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
      {
        id: 'oven-1',
        type: OperationalResourceType.OVEN,
        capacity: 4,
        availability: true,
        elementId: 'oven-01',
      },
    ],
    preparationDefinitions: [
      {
        id: 'prep-dough',
        name: 'Dough Stretching',
        stage: PreparationStage.ASSEMBLY,
        requiredResourceType: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        resourceIds: ['assembler-1'],
        componentTypeIds: [doughTypeId],
      },
      {
        id: 'prep-toppings',
        name: 'Sauce, Cheese & Toppings',
        stage: PreparationStage.ASSEMBLY,
        requiredResourceType: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        componentTypeIds: [toppingTypeId],
        dependsOn: ['prep-dough'],
      },
      {
        id: 'prep-bake',
        name: 'Wood-Fired Baking',
        stage: PreparationStage.COOKING,
        requiredResourceType: OperationalResourceType.OVEN,
        resourceIds: ['oven-1'],
        dependsOn: ['prep-toppings'],
      },
    ],
  };

  assert.doesNotThrow(() =>
    validateKitchenConfigurationContent(content, {
      validComponentTypeIds: [doughTypeId, toppingTypeId],
    }),
  );
});

test('BCK13.2: rejects missing operational resources or incompatible resource types', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'assembler-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
    ],
    preparationDefinitions: [
      {
        id: 'prep-bake',
        name: 'Baking',
        stage: PreparationStage.COOKING,
        requiredResourceType: OperationalResourceType.OVEN,
        resourceIds: ['assembler-1'],
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(
        err.details.includes(
          "/preparationDefinitions/0/requiredResourceType missing operational resource of type 'OVEN' in kitchen configuration",
        ),
      );
      assert.ok(
        err.details.includes(
          "/preparationDefinitions/0/resourceIds/0 resource 'assembler-1' has type 'ASSEMBLY_EMPLOYEE', expected 'OVEN'",
        ),
      );
      return true;
    },
  );
});

test('BCK13.2: rejects self-dependencies, unknown dependencies and dependency cycles', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'assembler-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
    ],
    preparationDefinitions: [
      {
        id: 'step-a',
        name: 'Step A',
        stage: PreparationStage.ASSEMBLY,
        requiredResourceType: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        dependsOn: ['step-b'],
      },
      {
        id: 'step-b',
        name: 'Step B',
        stage: PreparationStage.ASSEMBLY,
        requiredResourceType: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        dependsOn: ['step-a', 'missing-step'],
      },
      {
        id: 'step-self',
        name: 'Self Step',
        stage: PreparationStage.ASSEMBLY,
        requiredResourceType: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        dependsOn: ['step-self'],
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.ok(
        err.details.some((d) =>
          d.includes(
            "/preparationDefinitions/1/dependsOn/1 references unknown preparation definition 'missing-step'",
          ),
        ),
      );
      assert.ok(
        err.details.some((d) =>
          d.includes(
            "/preparationDefinitions/2/dependsOn/0 preparation step 'step-self' cannot depend on itself",
          ),
        ),
      );
      assert.ok(err.details.some((d) => d.includes('impossible dependency cycle detected')));
      return true;
    },
  );
});

const sampleAssemblyRule = {
  doughBaseSeconds: 10,
  doughPerUnitSeconds: 5,
  sauceBaseSeconds: 8,
  saucePerDoughUnitSeconds: 4,
  perToppingOrCheeseEntrySeconds: 6,
};

const sampleCookingRule = {
  baseDurationSeconds: 90,
  perDoughUnitSeconds: 30,
  perToppingEntrySeconds: 15,
};

test('BCK13.3: accepts versioned size rules with assemblyRule and cookingRule (A6: BOM units derived from catalog)', () => {
  const sizeId = '65231abcd345678901234571';

  const content = {
    ...buildContent(),
    preparationRuleVersions: [
      {
        version: 1,
        effectiveFrom: '2026-04-01T08:00:00.000Z',
        notes: 'Baseline timing rules',
        sizeRules: [
          {
            pizzaSizeId: sizeId,
            assemblyRule: sampleAssemblyRule,
            cookingRule: sampleCookingRule,
          },
        ],
      },
    ],
  };

  assert.doesNotThrow(() =>
    validateKitchenConfigurationContent(content, {
      validPizzaSizeIds: [sizeId],
    }),
  );
});

test('BCK13.3: rejects duplicate pizzaSizeId in sizeRules and non-increasing version numbers', () => {
  const validSizeId = '65231abcd345678901234571';
  const missingSizeId = '65231abcd345678901234599';

  const baseRule = {
    pizzaSizeId: validSizeId,
    assemblyRule: sampleAssemblyRule,
    cookingRule: sampleCookingRule,
  };

  const content = {
    ...buildContent(),
    preparationRuleVersions: [
      { version: 2, effectiveFrom: '2026-04-01T08:00:00.000Z', sizeRules: [baseRule] },
      {
        version: 2,
        effectiveFrom: '2026-04-02T08:00:00.000Z',
        sizeRules: [
          baseRule,
          baseRule,
          {
            ...baseRule,
            pizzaSizeId: missingSizeId,
          },
        ],
      },
    ],
  };

  assert.throws(
    () =>
      validateKitchenConfigurationContent(content, {
        validPizzaSizeIds: [validSizeId],
      }),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.deepEqual(err.details, [
        "/preparationRuleVersions/1/version duplicate rule version '2'",
        `/preparationRuleVersions/1/sizeRules/1/pizzaSizeId duplicate pizzaSizeId '${validSizeId}'`,
        `/preparationRuleVersions/1/sizeRules/2/pizzaSizeId references unknown pizza size '${missingSizeId}'`,
      ]);
      return true;
    },
  );
});

test('BCK13.3: prevents mutating or deleting historical preparation rule versions', () => {
  const v1 = {
    version: 1,
    effectiveFrom: '2026-04-01T08:00:00.000Z',
    sizeRules: [
      {
        pizzaSizeId: '65231abcd345678901234571',
        assemblyRule: sampleAssemblyRule,
        cookingRule: sampleCookingRule,
      },
    ],
  };

  assert.throws(() => assertHistoricalRuleVersionsPreserved([v1], []), /cannot be deleted/);

  assert.throws(
    () =>
      assertHistoricalRuleVersionsPreserved(
        [v1],
        [{ ...v1, notes: 'Tampered historical version' }],
      ),
    /immutable/,
  );
});

test('BCK13.4: accepts valid resource availability overrides with effectiveAt, intervals and partial effectiveCapacity', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'assembler-1',
        type: OperationalResourceType.ASSEMBLY_EMPLOYEE,
        capacity: 1,
        availability: true,
        elementId: 'station-01',
      },
      {
        id: 'oven-1',
        type: OperationalResourceType.OVEN,
        capacity: 4,
        availability: true,
        elementId: 'oven-01',
      },
    ],
    resourceAvailabilityOverrides: [
      {
        id: 'avail-1',
        resourceId: 'assembler-1',
        available: false,
        reason: 'Employee absence',
        effectiveAt: '2026-04-10T12:00:00.000Z',
        recordedBy: '65231abcd345678901234500',
        recordedAt: '2026-04-10T09:00:00.000Z',
      },
      {
        id: 'avail-2',
        resourceId: 'oven-1',
        available: true,
        effectiveCapacity: 2,
        reason: 'Half of oven deck under cleaning',
        startAt: '2026-04-10T15:00:00.000Z',
        endAt: '2026-04-10T16:30:00.000Z',
      },
    ],
  };

  assert.doesNotThrow(() => validateKitchenConfigurationContent(content));
});

test('BCK13.4: rejects unknown resources, invalid effectiveCapacity, missing timestamps/intervals and blank reasons', () => {
  const content = {
    ...buildContent(),
    operationalResources: [
      {
        id: 'oven-1',
        type: OperationalResourceType.OVEN,
        capacity: 4,
        availability: true,
        elementId: 'oven-01',
      },
    ],
    resourceAvailabilityOverrides: [
      {
        id: 'avail-bad-1',
        resourceId: 'unknown-resource',
        available: false,
        reason: '   ',
      },
      {
        id: 'avail-bad-2',
        resourceId: 'oven-1',
        available: false,
        effectiveCapacity: 6,
        reason: 'Maintenance',
        startAt: '2026-04-10T16:00:00.000Z',
        endAt: '2026-04-10T15:00:00.000Z',
      },
    ],
  };

  assert.throws(
    () => validateKitchenConfigurationContent(content),
    (err) => {
      assert.ok(err instanceof DomainError);
      assert.deepEqual(err.details, [
        "/resourceAvailabilityOverrides/0/resourceId references unknown operational resource 'unknown-resource'",
        '/resourceAvailabilityOverrides/0/reason is required and cannot be blank',
        '/resourceAvailabilityOverrides/0 must specify either effectiveAt or a blocking interval (startAt and endAt)',
        '/resourceAvailabilityOverrides/1/effectiveCapacity (6) cannot exceed resource capacity (4)',
        '/resourceAvailabilityOverrides/1/effectiveCapacity must be 0 when available is false',
        '/resourceAvailabilityOverrides/1/endAt must be strictly after startAt',
      ]);
      return true;
    },
  );
});

test('BCK13.4: prevents deleting or mutating historical availability override records', () => {
  const existing = [
    {
      id: 'avail-1',
      resourceId: 'oven-1',
      available: false,
      reason: 'Maintenance',
      effectiveAt: '2026-04-10T12:00:00.000Z',
    },
  ];

  assert.throws(
    () => assertHistoricalAvailabilityOverridesPreserved(existing, []),
    /cannot be deleted/,
  );

  assert.throws(
    () =>
      assertHistoricalAvailabilityOverridesPreserved(existing, [
        { ...existing[0], reason: 'Edited history' },
      ]),
    /immutable/,
  );
});
