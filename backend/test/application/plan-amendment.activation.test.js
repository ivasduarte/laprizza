import test from 'node:test';
import assert from 'node:assert/strict';
import { toSnapshotKitchenConfiguration } from '../../src/application/ai-data/ai-data.service.js';
import { createActivationChecks } from '../../src/application/preparation-plan/activation-checks.js';
import { withAvailabilityChanges } from '../../src/domain/plan-amendment/plan-amendment.domain.js';

/** A stored kitchen configuration document (as the AI data repository reads it). */
const storedKitchen = () => ({
  _id: '6750a1b2c3d4e5f6a7b8c800',
  __v: 7,
  name: 'Main kitchen',
  isActive: true,
  content: {
    resourceConfigVersion: 2,
    operationalResources: [
      { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1, elementId: 'station-01' },
      { id: 'oven-1', type: 'OVEN', capacity: 4, elementId: 'oven-01' },
    ],
    preparationDefinitions: [],
    preparationRuleVersions: [],
    resourceAvailabilityOverrides: [
      {
        id: 'avail-old',
        resourceId: 'oven-1',
        available: true,
        effectiveCapacity: 2,
        reason: 'Cleaning',
        startAt: '2026-12-16T10:00:00.000Z',
        endAt: '2026-12-16T11:00:00.000Z',
        recordedBy: '6750a1b2c3d4e5f6a7b8c9ff',
        recordedAt: '2026-12-16T09:00:00.000Z',
      },
    ],
  },
});

/** An amendment change exactly as the service builds it. */
const change = {
  id: 'avail-new-1',
  resourceId: 'oven-1',
  available: false,
  effectiveCapacity: 0,
  reason: 'Oven 1 broke down',
  startAt: '2026-12-16T12:05:00.000Z',
  endAt: '2026-12-16T12:45:00.000Z',
  recordedBy: '6750a1b2c3d4e5f6a7b8c9ff',
  recordedAt: '2026-12-16T12:00:00.000Z',
  correlationId: 'corr-1',
};

/** The revision as stored: its input went through MongoDB (JSON round trip). */
const revisionCalculatedWith = (kitchenDocument) => ({
  input: {
    snapshot: {
      kitchenConfiguration: JSON.parse(
        JSON.stringify(toSnapshotKitchenConfiguration(kitchenDocument)),
      ),
      queue: { groups: [], pizzas: [] },
    },
  },
});

const checksWith = (kitchenDocument) =>
  createActivationChecks({
    loadKitchenConfiguration: async () => toSnapshotKitchenConfiguration(kitchenDocument),
    orderRepository: { listWorkItemStates: async () => [] },
  });

test('BCK15: once recorded, the kitchen is the one the revision was calculated with', async () => {
  const before = storedKitchen();
  const revision = revisionCalculatedWith(withAvailabilityChanges(before, [change]));
  // What the atomic $push stores.
  const recorded = storedKitchen();
  recorded.content.resourceAvailabilityOverrides.push(structuredClone(change));
  recorded.__v += 1;

  await assert.doesNotReject(checksWith(recorded)({ plan: revision, activePlan: null }));
});

test('BCK15: without recording the changes, BCK14 refuses the revision as stale', async () => {
  const revision = revisionCalculatedWith(withAvailabilityChanges(storedKitchen(), [change]));

  await assert.rejects(
    checksWith(storedKitchen())({ plan: revision, activePlan: null }),
    (err) => err.status === 409 && err.code === 'STALE_PLAN',
  );
});
