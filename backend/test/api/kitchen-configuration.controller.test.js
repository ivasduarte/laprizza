import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import * as controller from '../../src/api/kitchen-configuration/kitchen-configuration.controller.js';
import { perimeterWalls } from '../support/kitchen-walls.js';

/** Mocked Express response: status, json and send are chainable mocks. */
function createResponseMock() {
  const res = {};
  res.status = mock.fn(() => res);
  res.json = mock.fn(() => res);
  res.send = mock.fn(() => res);
  return res;
}

/** Status code sent through the mocked response. */
const statusOf = (res) => res.status.mock.calls.at(-1).arguments[0];

/** Body sent through the mocked response. */
const bodyOf = (res) => res.json.mock.calls.at(-1).arguments[0];

test('KitchenConfig Controller: getActive returns 200 and the active config', async () => {
  const req = {};
  const res = createResponseMock();
  const next = mock.fn();

  const mockRepo = {
    getActive: mock.fn(async () => ({ _id: '1', name: 'Active', content: {}, isActive: true })),
  };

  await controller.getActive(req, res, next, mockRepo);
  assert.equal(mockRepo.getActive.mock.callCount(), 1);
  assert.equal(next.mock.callCount(), 0);
  assert.equal(statusOf(res), 200);
  assert.equal(bodyOf(res).isActive, true);
  assert.equal(bodyOf(res).id, '1');
});

test('KitchenConfig Controller: activate returns 200', async () => {
  const req = { params: { id: '123' } };
  const res = createResponseMock();
  const next = mock.fn();

  const mockRepo = {
    findById: mock.fn(async () => ({ _id: '123', isActive: false })),
    activateAtomic: mock.fn(async () => ({ _id: '123', isActive: true })),
  };

  await controller.activate(req, res, next, mockRepo);
  assert.equal(mockRepo.findById.mock.calls[0].arguments[0], '123');
  assert.equal(mockRepo.activateAtomic.mock.callCount(), 1);
  assert.equal(statusOf(res), 200);
  assert.equal(bodyOf(res).isActive, true);
});

test('KitchenConfig Controller: catches errors and calls next', async () => {
  const req = { params: { id: '123' } };
  const res = createResponseMock();
  const next = mock.fn();

  const mockRepo = {
    findById: mock.fn(async () => {
      throw new Error('Database error');
    }),
  };

  await controller.remove(req, res, next, mockRepo);
  assert.equal(next.mock.callCount(), 1);
  const errorReceived = next.mock.calls[0].arguments[0];
  assert.ok(errorReceived);
  assert.equal(errorReceived.message, 'Database error');
  assert.equal(res.status.mock.callCount(), 0);
});

test('KitchenConfig Controller (BCK13.4): recordAvailabilityChange records the authenticated userId as recordedBy', async () => {
  const entity = {
    _id: '123',
    __v: 0,
    name: 'Kitchen',
    isActive: false,
    content: {
      dimensions: { width: 10, length: 10, height: 3 },
      walls: perimeterWalls({ width: 10, length: 10, height: 3 }),
      elements: [],
      operationalResources: [
        { id: 'oven-01', type: 'OVEN', capacity: 4, availability: true, elementId: 'oven-01' },
      ],
    },
  };
  const req = {
    params: { id: '123' },
    user: { userId: 'mgr-1', roles: ['MANAGER'], sessionId: 's1' },
    headers: {},
    body: {
      resourceId: 'oven-01',
      available: false,
      reason: 'Maintenance',
      effectiveAt: '2026-05-02T12:00:00.000Z',
    },
  };
  const res = createResponseMock();
  const next = mock.fn();
  const mockRepo = {
    findById: mock.fn(async () => entity),
    appendAvailabilityOverrideAtomic: mock.fn(async (_id, _version, override) => ({
      ...entity,
      content: { ...entity.content, resourceAvailabilityOverrides: [override] },
    })),
  };

  await controller.recordAvailabilityChange(req, res, next, mockRepo);

  assert.equal(next.mock.callCount(), 0);
  assert.equal(statusOf(res), 201);
  const override = mockRepo.appendAvailabilityOverrideAtomic.mock.calls[0].arguments[2];
  assert.equal(override.recordedBy, 'mgr-1');
  assert.equal(bodyOf(res).content.resourceAvailabilityOverrides[0].recordedBy, 'mgr-1');
});

test('KitchenConfig Controller: list returns 200 and array of configs', async () => {
  const req = {};
  const res = createResponseMock();
  const next = mock.fn();
  const mockRepo = {
    list: mock.fn(async () => [{ _id: '1', name: 'Standard', content: {}, isActive: false }]),
  };

  await controller.list(req, res, next, mockRepo);

  assert.equal(statusOf(res), 200);
  assert.equal(bodyOf(res).length, 1);
  assert.equal(bodyOf(res)[0].id, '1');
});

test('KitchenConfig Controller: create returns 201 and new config', async () => {
  const req = {
    body: {
      name: 'New Layout',
      content: {
        dimensions: { width: 10, length: 10, height: 3 },
        walls: perimeterWalls({ width: 10, length: 10, height: 3 }),
        floor: {
          material: {
            colorMap: '/textures/tiled_floor_001/diffuse.jpg',
            normalMap: '/textures/tiled_floor_001/normal.jpg',
          },
        },
        elements: [],
      },
    },
  };
  const res = createResponseMock();
  const next = mock.fn();
  const mockRepo = { create: mock.fn(async (data) => ({ _id: '2', ...data })) };

  await controller.create(req, res, next, mockRepo);

  assert.equal(mockRepo.create.mock.calls[0].arguments[0].name, 'New Layout');
  assert.equal(statusOf(res), 201);
  assert.equal(bodyOf(res).name, 'New Layout');
  assert.equal(bodyOf(res).id, '2');
});

test('KitchenConfig Controller: validate returns 200 and valid result for correct JSON', async () => {
  const req = {
    body: {
      content: {
        dimensions: { width: 10, length: 10, height: 3 },
        walls: perimeterWalls({ width: 10, length: 10, height: 3 }),
        floor: {
          material: {
            colorMap: '/textures/tiled_floor_001/diffuse.jpg',
            normalMap: '/textures/tiled_floor_001/normal.jpg',
          },
        },
        elements: [],
      },
    },
  };
  const res = createResponseMock();
  const next = mock.fn();

  await controller.validate(req, res, next);

  assert.equal(statusOf(res), 200);
  assert.equal(bodyOf(res).valid, true);
});

test('KitchenConfig Controller: getById returns 200 and the requested config', async () => {
  const req = { params: { id: '1' } };
  const res = createResponseMock();
  const next = mock.fn();
  const mockRepo = {
    findById: mock.fn(async () => ({ _id: '1', name: 'Layout', isActive: false })),
  };

  await controller.getById(req, res, next, mockRepo);

  assert.equal(statusOf(res), 200);
  assert.equal(bodyOf(res).id, '1');
});

test('KitchenConfig Controller: update returns 200 and the updated config', async () => {
  const req = { params: { id: '1' }, body: { name: 'Updated Layout' } };
  const res = createResponseMock();
  const next = mock.fn();
  const mockRepo = {
    findById: mock.fn(async () => ({
      _id: '1',
      name: 'Old Layout',
      content: {
        dimensions: { width: 10, length: 10, height: 3 },
        walls: perimeterWalls({ width: 10, length: 10, height: 3 }),
        floor: {
          material: {
            colorMap: '/textures/tiled_floor_001/diffuse.jpg',
            normalMap: '/textures/tiled_floor_001/normal.jpg',
          },
        },
        elements: [],
      },
    })),
    update: mock.fn(async (id, data) => ({ _id: id, ...data })),
  };

  await controller.update(req, res, next, mockRepo);

  assert.equal(mockRepo.update.mock.calls[0].arguments[0], '1');
  assert.equal(statusOf(res), 200);
  assert.equal(bodyOf(res).name, 'Updated Layout');
});

test('KitchenConfig Controller (BCK13.1): create resolves operationalResources elementId from placed assembly line', async () => {
  const lineId = 'a'.repeat(24);
  const req = {
    body: {
      name: 'Automated Kitchen with Resources',
      content: {
        dimensions: { width: 10, length: 15, height: 3 },
        walls: perimeterWalls({ width: 10, length: 15, height: 3 }),
        floor: {
          material: {
            colorMap: '/textures/tiled_floor_001/diffuse.jpg',
            normalMap: '/textures/tiled_floor_001/normal.jpg',
          },
        },
        elements: [],
        assemblyLine: {
          configurationId: lineId,
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
        },
        operationalResources: [
          {
            id: 'assembler-01',
            type: 'ASSEMBLY_EMPLOYEE',
            capacity: 1,
            availability: true,
            elementId: 'assembly-station-1',
          },
          {
            id: 'oven-01',
            type: 'OVEN',
            capacity: 4,
            availability: true,
            elementId: 'wood-oven-1',
          },
        ],
      },
    },
  };
  const res = createResponseMock();
  const next = mock.fn();
  const mockKitchenRepo = { create: mock.fn(async (data) => ({ _id: '10', ...data })) };
  const mockLineRepo = {
    findById: mock.fn(async (id) =>
      id === lineId
        ? {
            _id: lineId,
            content: {
              elements: [{ id: 'assembly-station-1' }, { id: 'wood-oven-1' }],
            },
          }
        : null,
    ),
  };

  await controller.create(req, res, next, mockKitchenRepo, mockLineRepo);

  assert.equal(next.mock.callCount(), 0);
  assert.equal(statusOf(res), 201);
  assert.equal(bodyOf(res).content.operationalResources.length, 2);
});

test('KitchenConfig Controller (BCK13.4): recordAvailabilityChange stamps recordedBy with the session user', async () => {
  // req.user comes from authenticateAccessToken: { userId, sessionId, roles, permissions, ... }
  const req = {
    params: { id: '123' },
    user: { userId: 'mgr-1', sessionId: 's-1' },
    headers: {},
    body: {
      resourceId: 'oven-1',
      available: false,
      reason: 'Maintenance',
      effectiveAt: '2026-05-02T14:00:00.000Z',
    },
  };
  const res = createResponseMock();
  const next = mock.fn();
  const entity = {
    _id: '123',
    __v: 0,
    name: 'Kitchen',
    isActive: false,
    content: {
      operationalResources: [
        { id: 'oven-1', type: 'OVEN', capacity: 2, availability: true, elementId: 'oven-1' },
      ],
    },
  };
  const mockRepo = {
    findById: mock.fn(async () => entity),
    appendAvailabilityOverrideAtomic: mock.fn(async (_id, _v, entry) => ({
      ...entity,
      content: { ...entity.content, resourceAvailabilityOverrides: [entry] },
    })),
  };

  await controller.recordAvailabilityChange(req, res, next, mockRepo);
  assert.equal(next.mock.callCount(), 0);
  assert.equal(statusOf(res), 201);
  const entry = mockRepo.appendAvailabilityOverrideAtomic.mock.calls[0].arguments[2];
  assert.equal(entry.recordedBy, 'mgr-1');
});
