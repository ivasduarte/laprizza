import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../../src/application/app-error.js';
import {
  getStockByProductId,
  adjustStock,
  deductPizzaStock,
  listStock,
  restorePizzaStock,
} from '../../src/application/stock/stock.service.js';
import { MAX_STOCK_QUANTITY } from '../../src/domain/stock/stock.domain.js';

const PRODUCT_WITH_STOCK_ID = 'e0e0e0000000000000000001';
const PRODUCT_NO_STOCK_ID = 'e0e0e0000000000000000002';
const STOCK_ID = 'f0f0f0000000000000000001';

const prodWithStock = {
  _id: PRODUCT_WITH_STOCK_ID,
  name: 'Com Stock',
  description: 'Teste',
  stockControlled: true,
  isActive: true,
};
const prodNoStock = {
  _id: PRODUCT_NO_STOCK_ID,
  name: 'Sem Stock',
  description: 'Teste',
  stockControlled: false,
  isActive: true,
};

/** Products mock: resolves only the two known products. */
const createProductsRepository = () => ({
  findById: mock.fn(
    async (id) => [prodWithStock, prodNoStock].find((p) => String(p._id) === String(id)) ?? null,
  ),
});

test('getStockByProductId rejects products that are not stock controlled or non-existent', async () => {
  const repos = {
    productsRepository: createProductsRepository(),
    stockRepository: { findByProductId: mock.fn(), create: mock.fn() },
  };

  await assert.rejects(
    async () => await getStockByProductId('id_inexistente', repos),
    (err) => err instanceof AppError && err.status === 404,
  );

  await assert.rejects(
    async () => await getStockByProductId(PRODUCT_NO_STOCK_ID, repos),
    (err) =>
      err instanceof AppError && err.status === 400 && err.message.includes('not stock controlled'),
  );
  assert.equal(repos.stockRepository.findByProductId.mock.callCount(), 0);
  assert.equal(repos.stockRepository.create.mock.callCount(), 0);
});

test('getStockByProductId creates stock lazily at 0 if it does not exist', async () => {
  const repos = {
    productsRepository: createProductsRepository(),
    stockRepository: {
      findByProductId: mock.fn(async () => null),
      create: mock.fn(async (data) => ({ _id: STOCK_ID, ...data })),
    },
  };

  const stock = await getStockByProductId(PRODUCT_WITH_STOCK_ID, repos);

  assert.equal(stock.quantity, 0);
  assert.equal(repos.stockRepository.create.mock.callCount(), 1);
  assert.deepEqual(repos.stockRepository.create.mock.calls[0].arguments[0], {
    productId: PRODUCT_WITH_STOCK_ID,
    quantity: 0,
  });
});

test('adjustStock correctly increases and decreases stock, preventing negative values', async () => {
  const repos = {
    productsRepository: createProductsRepository(),
    stockRepository: {
      findByProductId: mock.fn(async () => null),
      create: mock.fn(async (data) => ({ _id: STOCK_ID, ...data })),
      changeQuantity: mock.fn(async (productId, delta) => ({
        _id: STOCK_ID,
        productId,
        quantity: (delta > 0 ? 0 : 10) + delta,
      })),
    },
  };

  // 1st step: no stock yet -> created at 0 and increased to 10.
  const increased = await adjustStock(PRODUCT_WITH_STOCK_ID, 10, 'increase', repos);
  assert.equal(increased.quantity, 10);
  assert.equal(repos.stockRepository.create.mock.callCount(), 1);
  assert.deepEqual(repos.stockRepository.changeQuantity.mock.calls[0].arguments, [
    PRODUCT_WITH_STOCK_ID,
    10,
    { max: MAX_STOCK_QUANTITY },
  ]);

  // 2nd step: stock at 10 -> decreased to 6.
  repos.stockRepository.findByProductId.mock.mockImplementation(async () => ({
    _id: STOCK_ID,
    productId: PRODUCT_WITH_STOCK_ID,
    quantity: 10,
  }));
  const decreased = await adjustStock(PRODUCT_WITH_STOCK_ID, 4, 'decrease', repos);
  assert.equal(decreased.quantity, 6);
  assert.equal(repos.stockRepository.changeQuantity.mock.calls[1].arguments[1], -4);

  // 3rd step: stock at 6 -> decreasing 10 would go negative and must not be persisted.
  repos.stockRepository.findByProductId.mock.mockImplementation(async () => ({
    _id: STOCK_ID,
    productId: PRODUCT_WITH_STOCK_ID,
    quantity: 6,
  }));
  await assert.rejects(
    async () => await adjustStock(PRODUCT_WITH_STOCK_ID, 10, 'decrease', repos),
    (err) =>
      err instanceof AppError && err.status === 400 && err.message.includes('negative quantity'),
  );
  assert.equal(repos.stockRepository.changeQuantity.mock.callCount(), 2);

  const current = await getStockByProductId(PRODUCT_WITH_STOCK_ID, repos);
  assert.equal(current.quantity, 6);
  assert.equal(repos.stockRepository.create.mock.callCount(), 1);
});

test('adjustStock rejects invalid operations and non-stock controlled products', async () => {
  const repos = {
    productsRepository: createProductsRepository(),
    stockRepository: {
      findByProductId: mock.fn(async () => ({
        _id: STOCK_ID,
        productId: PRODUCT_WITH_STOCK_ID,
        quantity: 0,
      })),
      create: mock.fn(),
      updateQuantity: mock.fn(),
      changeQuantity: mock.fn(),
    },
  };

  await assert.rejects(
    async () => await adjustStock(PRODUCT_NO_STOCK_ID, 5, 'increase', repos),
    (err) => err instanceof AppError && err.status === 400,
  );

  await assert.rejects(
    async () => await adjustStock(PRODUCT_WITH_STOCK_ID, 5, 'invalid_op', repos),
    (err) =>
      err instanceof AppError && err.status === 400 && err.message.includes('Invalid operation'),
  );
  assert.equal(repos.stockRepository.updateQuantity.mock.callCount(), 0);
  assert.equal(repos.stockRepository.changeQuantity.mock.callCount(), 0);
});

/**
 * Unit test (AA05): an inactive product is unavailable without includeInactive (stock:read:inactive).
 */
test('getStockByProductId hides inactive products unless includeInactive', async () => {
  const retired = {
    _id: 'e0e0e0000000000000000003',
    name: 'Retired',
    stockControlled: true,
    isActive: false,
  };
  const repos = {
    productsRepository: { findById: mock.fn(async () => retired) },
    stockRepository: {
      findByProductId: mock.fn(async () => null),
      create: mock.fn(async (data) => ({ _id: STOCK_ID, ...data })),
    },
  };

  await assert.rejects(getStockByProductId(retired._id, repos), (err) => err.status === 404);
  assert.equal(repos.stockRepository.create.mock.callCount(), 0); // nothing created for a hidden product

  const stock = await getStockByProductId(retired._id, repos, { includeInactive: true });
  assert.equal(stock.quantity, 0);
});

/**
 * Unit test (AA05): listStock asks the repository for inactive products only when allowed,
 * and filters them again (defence in depth). Only a real boolean enables it.
 */
test('listStock filters inactive products unless includeInactive is true', async () => {
  const retired = { ...prodWithStock, _id: 'e0e0e0000000000000000003', isActive: false };
  const stockRepository = {
    listStock: mock.fn(async () => [
      { _id: 's1', productId: prodWithStock, quantity: 1 },
      { _id: 's2', productId: retired, quantity: 2 },
      { _id: 's3', productId: null, quantity: 9 }, // product did not match the search
    ]),
  };
  const quantities = (list) => list.map((s) => s.quantity);

  assert.deepEqual(quantities(await listStock({ search: 'com' }, { stockRepository })), [1]);
  assert.deepEqual(stockRepository.listStock.mock.calls[0].arguments[0], {
    search: 'com',
    includeInactive: false,
  });

  assert.deepEqual(quantities(await listStock({ includeInactive: true }, { stockRepository })), [1, 2]);
  assert.deepEqual(quantities(await listStock({ includeInactive: 'true' }, { stockRepository })), [1]);
});

/**
 * Unit test (WEB04): the counted quantity is set directly; a value above the maximum is refused.
 */
test('adjustStock sets the counted quantity and refuses astronomical values', async () => {
  const repos = {
    productsRepository: createProductsRepository(),
    stockRepository: {
      findByProductId: mock.fn(async () => ({ _id: STOCK_ID, productId: PRODUCT_WITH_STOCK_ID, quantity: 150 })),
      create: mock.fn(),
      updateQuantity: mock.fn(async (productId, quantity) => ({ _id: STOCK_ID, productId, quantity })),
    },
  };

  const counted = await adjustStock(PRODUCT_WITH_STOCK_ID, 78, 'set', repos);
  assert.equal(counted.quantity, 78);
  assert.deepEqual(repos.stockRepository.updateQuantity.mock.calls[0].arguments, [PRODUCT_WITH_STOCK_ID, 78]);

  await assert.rejects(
    async () => await adjustStock(PRODUCT_WITH_STOCK_ID, 1_000_000, 'set', repos),
    (err) => err instanceof AppError && err.status === 400 && err.code === 'STOCK_ABOVE_MAXIMUM',
  );
  assert.equal(repos.stockRepository.updateQuantity.mock.callCount(), 1);
});

test('BCK16: a movement refused by a concurrent deduction is checked with the current stock', async () => {
  const quantities = [10, 8, 1];
  const repos = {
    productsRepository: createProductsRepository(),
    stockRepository: {
      findByProductId: mock.fn(async () => ({
        _id: STOCK_ID,
        productId: PRODUCT_WITH_STOCK_ID,
        quantity: quantities.shift(),
      })),
      changeQuantity: mock.fn(async () => null),
    },
  };

  await assert.rejects(adjustStock(PRODUCT_WITH_STOCK_ID, 5, 'decrease', repos), {
    status: 400,
    code: 'STOCK_NEGATIVE',
  });
  assert.equal(repos.stockRepository.changeQuantity.mock.callCount(), 2);
});

/** In-memory stock with the contract of changeQuantity; `failOn(productId, delta)` may throw. */
function fakeStock(initial, failOn = () => {}) {
  const stock = { ...initial };
  return {
    stock,
    stockRepository: {
      changeQuantity: mock.fn(async (productId, delta) => {
        failOn(productId, delta);
        if (!(productId in stock) || stock[productId] + delta < 0) return null;
        stock[productId] += delta;
        return { productId, quantity: stock[productId] };
      }),
    },
  };
}

const PIZZA = [
  { id: 'c', stockUnits: 1 },
  { id: 'a', stockUnits: 2 },
  { id: 'free', stockUnits: null },
  { id: 'b', stockUnits: 3 },
];

test('BCK16: deducting a pizza takes the units of each stock-controlled component', async () => {
  const fake = fakeStock({ a: 2, b: 5, c: 9 });
  await deductPizzaStock(PIZZA, fake);
  assert.deepEqual(fake.stock, { a: 0, b: 2, c: 8 });
  await restorePizzaStock(PIZZA, fake);
  assert.deepEqual(fake.stock, { a: 2, b: 5, c: 9 });
});

test('BCK16: a short component, or one without stock record, leaves no component deducted', async () => {
  for (const initial of [
    { a: 9, b: 2, c: 9 },
    { a: 9, c: 9 },
  ]) {
    const fake = fakeStock(initial);
    await assert.rejects(deductPizzaStock(PIZZA, fake), {
      status: 409,
      code: 'STOCK_INSUFFICIENT',
      details: { productId: 'b', requiredUnits: 3 },
    });
    assert.deepEqual(fake.stock, initial);
  }
});

test('BCK16: a pizza without stock-controlled components changes no stock', async () => {
  const fake = fakeStock({});
  await deductPizzaStock([{ id: 'free', stockUnits: null }], fake);
  assert.equal(fake.stockRepository.changeQuantity.mock.callCount(), 0);
});

test('BCK16: a database error during the deduction restores what was deducted', async () => {
  const fake = fakeStock({ a: 9, b: 9, c: 9 }, (id) => {
    if (id === 'c') throw new Error('Database offline');
  });
  await assert.rejects(deductPizzaStock(PIZZA, fake), /offline/);
  assert.deepEqual(fake.stock, { a: 9, b: 9, c: 9 });
});

test('BCK16: a failed restore names the product and still restores the others', async () => {
  const fake = fakeStock({ a: 0, b: 0, c: 0 }, (id, delta) => {
    if (id === 'a' && delta > 0) throw new Error('Database offline');
  });
  await assert.rejects(
    restorePizzaStock(PIZZA, fake),
    (err) => err instanceof AggregateError && err.message.includes('"productId":"a"'),
  );
  assert.deepEqual(fake.stock, { a: 0, b: 3, c: 1 });
});
