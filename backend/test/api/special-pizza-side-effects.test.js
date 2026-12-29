import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { AppError } from '../../src/application/app-error.js';
import { createApp, loadConfig } from '../../src/index.js';
import { IDS, buildCatalogue } from '../domain/fixtures/order-catalogue.js';
import { TEST_JWT_SECRET, createAuthMocks, tokenFor } from '../support/auth-fixtures.js';

/**
 * VIS09: a special pizza has no operational effect. The whole application runs with the real
 * services; each repository only answers the reads named here, and any other call is recorded and
 * refused.
 */
const REQUEST_ID = '3f2b8c1e-5d4a-4b6f-9c7d-1a2b3c4d5e6f';
const SPECIAL = `special-${REQUEST_ID}`;
const AT = new Date('2026-12-29T12:00:00Z');

const TYPES = [
  { _id: IDS.T_DOUGH, systemKey: 'BASE_DOUGH' },
  { _id: IDS.T_TOPPING, systemKey: 'TOPPING' },
];
/** A real pizza that is waiting: it has to stay as it is. */
const WAITING = {
  _id: 'order-1',
  confirmedAt: AT,
  deliveryType: 'TABLE',
  deliveryMarker: { code: 'M07', assignedAt: AT, releasedAt: null },
  group: { kind: 'ORDER', id: 'group-1' },
  workItem: { id: 'order-1-0-0', acceptanceSeq: 1, enqueuedAt: AT, status: 'QUEUED' },
  item: {
    kind: 'PREDEFINED',
    pizza: { productId: IDS.MARGHERITA, name: 'Margherita' },
    size: { id: IDS.MEDIUM, name: 'Medium' },
    components: [
      { id: IDS.DOUGH, name: 'Dough', typeId: IDS.T_DOUGH, typeName: 'Base Dough', stockUnits: 2 },
    ],
  },
};

async function start(t, { aiFails = false } = {}) {
  const unexpected = [];
  const onlyReads = (name, reads = {}) =>
    new Proxy(reads, {
      get: (known, method) => {
        if (method in known || typeof method === 'symbol') return known[method];
        return async () => {
          unexpected.push(`${name}.${method}`);
          throw new Error(`Unexpected call: ${name}.${method}`);
        };
      },
    });
  const calculate = mock.fn(async (_kind, _request, { queue }) => {
    if (aiFails) {
      throw new AppError('The AI service failed.', 503, null, 'AI_SERVICE_UNAVAILABLE');
    }
    const ids = queue.pizzas.map(({ id }) => id);
    return {
      status: 'ok',
      dispatchSequence: ids,
      activities: ids.map((pizzaId) => ({ pizzaId, cooking: { endOffset: 100 } })),
      tables: [],
      diagnostics: { feasible: true, warnings: [] },
    };
  });
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    orderCatalogueRepository: onlyReads('catalogue', {
      loadCatalogue: async () => buildCatalogue(),
    }),
    pizzaComponentTypesRepository: onlyReads('componentTypes', { findByIds: async () => TYPES }),
    aiDataRepository: onlyReads('aiData', {
      getActiveKitchenConfiguration: async () => ({
        _id: 'kitchen-1',
        name: 'Kitchen',
        content: {},
      }),
    }),
    orderRepository: onlyReads('orders', {
      listWorkItemsOfPendingOrders: async () => ({
        rows: [structuredClone(WAITING)],
        truncated: false,
        maxOrders: 200,
      }),
    }),
    activePlanControlRepository: onlyReads('planControl', {
      findControl: async () => ({ activePlanId: null }),
    }),
    preparationPlanRepository: onlyReads('plans'),
    planGenerationRepository: onlyReads('planGenerations'),
    planningRunRepository: onlyReads('planningRuns'),
    planningAlertNoticeRepository: onlyReads('alertNotices'),
    deliveryMarkerRepository: onlyReads('deliveryMarkers'),
    counterRepository: onlyReads('counters'),
    stockRepository: onlyReads('stock'),
    productsRepository: onlyReads('products'),
    aiServiceClient: { calculate },
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const simulate = async (componentIds = [IDS.DOUGH, IDS.HAM]) => {
    const res = await fetch(
      `http://127.0.0.1:${server.address().port}/api/v2/preparation-plans/special-pizza-simulations`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenFor('MANAGER')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requestId: REQUEST_ID,
          pizza: {
            kind: 'PERSONALIZED',
            pizzaProductId: IDS.MARGHERITA,
            sizeId: IDS.MEDIUM,
            componentIds,
          },
        }),
      },
    );
    return { status: res.status, body: await res.json() };
  };
  return { simulate, calculate, unexpected };
}

test('VIS09: a special pizza writes no order, stock, execution, marker or plan', async (t) => {
  const { simulate, calculate, unexpected } = await start(t);

  // Repeating the request has no effect either.
  for (let times = 0; times < 2; times += 1) {
    const { status, body } = await simulate();
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.simulated, true);
    assert.equal(body.id, undefined);
    assert.deepEqual(body.result.dispatchSequence, ['order-1-0-0', SPECIAL]);
  }
  assert.deepEqual(unexpected, []);

  const [, request, { queue }] = calculate.mock.calls[0].arguments;
  assert.equal(request.simulation, true);
  const group = queue.groups.find(({ id }) => id === `special-group-${REQUEST_ID}`);
  assert.equal(group.deliveryMarker, null);
  assert.equal(group.deliveryType, null);
  assert.equal(queue.pizzas.filter(({ groupId }) => groupId === group.id).length, 1);
  // The real order is planned as it is.
  assert.equal(queue.groups[0].deliveryMarker, 'M07');
  assert.equal(queue.pizzas[0].status, 'QUEUED');
});

test('VIS09: a special pizza that is refused, or that the AI cannot plan, writes nothing', async (t) => {
  const refused = await start(t);
  assert.equal((await refused.simulate([IDS.HAM])).status, 400);
  assert.equal(refused.calculate.mock.callCount(), 0);
  assert.deepEqual(refused.unexpected, []);

  const failed = await start(t, { aiFails: true });
  assert.equal((await failed.simulate()).status, 503);
  assert.equal(failed.calculate.mock.callCount(), 1);
  assert.deepEqual(failed.unexpected, []);
});
