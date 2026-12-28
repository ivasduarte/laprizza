import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import {
  findHolder,
  release,
  reserve,
} from '../../src/infrastructure/preparation-execution/assembly-employee.repository.js';

/** The operations shared with the oven slots are tested in oven-slot.repository.test.js. */
test('BCK17: the document of an employee has the id of the resource', async () => {
  const model = {
    findOneAndUpdate: mock.fn(async () => ({})),
    findById: mock.fn(() => ({ lean: async () => null })),
    updateOne: mock.fn(async () => ({ modifiedCount: 1 })),
  };
  await reserve('emp-1', { reservationId: 'r-1' }, { model });
  await findHolder('emp-1', { model });
  await release('emp-1', 'exec-1', { model });
  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments[0], {
    _id: 'emp-1',
    active: null,
  });
  assert.deepEqual(model.findById.mock.calls[0].arguments, ['emp-1']);
  assert.deepEqual(model.updateOne.mock.calls[0].arguments[0], {
    _id: 'emp-1',
    'active.executionId': 'exec-1',
  });
});
