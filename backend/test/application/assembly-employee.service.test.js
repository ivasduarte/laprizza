import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createAssemblyEmployeeService } from '../../src/application/preparation-execution/assembly-employee.service.js';

/** The steps shared with the oven slots are tested in oven-slot.service.test.js. */
const NOW = new Date('2026-12-27T12:00:00Z');
const PIZZA = { executionId: 'exec-1', workItemId: 'p1' };
const HOLDER = {
  reservationId: 'r-old',
  executionId: 'exec-2',
  workItemId: 'p2',
  reservedAt: new Date(NOW.getTime() - 3_600_000),
};
const BUSY = {
  status: 409,
  code: 'EMPLOYEE_BUSY',
  details: { employeeId: 'emp-1', workItemId: 'p2' },
};

function setup({ reserved = true, execution } = {}) {
  const assemblyEmployeeRepository = {
    reserve: mock.fn(async () => reserved),
    findHolder: mock.fn(async () => HOLDER),
    takeOver: mock.fn(async () => true),
    cancel: mock.fn(async () => true),
    release: mock.fn(async () => true),
  };
  const logger = { error: mock.fn() };
  const service = createAssemblyEmployeeService({
    assemblyEmployeeRepository,
    orderRepository: {
      findExecutionsByWorkItemIds: async () => new Map(execution ? [['p2', execution]] : []),
    },
    clock: { now: () => NOW },
    logger,
  });
  return { service, assemblyEmployeeRepository, logger };
}

test('BCK17: a free employee is reserved for the execution', async () => {
  const { service, assemblyEmployeeRepository } = setup();
  const { reservationId } = await service.reserve('emp-1', PIZZA);
  assert.deepEqual(assemblyEmployeeRepository.reserve.mock.calls[0].arguments, [
    'emp-1',
    { ...PIZZA, reservationId, reservedAt: NOW },
  ]);
});

test('BCK17: an employee with an open assembly is refused, with the open pizza', async () => {
  const { service, assemblyEmployeeRepository } = setup({
    reserved: false,
    execution: { id: 'exec-2' },
  });
  await assert.rejects(service.reserve('emp-1', PIZZA), BUSY);
  assert.equal(assemblyEmployeeRepository.takeOver.mock.callCount(), 0);
});

test('BCK17: an employee left behind is taken over', async () => {
  for (const execution of [{ id: 'exec-2', assembly: { endedAt: NOW } }, undefined]) {
    const { service, assemblyEmployeeRepository } = setup({ reserved: false, execution });
    assert.ok((await service.reserve('emp-1', PIZZA)).reservationId);
    assert.deepEqual(assemblyEmployeeRepository.takeOver.mock.calls[0].arguments.slice(0, 2), [
      'emp-1',
      HOLDER,
    ]);
  }
});

test('BCK17: failing to free an employee is logged and does not fail the event', async () => {
  const { service, assemblyEmployeeRepository, logger } = setup();
  assemblyEmployeeRepository.release = async () => {
    throw new Error('Database offline');
  };
  await service.release('emp-1', PIZZA);
  assert.match(logger.error.mock.calls[0].arguments[0], /emp-1/);
});
