import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  assemblyEmployeeIds,
  plannedEmployees,
  requestStart,
  startErrorKey,
} from '../../src/features/orders/start-pizza.js';
import { ApiError } from '../../src/shared/api/http-client.js';
import { createSubmitGuard } from '../../src/shared/forms/submit-guard.js';
import { messages } from '../../src/shared/i18n/message.js';

const input = {
  workItemId: '507f1f77bcf86cd799439011-1-1',
  employeeId: 'assembler-1',
  idempotencyKey: '7b0c5b0e-6a0e-4d53-9d6b-2f0d4b1f5a10',
};
const reasonRequired = (departures) =>
  new ApiError('A reason is required', {
    status: 422,
    code: 'DEPARTURE_REASON_REQUIRED',
    details: { departures },
  });

describe('Start a pizza from the queue (BCK16)', () => {
  it('sends the employee and the Idempotency-Key, and returns the execution', async () => {
    const post = mock.fn(async () => ({ id: 'execution-1' }));

    assert.deepEqual(await requestStart(post, input), {
      execution: { id: 'execution-1' },
    });
    assert.deepEqual(post.mock.calls[0].arguments, [
      input.workItemId,
      { employeeId: 'assembler-1' },
      { headers: { 'Idempotency-Key': input.idempotencyKey } },
    ]);
  });

  it('returns the departures that need a reason', async () => {
    const post = mock.fn(async () => {
      throw reasonRequired(['DIFFERENT_EMPLOYEE', 'OUTSIDE_TIME_TOLERANCE']);
    });

    assert.deepEqual(await requestStart(post, input), {
      departures: ['DIFFERENT_EMPLOYEE', 'OUTSIDE_TIME_TOLERANCE'],
    });
  });

  it('sends the trimmed reason only for departures already shown', async () => {
    const post = mock.fn(async () => ({ id: 'execution-1' }));

    await requestStart(post, { ...input, reason: 'Sick leave' });
    await requestStart(post, {
      ...input,
      reason: '  Sick leave ',
      departures: ['DIFFERENT_EMPLOYEE'],
    });

    assert.equal('reason' in post.mock.calls[0].arguments[1], false);
    assert.equal(post.mock.calls[1].arguments[1].reason, 'Sick leave');
  });

  it('returns the pizza that the employee is still assembling (BCK17)', async () => {
    const busy = (details) =>
      mock.fn(async () => {
        throw new ApiError('Busy', {
          status: 409,
          code: 'EMPLOYEE_BUSY',
          details,
        });
      });

    assert.deepEqual(
      await requestStart(busy({ workItemId: 'open-pizza' }), input),
      { openAssemblyId: 'open-pizza' }
    );
    await assert.rejects(requestStart(busy(null), input), {
      code: 'EMPLOYEE_BUSY',
    });
  });

  it('throws every other refusal', async () => {
    const refusal = new ApiError('Started', {
      status: 409,
      code: 'PIZZA_NOT_QUEUED',
    });
    const post = mock.fn(async () => {
      throw refusal;
    });

    await assert.rejects(requestStart(post, input), refusal);
  });

  it('a double click sends one request', async () => {
    const post = mock.fn(async () => ({ id: 'execution-1' }));
    const guard = createSubmitGuard();

    const [first, second] = await Promise.all([
      guard.run(() => requestStart(post, input)),
      guard.run(() => requestStart(post, input)),
    ]);

    assert.equal(first.ok, true);
    assert.equal(second.skipped, true);
    assert.equal(post.mock.callCount(), 1);
  });

  it('reads the planned employee of each pizza of the plan', () => {
    const planned = plannedEmployees({
      result: {
        activities: [
          { pizzaId: 'a-1-1', assembly: { employeeId: 'assembler-2' } },
          { pizzaId: 'b-1-1', assembly: null },
        ],
      },
    });

    assert.deepEqual([...planned], [['a-1-1', 'assembler-2']]);
    assert.equal(plannedEmployees(undefined).size, 0);
  });

  it('offers only the assembly employees of the kitchen', () => {
    const kitchen = {
      content: {
        operationalResources: [
          { id: 'assembler-1', type: 'ASSEMBLY_EMPLOYEE' },
          { id: 'oven-1', type: 'OVEN' },
        ],
      },
    };

    assert.deepEqual(assemblyEmployeeIds(kitchen), ['assembler-1']);
    assert.deepEqual(assemblyEmployeeIds(undefined), []);
  });

  it('every refusal and departure has a text in both languages', () => {
    const { errors, departure } = messages.en.orders.start;
    for (const code of Object.keys(errors)) {
      assert.equal(startErrorKey({ code }), `orders.start.errors.${code}`);
    }
    assert.equal(startErrorKey({ code: 'VALIDATION_ERROR' }), null);
    assert.equal(startErrorKey(null), null);
    assert.deepEqual(
      Object.keys(messages.pt.orders.start.errors),
      Object.keys(errors)
    );
    assert.deepEqual(Object.keys(departure), [
      'DIFFERENT_EMPLOYEE',
      'DIFFERENT_ORDER',
      'OUTSIDE_TIME_TOLERANCE',
    ]);
    assert.deepEqual(
      Object.keys(messages.pt.orders.start.departure),
      Object.keys(departure)
    );
  });
});
