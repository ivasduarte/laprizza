import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { permissionsFor } from '../../../backend/src/domain/auth/permissions.domain.js';
import { features } from '../../src/features/registry.js';
import { visibleFeatures } from '../../src/features/navigation.js';
import { toViewerInput } from '../../src/features/visualization3d/plan/plan-model.js';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { resolveGuard } from '../../src/shared/auth/guard.js';
import { can } from '../../src/shared/auth/permissions.js';
import { safeRedirectPath } from '../../src/shared/auth/redirect.js';
import { sharedExample } from '../support/schedule-example.js';

const viewer = features.find(({ id }) => id === 'visualization3d');

/** Decision of the guard for a user with these roles, with the permissions the back end gives. */
const decisionFor = (roles) =>
  resolveGuard('authenticated', {
    requiresAuth: viewer.requiresAuth,
    allowed: can(permissionsFor(roles), viewer.permission),
  });
const inMenu = (roles) =>
  visibleFeatures(features, {
    permissions: permissionsFor(roles),
    authenticated: true,
  }).includes(viewer);

describe('Viewer route (WEB10): access', () => {
  it('opens for the staff and is denied to the other roles', () => {
    const expected = [
      [['EMPLOYEE'], 'allow'],
      [['MANAGER'], 'allow'],
      [['CUSTOMER', 'EMPLOYEE'], 'allow'],
      [['CUSTOMER'], 'denied'],
      [['ADMINISTRATOR'], 'denied'],
      [[], 'denied'],
    ];
    for (const [roles, decision] of expected) {
      assert.equal(decisionFor(roles), decision, roles.join());
      assert.equal(inMenu(roles), decision === 'allow', roles.join());
    }
  });

  it('sends a Guest to the login and decides nothing before the session is known', () => {
    const rule = { requiresAuth: viewer.requiresAuth, allowed: false };
    assert.equal(resolveGuard('anonymous', rule), 'login');
    assert.equal(resolveGuard('unknown', rule), 'wait');
    assert.equal(resolveGuard('loading', rule), 'wait');
  });

  it('keeps the plan and the pizza of the address through the login', () => {
    const address = `${viewer.path}?plan=6b0000000000000000000001&pizza=ord-0001-0-0`;
    assert.equal(safeRedirectPath(address), address);
  });
});

describe('Viewer route (WEB10): identifiers of the back end', () => {
  const { snapshot, result } = sharedExample();
  const plan = { id: 'plan-1', input: { snapshot }, result };
  const { operationalResources, id } = snapshot.kitchenConfiguration;
  const elements = operationalResources.map((resource) => ({
    id: `element-of-${resource.id}`,
  }));
  const kitchen = {
    id,
    content: {
      elements,
      operationalResources: operationalResources.map((resource, index) => ({
        ...resource,
        elementId: elements[index].id,
      })),
    },
  };
  const idsOf = (items) => items.map((item) => item.id).sort();

  it('gives the viewer the pizzas and the result of the plan unchanged', () => {
    const input = toViewerInput(plan);
    assert.deepEqual(input.pizzas, snapshot.queue.pizzas);
    assert.equal(input.result, result);
  });

  it('keeps the order, pizza and resource ids inside the viewer', () => {
    const playback = createKitchenPlayback({ kitchen, assemblyLine: null });
    const { rejected } = playback.upsertPizzas(toViewerInput(plan).pizzas);
    assert.deepEqual(rejected, []);
    assert.deepEqual(
      [...playback.pizzas.ids()].sort(),
      idsOf(snapshot.queue.pizzas)
    );
    // The order is known by its group, which the snapshot links to the order id.
    const orderOf = new Map(
      snapshot.queue.groups.map((group) => [group.id, group.orderId])
    );
    for (const { id: pizzaId, groupId } of snapshot.queue.pizzas) {
      assert.equal(playback.pizzas.get(pizzaId).groupId, groupId);
      assert.ok(orderOf.get(groupId), pizzaId);
    }
    const { employees, ovens } = playback.mapping;
    assert.deepEqual(
      [...employees.keys(), ...ovens.keys()].sort(),
      idsOf(operationalResources)
    );
    playback.dispose();
  });

  it('plans only pizzas and resources of the same snapshot', () => {
    const pizzas = new Set(idsOf(snapshot.queue.pizzas));
    const resources = new Set(idsOf(operationalResources));
    for (const { pizzaId, assembly, cooking } of result.activities) {
      assert.ok(pizzas.has(pizzaId), pizzaId);
      assert.ok(resources.has(assembly.employeeId), assembly.employeeId);
      assert.ok(resources.has(cooking.ovenId), cooking.ovenId);
    }
  });
});
