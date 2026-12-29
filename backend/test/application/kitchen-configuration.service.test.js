import test from 'node:test';
import assert from 'node:assert/strict';
import PizzaComponentType from '../../src/infrastructure/pizza-component-type/pizza-component-type.model.js';
import { AppError } from '../../src/application/app-error.js';
import * as service from '../../src/application/kitchen-configuration/kitchen-configuration.service.js';
import * as assemblyLineService from '../../src/application/assembly-line-configuration/assembly-line-configuration.service.js';
import * as componentTypeService from '../../src/application/pizza-component-type/pizza-component-type.service.js';
import { getSnapshot } from '../../src/application/ai-data/ai-data.service.js';
import { perimeterWalls } from '../support/kitchen-walls.js';

const mockRepo = {
  list: async () => [],
  findById: async () => null,
  create: async () => null,
  update: async () => null,
  appendAvailabilityOverrideAtomic: async () => null,
  remove: async () => null,
  getActive: async () => null,
  activateAtomic: async () => null,
};

const validContent = {
  dimensions: { width: 10, length: 10, height: 3 },
  walls: perimeterWalls({ width: 10, length: 10, height: 3 }),
  floor: {
    material: {
      colorMap: '/textures/tiled_floor_001/diffuse.jpg',
      normalMap: '/textures/tiled_floor_001/normal.jpg',
    },
  },
  elements: [
    {
      id: 'oven-01',
      type: 'equipment',
      modelReference: '/assets/models/oven.gltf',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      material: {
        colorMap: '/textures/metal_plate/diffuse.jpg',
        normalMap: '/textures/metal_plate/normal.jpg',
      },
    },
  ],
};

test('createConfiguration throws 400 for invalid content', async () => {
  await assert.rejects(
    async () => await service.createConfiguration({ name: 'Test', content: {} }, mockRepo),
    (err) => err instanceof AppError && err.status === 400,
  );
});

test('createConfiguration saves valid configuration and returns DTO', async (t) => {
  const createdEntity = { _id: '123', name: 'Test', content: validContent, isActive: false };
  t.mock.method(mockRepo, 'create', async () => createdEntity);

  const dto = await service.createConfiguration({ name: 'Test', content: validContent }, mockRepo);

  assert.equal(dto.id, '123');
  assert.equal(dto.isActive, false);
});

test('removeConfiguration throws 409 if configuration is active', async (t) => {
  const activeEntity = { _id: '123', isActive: true };
  t.mock.method(mockRepo, 'findById', async () => activeEntity);

  await assert.rejects(
    async () => await service.removeConfiguration('123', mockRepo),
    (err) => err instanceof AppError && err.status === 409,
  );
});

test('updateConfiguration validates new content before saving', async (t) => {
  const entity = { _id: '123', __v: 0, isActive: true, content: validContent };
  t.mock.method(mockRepo, 'findById', async () => entity);

  await assert.rejects(
    async () => await service.updateConfiguration('123', { content: { bad: 'data' } }, mockRepo),
    (err) => err instanceof AppError && err.status === 400,
  );
});

test('N3: updateConfiguration throws 409 when a concurrent update bumps __v', async (t) => {
  const entity = { _id: '123', __v: 1, name: 'Old', isActive: false, content: validContent };
  t.mock.method(mockRepo, 'findById', async () => entity);
  t.mock.method(mockRepo, 'update', async () => null);

  await assert.rejects(
    async () => await service.updateConfiguration('123', { name: 'New' }, mockRepo),
    (err) =>
      err instanceof AppError &&
      err.status === 409 &&
      err.code === 'KITCHEN_CONFIGURATION_UPDATE_CONFLICT',
  );
});

test('WEB10: a layout change makes a new layout version and leaves the resource version', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => ({ _id: '123', content: validContent }));
  const update = t.mock.method(mockRepo, 'update', async (id, data) => ({ _id: id, ...data }));
  const [oven] = validContent.elements;
  const moved = { ...validContent, elements: [{ ...oven, position: { x: 2, y: 0, z: 0 } }] };

  await service.updateConfiguration(
    '123',
    { content: { ...moved, layoutVersion: 50, layoutHistory: [] } },
    mockRepo,
    undefined,
    undefined,
    undefined,
    undefined,
    async () => {},
  );

  const { content } = update.mock.calls[0].arguments[1];
  assert.equal(content.resourceConfigVersion, 1);
  assert.equal(content.layoutVersion, 2);
  assert.deepEqual(
    content.layoutHistory.map(({ version, elements }) => [version, elements[0].position.x]),
    [
      [1, 0],
      [2, 2],
    ],
  );
  assert.deepEqual(content.layoutHistory[0].walls, validContent.walls);
});

test('validateConfigurationContent validates dry-run data', async () => {
  const result = await service.validateConfigurationContent(validContent);
  assert.equal(result.valid, true);

  await assert.rejects(
    async () => await service.validateConfigurationContent({ bad: 'data' }),
    (err) => err instanceof AppError && err.status === 400,
  );
});

test('getActiveConfiguration throws 404 explicitly if no configuration is active (ADR-0030)', async (t) => {
  t.mock.method(mockRepo, 'getActive', async () => null);

  await assert.rejects(
    async () => await service.getActiveConfiguration(mockRepo),
    (err) => err instanceof AppError && err.status === 404,
  );
});

test('activateConfiguration throws 404 if target does not exist', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => null);

  await assert.rejects(
    async () => await service.activateConfiguration('999', mockRepo),
    (err) => err instanceof AppError && err.status === 404,
  );
});

test('activateConfiguration maps an unexpected atomic failure to a generic 500 without leaking internals', async (t) => {
  const entity = { _id: '123', isActive: false };
  t.mock.method(mockRepo, 'findById', async () => entity);
  t.mock.method(mockRepo, 'activateAtomic', async () => {
    throw new Error('Transaction failed: secret-host:27017');
  });

  await assert.rejects(
    async () => await service.activateConfiguration('123', mockRepo),
    (err) =>
      err instanceof AppError &&
      err.status === 500 &&
      err.message === 'Activation failed.' &&
      !err.message.includes('secret-host'),
  );
});

test('activateConfiguration maps duplicate key (11000) and write conflict (112) to 409', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => ({ _id: '123', isActive: false }));

  for (const code of [11000, 112]) {
    t.mock.method(mockRepo, 'activateAtomic', async () => {
      const error = new Error('conflict');
      error.code = code;
      throw error;
    });

    await assert.rejects(
      async () => await service.activateConfiguration('123', mockRepo),
      (err) =>
        err instanceof AppError &&
        err.status === 409 &&
        err.message === 'Another activation is in progress.',
    );
  }
});

test('activateConfiguration maps a TransientTransactionError label to 409', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => ({ _id: '123', isActive: false }));
  t.mock.method(mockRepo, 'activateAtomic', async () => {
    const error = new Error('transient');
    error.hasErrorLabel = (label) => label === 'TransientTransactionError';
    throw error;
  });

  await assert.rejects(
    async () => await service.activateConfiguration('123', mockRepo),
    (err) => err instanceof AppError && err.status === 409,
  );
});

test('activateConfiguration maps a target deleted during the transaction to 404', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => ({ _id: '123', isActive: false }));
  t.mock.method(mockRepo, 'activateAtomic', async () => {
    const error = new Error('Configuration not found during activation');
    error.code = 'ACTIVATION_TARGET_NOT_FOUND';
    throw error;
  });

  await assert.rejects(
    async () => await service.activateConfiguration('123', mockRepo),
    (err) => err instanceof AppError && err.status === 404,
  );
});

test('activateConfiguration returns 500 when the repository returns nothing', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => ({ _id: '123', isActive: false }));
  t.mock.method(mockRepo, 'activateAtomic', async () => null);

  await assert.rejects(
    async () => await service.activateConfiguration('123', mockRepo),
    (err) => err instanceof AppError && err.status === 500,
  );
});

test('activateConfiguration is idempotent for an already active configuration', async (t) => {
  t.mock.method(mockRepo, 'findById', async () => ({ _id: '123', isActive: true }));
  const activate = t.mock.method(mockRepo, 'activateAtomic', async () => null);

  const dto = await service.activateConfiguration('123', mockRepo);

  assert.equal(dto.isActive, true);
  assert.equal(activate.mock.callCount(), 0);
});

test('createConfiguration forwards the property paths as AppError details (400)', async () => {
  const badContent = {
    dimensions: { width: 10, length: 10, height: 3 },
    walls: perimeterWalls({ width: 10, length: 10, height: 3 }),
    floor: {
      material: {
        colorMap: '/textures/tiled_floor_001/diffuse.jpg',
        normalMap: '/textures/tiled_floor_001/normal.jpg',
      },
    },
    elements: [],
  };
  badContent.elements.push({
    id: 'a',
    type: 'equipment',
    modelReference: 'relative/path.gltf',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
  });

  await assert.rejects(
    async () => await service.createConfiguration({ name: 'Bad', content: badContent }, mockRepo),
    (err) =>
      err instanceof AppError &&
      err.status === 400 &&
      Array.isArray(err.details) &&
      err.details[0].startsWith('/elements/0/modelReference'),
  );
});

test('validateConfigurationContent forwards the property paths as AppError details (400)', async () => {
  await assert.rejects(
    async () => await service.validateConfigurationContent({ bad: 'data' }),
    (err) => err instanceof AppError && err.status === 400 && err.details.length > 0,
  );
});

test('activateConfiguration successfully returns activated configuration', async (t) => {
  const entity = { _id: '123', isActive: false };
  const activatedEntity = { _id: '123', isActive: true };

  t.mock.method(mockRepo, 'findById', async () => entity);
  t.mock.method(mockRepo, 'activateAtomic', async () => activatedEntity);

  const dto = await service.activateConfiguration('123', mockRepo);
  assert.equal(dto.isActive, true);
});

test('BCK13.4: recordResourceAvailabilityChange appends immutable override atomically and returns 409 on conflict', async (t) => {
  const baseEntity = {
    _id: '123',
    __v: 0,
    name: 'Kitchen',
    isActive: true,
    content: {
      ...validContent,
      operationalResources: [
        { id: 'oven-01', type: 'OVEN', capacity: 4, availability: true, elementId: 'oven-01' },
      ],
    },
  };

  t.mock.method(mockRepo, 'findById', async () => baseEntity);
  t.mock.method(mockRepo, 'appendAvailabilityOverrideAtomic', async (_id, _version, override) => ({
    ...baseEntity,
    content: {
      ...baseEntity.content,
      resourceAvailabilityOverrides: [override],
    },
  }));

  const dto = await service.recordResourceAvailabilityChange(
    '123',
    {
      resourceId: 'oven-01',
      available: true,
      effectiveCapacity: 2,
      reason: 'Burner repair (2 slots active)',
      startAt: '2026-05-02T14:00:00.000Z',
      endAt: '2026-05-02T16:00:00.000Z',
    },
    'mgr-1',
    mockRepo,
    'corr-1',
  );

  assert.equal(dto.content.resourceAvailabilityOverrides.length, 1);
  assert.equal(dto.content.resourceAvailabilityOverrides[0].effectiveCapacity, 2);
  assert.equal(dto.content.resourceAvailabilityOverrides[0].recordedBy, 'mgr-1');
  assert.equal(dto.content.resourceAvailabilityOverrides[0].correlationId, 'corr-1');

  // Concurrent write conflict returns 409
  t.mock.method(mockRepo, 'appendAvailabilityOverrideAtomic', async () => null);
  await assert.rejects(
    async () =>
      await service.recordResourceAvailabilityChange(
        '123',
        {
          resourceId: 'oven-01',
          available: false,
          reason: 'Another repair',
          effectiveAt: '2026-05-02T17:00:00.000Z',
        },
        'mgr-1',
        mockRepo,
      ),
    (err) => err instanceof AppError && err.status === 409,
  );
});

const sizeS = '65231abcd345678901234571';
const sizeM = '65231abcd345678901234572';
const doughTypeId = '65231abcd345678901234561';

const contentWithRuleSizes = (sizeIds) => ({
  ...validContent,
  preparationRuleVersions: [
    {
      version: 1,
      effectiveFrom: '2026-04-01T08:00:00.000Z',
      sizeRules: sizeIds.map((pizzaSizeId) => ({
        pizzaSizeId,
        assemblyRule: {
          doughBaseSeconds: 20,
          doughPerUnitSeconds: 5,
          sauceBaseSeconds: 10,
          saucePerDoughUnitSeconds: 3,
          perToppingOrCheeseEntrySeconds: 3,
        },
        cookingRule: {
          baseDurationSeconds: 60,
          perDoughUnitSeconds: 10,
          perToppingEntrySeconds: 5,
        },
      })),
    },
  ],
});

test('validateConfigurationContent accepts sizes with active BASE_DOUGH configuration and rejects missing sizes, missing BASE_DOUGH type, or missing active dough product', async () => {
  const pizzaSizeRepo = {
    listPizzaSizes: async () => [
      { _id: sizeS, name: 'Small' },
      { _id: sizeM, name: 'Medium' },
    ],
  };
  const componentTypeRepoOk = {
    listPizzaComponentTypes: async () => [{ _id: doughTypeId, systemKey: 'BASE_DOUGH' }],
  };
  const productsRepoOnlySmall = {
    listProducts: async () => [
      {
        _id: 'prod-dough',
        isActive: true,
        pizzaComponentTypeId: doughTypeId,
        sizeConfigurations: [{ pizzaSizeId: sizeS, stockUnitsConsumed: 1 }],
      },
    ],
  };

  // 1) OK case: sizeS has active BASE_DOUGH with stockUnitsConsumed >= 1
  const ok = await service.validateConfigurationContent(
    contentWithRuleSizes([sizeS]),
    undefined,
    componentTypeRepoOk,
    pizzaSizeRepo,
    productsRepoOnlySmall,
  );
  assert.equal(ok.valid, true);

  // 1b) The real repository populates the component type: the product has its document, not its id
  const [dough] = await productsRepoOnlySmall.listProducts();
  const populated = await service.validateConfigurationContent(
    contentWithRuleSizes([sizeS]),
    undefined,
    componentTypeRepoOk,
    pizzaSizeRepo,
    {
      listProducts: async () => [
        {
          ...dough,
          pizzaComponentTypeId: new PizzaComponentType({ _id: doughTypeId, name: 'Base Dough' }),
        },
      ],
    },
  );
  assert.equal(populated.valid, true);

  // 2) Size M has no dough configuration -> 400
  await assert.rejects(
    async () =>
      await service.validateConfigurationContent(
        contentWithRuleSizes([sizeS, sizeM]),
        undefined,
        componentTypeRepoOk,
        pizzaSizeRepo,
        productsRepoOnlySmall,
      ),
    (err) =>
      err instanceof AppError &&
      err.status === 400 &&
      err.details.includes(
        `/preparationRuleVersions/0/sizeRules/1/pizzaSizeId has no active BASE_DOUGH configuration for size '${sizeM}'`,
      ),
  );

  // 3) No BASE_DOUGH component type in system -> must NOT silently pass (P2)
  await assert.rejects(
    async () =>
      await service.validateConfigurationContent(
        contentWithRuleSizes([sizeS]),
        undefined,
        { listPizzaComponentTypes: async () => [] },
        pizzaSizeRepo,
        productsRepoOnlySmall,
      ),
    (err) =>
      err instanceof AppError &&
      err.status === 400 &&
      err.details.some((d) => d.includes('has no active BASE_DOUGH configuration')),
  );

  // 4) No active dough product in catalogue -> must NOT silently pass (P2)
  await assert.rejects(
    async () =>
      await service.validateConfigurationContent(
        contentWithRuleSizes([sizeS]),
        undefined,
        componentTypeRepoOk,
        pizzaSizeRepo,
        { listProducts: async () => [] },
      ),
    (err) =>
      err instanceof AppError &&
      err.status === 400 &&
      err.details.some((d) => d.includes('has no active BASE_DOUGH configuration')),
  );
});

test('validateConfigurationContent accepts a dough product whose pizzaComponentTypeId is populated (products.listProducts populates the reference)', async () => {
  const pizzaSizeRepo = { listPizzaSizes: async () => [{ _id: sizeS, name: 'Small' }] };
  const componentTypeRepo = {
    listPizzaComponentTypes: async () => [{ _id: doughTypeId, systemKey: 'BASE_DOUGH' }],
  };
  const productsRepoPopulated = {
    listProducts: async () => [
      {
        _id: 'prod-dough',
        isActive: true,
        pizzaComponentTypeId: { _id: doughTypeId, name: 'Base Dough', systemKey: 'BASE_DOUGH' },
        sizeConfigurations: [{ pizzaSizeId: sizeS, stockUnitsConsumed: 1 }],
      },
    ],
  };

  const result = await service.validateConfigurationContent(
    contentWithRuleSizes([sizeS]),
    undefined,
    componentTypeRepo,
    pizzaSizeRepo,
    productsRepoPopulated,
  );

  assert.equal(result.valid, true);
});

test('assemblyLineService.updateConfiguration throws 409 when removing a 3D element mapped to a kitchen operational resource (A7)', async () => {
  const lineId = '65231abcd345678901234590';
  const existingLine = {
    _id: lineId,
    name: 'Line A',
    content: {
      dimensions: { width: 6, length: 3, height: 2.5 },
      elements: [
        {
          id: 'line-oven-01',
          type: 'equipment',
          modelReference: '/assets/models/oven.gltf',
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
          material: {
            colorMap: '/textures/metal_plate/diffuse.jpg',
            normalMap: '/textures/metal_plate/normal.jpg',
          },
        },
        {
          id: 'line-table-01',
          type: 'decoration',
          model: 'work-table',
          position: { x: 1, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
          material: {
            colorMap: '/textures/metal_plate/diffuse.jpg',
            normalMap: '/textures/metal_plate/normal.jpg',
          },
        },
      ],
    },
  };

  const mockLineRepo = {
    findById: async () => existingLine,
    update: async () => existingLine,
  };
  const mockKitchenRefRepo = {
    findReferencingAssemblyLine: async () => [
      {
        _id: 'kitchen-1',
        name: 'Main Kitchen',
        content: {
          elements: [],
          operationalResources: [
            {
              id: 'oven-1',
              type: 'OVEN',
              capacity: 4,
              availability: true,
              elementId: 'line-oven-01',
            },
          ],
        },
      },
    ],
  };

  // Removing 'line-oven-01' while 'oven-1' in Main Kitchen depends on it -> 409 Conflict
  await assert.rejects(
    async () =>
      await assemblyLineService.updateConfiguration(
        lineId,
        {
          content: {
            dimensions: { width: 6, length: 3, height: 2.5 },
            elements: [existingLine.content.elements[1]],
          },
        },
        mockLineRepo,
        mockKitchenRefRepo,
      ),
    (err) =>
      err instanceof AppError &&
      err.status === 409 &&
      err.message.includes('line-oven-01') &&
      err.message.includes('oven-1'),
  );
});

test('writes to kitchen configuration and pizza component types invalidate the ai-data cache', async () => {
  const invalidatedTags = [];
  const spyInvalidate = async (tag) => {
    invalidatedTags.push(tag);
  };

  const kitchenWriteRepo = {
    create: async (data) => ({ _id: 'k-2', ...data }),
    findById: async () => ({
      _id: 'k-1',
      __v: 0,
      name: 'Kitchen v1',
      isActive: false,
      content: {
        ...validContent,
        operationalResources: [
          { id: 'oven-01', type: 'OVEN', capacity: 4, availability: true, elementId: 'oven-01' },
        ],
      },
    }),
    update: async (_id, data) => ({
      _id: 'k-1',
      name: data.name ?? 'Kitchen v1',
      content: validContent,
      isActive: false,
    }),
    appendAvailabilityOverrideAtomic: async () => ({
      _id: 'k-1',
      name: 'Kitchen v1',
      content: validContent,
      isActive: false,
    }),
    activateAtomic: async () => ({
      _id: 'k-1',
      name: 'Kitchen v1',
      content: validContent,
      isActive: true,
    }),
    remove: async () => {},
  };

  // 1) Creating a kitchen configuration invalidates 'ai-data'
  await service.createConfiguration(
    { name: 'New Kitchen', content: validContent },
    kitchenWriteRepo,
    undefined,
    undefined,
    undefined,
    undefined,
    spyInvalidate,
  );
  assert.ok(invalidatedTags.includes('ai-data'));

  // 2) Updating a kitchen configuration invalidates 'ai-data'
  invalidatedTags.length = 0;
  await service.updateConfiguration(
    'k-1',
    { name: 'Renamed Kitchen' },
    kitchenWriteRepo,
    undefined,
    undefined,
    undefined,
    undefined,
    spyInvalidate,
  );
  assert.ok(invalidatedTags.includes('ai-data'));

  // 3) Recording an availability change invalidates 'ai-data'
  invalidatedTags.length = 0;
  await service.recordResourceAvailabilityChange(
    'k-1',
    {
      resourceId: 'oven-01',
      available: false,
      reason: 'Maintenance',
      effectiveAt: '2026-05-02T11:00:00.000Z',
    },
    'mgr-1',
    kitchenWriteRepo,
    null,
    spyInvalidate,
  );
  assert.ok(invalidatedTags.includes('ai-data'));

  // 4) Activating and removing a kitchen configuration invalidate 'ai-data'
  invalidatedTags.length = 0;
  await service.activateConfiguration('k-1', kitchenWriteRepo, spyInvalidate);
  assert.ok(invalidatedTags.includes('ai-data'));

  invalidatedTags.length = 0;
  await service.removeConfiguration('k-1', kitchenWriteRepo, spyInvalidate);
  assert.ok(invalidatedTags.includes('ai-data'));

  // 5) Updating a pizza component type also invalidates 'ai-data' (P1 note)
  invalidatedTags.length = 0;
  const compTypeRepo = {
    findById: async () => ({ _id: 'ct-1', name: 'Old', isActive: true, isSystem: false }),
    update: async (_id, data) => ({ _id: 'ct-1', ...data, isActive: true }),
  };
  await componentTypeService.updatePizzaComponentType(
    'ct-1',
    { name: 'Updated', assemblyOrder: 10, minQuantity: 0, maxQuantity: 2 },
    compTypeRepo,
    spyInvalidate,
  );
  assert.ok(invalidatedTags.includes('ai-data'));

  // 6) Snapshot reflects fresh data after writes
  const aiRepo = {
    listProducts: async () => [],
    listSizes: async () => [],
    listPredefinedPizzas: async () => [],
    listStock: async () => [],
    getActiveForecast: async () => null,
    getActiveSupplierScenario: async () => null,
    listPizzaComponentTypes: async () => [],
    getActiveKitchenConfiguration: async () => ({
      _id: 'k-1',
      name: 'Renamed Kitchen',
      isActive: true,
      content: validContent,
    }),
  };
  const snap = await getSnapshot(aiRepo, () => new Date('2026-05-02T10:00:20.000Z'));
  assert.equal(snap.kitchenConfiguration.name, 'Renamed Kitchen');
});
