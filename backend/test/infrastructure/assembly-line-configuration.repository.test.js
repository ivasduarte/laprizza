import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { update } from '../../src/infrastructure/assembly-line-configuration/assembly-line-configuration.repository.js';

const ID = '507f1f77bcf86cd799439011';
const setup = () => ({ findOneAndUpdate: mock.fn(async () => null) });

test('WEB10: a line is only saved in the version that was read, and that version grows', async () => {
  const model = setup();
  assert.equal(await update(ID, { name: 'Line B' }, 4, { model }), null);
  const [filter, change] = model.findOneAndUpdate.mock.calls[0].arguments;
  assert.deepEqual(filter, { _id: ID, __v: 4 });
  assert.deepEqual(change, { name: 'Line B', $inc: { __v: 1 } });
});

test('WEB10: a line stored without a document version is still saved', async () => {
  const model = setup();
  await update(ID, { name: 'Line B' }, undefined, { model });
  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments[0], { _id: ID });
});

test('WEB10: an invalid id never reaches the database', async () => {
  const model = setup();
  assert.equal(await update('bad', {}, 0, { model }), null);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 0);
});
