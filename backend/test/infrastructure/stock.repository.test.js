import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { changeQuantity } from '../../src/infrastructure/stock/stock.repository.js';

const PRODUCT = '6750a1b2c3d4e5f6a7b8c901';
const fakeModel = (result) => ({ findOneAndUpdate: mock.fn(() => ({ lean: async () => result })) });

test('BCK16: a deduction is one update that requires enough stock', async () => {
  const model = fakeModel({ quantity: 1 });

  assert.deepEqual(await changeQuantity(PRODUCT, -3, { model }), { quantity: 1 });

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    { productId: PRODUCT, quantity: { $gte: 3 } },
    { $inc: { quantity: -3 } },
    { returnDocument: 'after' },
  ]);
});

test('BCK16: an increase respects the maximum only when it is given', async () => {
  const model = fakeModel({ quantity: 7 });
  await changeQuantity(PRODUCT, 5, { max: 100, model });
  await changeQuantity(PRODUCT, 5, { model });

  const filters = model.findOneAndUpdate.mock.calls.map((call) => call.arguments[0].quantity);
  assert.deepEqual(filters, [{ $gte: 0, $lte: 95 }, { $gte: 0 }]);
});

test('BCK16: a change that matches nothing, or an invalid id, returns null', async () => {
  const model = fakeModel(null);
  assert.equal(await changeQuantity(PRODUCT, -3, { model }), null);
  assert.equal(await changeQuantity('not-an-id', -3, { model }), null);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 1);
});
