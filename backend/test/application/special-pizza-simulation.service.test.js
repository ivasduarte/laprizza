import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  SpecialPizzaErrorCode,
  createSpecialPizzaSimulationService,
} from '../../src/application/preparation-plan/special-pizza-simulation.service.js';
import { IDS, buildCatalogue } from '../domain/fixtures/order-catalogue.js';

const I = IDS;

/** The four system types of the catalogue fixture (their keys give the preparation roles). */
const SYSTEM_TYPES = [
  { _id: I.T_DOUGH, systemKey: 'BASE_DOUGH' },
  { _id: I.T_SAUCE, systemKey: 'BASE_SAUCE' },
  { _id: I.T_CHEESE, systemKey: 'CHEESE' },
  { _id: I.T_TOPPING, systemKey: 'TOPPING' },
];

function setup({ types = SYSTEM_TYPES } = {}) {
  const simulatePlan = mock.fn(async (params) => ({ simulated: true, feasible: true, params }));
  const catalogueRepository = { loadCatalogue: mock.fn(async () => buildCatalogue()) };
  const pizzaComponentTypeRepository = { findByIds: mock.fn(async () => types) };
  const service = createSpecialPizzaSimulationService({
    simulatePlan,
    catalogueRepository,
    pizzaComponentTypeRepository,
    newId: () => 'sim-1',
  });
  return { service, simulatePlan, catalogueRepository, pizzaComponentTypeRepository };
}

const personalized = (overrides = {}) => ({
  kind: 'PERSONALIZED',
  pizzaProductId: I.MARGHERITA,
  sizeId: I.LARGE,
  componentIds: [I.DOUGH, I.MOZZARELLA, I.HAM, I.OLIVES],
  ...overrides,
});

test('AI08: a personalized special pizza is resolved like an order and simulated', async () => {
  const { service, simulatePlan, catalogueRepository } = setup();
  const algorithm = { name: 'exhaustive', parameters: { timeLimitSeconds: 5 } };

  const simulation = await service.simulate({
    pizza: personalized(),
    algorithm,
    horizonSeconds: 900,
  });

  assert.deepEqual(catalogueRepository.loadCatalogue.mock.calls[0].arguments[0], {
    pizzaProductIds: [I.MARGHERITA],
    sizeIds: [I.LARGE],
    componentIds: [I.DOUGH, I.MOZZARELLA, I.HAM, I.OLIVES],
  });
  const [params] = simulatePlan.mock.calls[0].arguments;
  assert.deepEqual(params.algorithm, algorithm);
  assert.equal(params.horizonSeconds, 900);
  assert.equal(params.simulatedPizzas.length, 1);
  const [pizza] = params.simulatedPizzas;
  assert.equal(pizza.id, 'special-sim-1');
  assert.equal(pizza.groupId, 'special-group-sim-1');
  assert.equal(pizza.item.size.id, I.LARGE);
  // Units of the large size, roles from the system types, in assembly order.
  assert.deepEqual(
    pizza.item.components.map((c) => [c.id, c.role, c.stockUnits]),
    [
      [I.DOUGH, 'DOUGH', 3],
      [I.MOZZARELLA, 'CHEESE', 3],
      [I.HAM, 'TOPPING', 2],
      [I.OLIVES, 'TOPPING', 1],
    ],
  );
  assert.deepEqual(simulation.specialPizza, {
    pizzaId: 'special-sim-1',
    groupId: 'special-group-sim-1',
  });
  assert.equal(simulation.simulated, true);
});

test('VIS09: the request id gives the ids of the pizza and of its group, every time', async () => {
  const { service, simulatePlan } = setup();
  const expected = { pizzaId: 'special-req-1', groupId: 'special-group-req-1' };
  for (let times = 0; times < 2; times += 1) {
    const { specialPizza } = await service.simulate({ pizza: personalized(), requestId: 'req-1' });
    assert.deepEqual(specialPizza, expected);
  }
  for (const {
    arguments: [params],
  } of simulatePlan.mock.calls) {
    const [{ id, groupId }] = params.simulatedPizzas;
    assert.deepEqual({ pizzaId: id, groupId }, expected);
  }
});

test('AI08: a predefined pizza uses its own components', async () => {
  const { service, simulatePlan } = setup();
  await service.simulate({
    pizza: { kind: 'PREDEFINED', pizzaProductId: I.PROSCIUTTO, sizeId: I.MEDIUM },
  });
  const [{ simulatedPizzas }] = simulatePlan.mock.calls[0].arguments;
  assert.deepEqual(
    simulatedPizzas[0].item.components.map((c) => c.id),
    [I.DOUGH, I.SAUCE, I.MOZZARELLA, I.HAM],
  );
});

test('AI08: an invalid special pizza gets the order rules errors, on the "pizza" field', async () => {
  const { service, simulatePlan } = setup();
  await assert.rejects(
    service.simulate({ pizza: personalized({ componentIds: [I.DOUGH, I.NO_LARGE] }) }),
    (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.code, 'VALIDATION_ERROR');
      assert.equal(err.details[0].field, 'pizza.componentIds');
      assert.equal(err.details[0].type, 'componentSizeNotConfigured');
      return true;
    },
  );
  await assert.rejects(
    service.simulate({ pizza: personalized({ sizeId: I.MEDIUM, pizzaProductId: I.DRINK }) }),
    (err) => {
      assert.equal(err.details[0].field, 'pizza.pizzaProductId');
      return true;
    },
  );
  assert.equal(simulatePlan.mock.callCount(), 0);
});

test('AI08: a component type without a preparation role cannot be simulated', async () => {
  const types = SYSTEM_TYPES.map((t) => (t._id === I.T_TOPPING ? { _id: I.T_TOPPING } : t));
  const { service, simulatePlan } = setup({ types });
  await assert.rejects(service.simulate({ pizza: personalized() }), (err) => {
    assert.equal(err.status, 422);
    assert.equal(err.code, SpecialPizzaErrorCode.NOT_PLANNABLE);
    assert.deepEqual(err.details, { componentTypes: ['Topping'] });
    return true;
  });
  assert.equal(simulatePlan.mock.callCount(), 0);
});
