import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { completePizza } from '../../src/domain/preparation-execution/execution-completion.domain.js';
import { at, orderWith, pizzaId } from '../support/execution-history-fixtures.js';

const complete = (order, overrides) =>
  completePizza({
    order,
    workItemId: pizzaId(1),
    completedAt: at(150),
    completedBy: 'user-2',
    ...overrides,
  });

describe('BCK18 completion of a pizza', () => {
  it('records the server time and the user', () => {
    assert.deepEqual(complete(orderWith(['COOKED'])), {
      record: { completedAt: at(150), completedBy: 'user-2' },
      orderStatus: 'READY',
    });
  });

  it('makes the order ready only with its last pizza', () => {
    for (const other of ['QUEUED', 'ASSEMBLING', 'COOKING', 'COOKED']) {
      assert.equal(complete(orderWith(['COOKED', other])).orderStatus, 'IN_PREPARATION', other);
    }
    assert.equal(complete(orderWith(['COOKED', 'COMPLETED'])).orderStatus, 'READY');
  });

  it('refuses a pizza with a mandatory activity that has not ended, and says which', () => {
    for (const [progress, pendingStages] of [
      ['ASSEMBLING', ['ASSEMBLY', 'COOKING']],
      ['ASSEMBLED', ['COOKING']],
      ['COOKING', ['COOKING']],
    ]) {
      assert.throws(() => complete(orderWith([progress])), {
        code: 'ACTIVITIES_NOT_FINISHED',
        pendingStages,
      });
    }
  });

  it('refuses a pizza that has not started or is already completed', () => {
    assert.throws(() => complete(orderWith(['QUEUED', 'COOKED'])), { code: 'PIZZA_NOT_STARTED' });
    assert.throws(() => complete(orderWith(['COMPLETED', 'COOKED'])), {
      code: 'PIZZA_ALREADY_COMPLETED',
    });
  });

  it('refuses a pizza started without an execution record, with its own error', () => {
    const order = orderWith(['COOKED']);
    delete order.workItems[0].execution;
    assert.throws(() => complete(order), { code: 'EXECUTION_NOT_RECORDED' });
  });

  it('refuses an order that is not in preparation', () => {
    for (const status of ['CANCELLED', 'SERVED', 'READY']) {
      assert.throws(() => complete(orderWith(['COOKED'], { status })), {
        code: 'ORDER_NOT_IN_PREPARATION',
      });
    }
  });

  it('refuses a completion before the end of the cooking, and accepts the same instant', () => {
    assert.throws(() => complete(orderWith(['COOKED']), { completedAt: at(139) }), {
      code: 'INVALID_CHRONOLOGY',
    });
    assert.equal(complete(orderWith(['COOKED']), { completedAt: at(140) }).orderStatus, 'READY');
  });

  it('never changes the order it reads', () => {
    const order = orderWith(['COOKED']);
    complete(order);
    assert.deepEqual(order, orderWith(['COOKED']));
  });

  it('fails loudly without a user or a valid date', () => {
    assert.throws(() => complete(orderWith(['COOKED']), { completedBy: '' }), /responsible user/);
    assert.throws(
      () => complete(orderWith(['COOKED']), { completedAt: new Date('x') }),
      /valid date/,
    );
  });
});
