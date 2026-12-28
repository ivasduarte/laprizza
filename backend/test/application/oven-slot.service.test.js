import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createOvenSlotService } from '../../src/application/preparation-execution/oven-slot.service.js';

const NOW = new Date('2026-12-27T12:00:00Z');
const SLOT = { kitchenConfigurationId: 'kitchen-1', ovenId: 'oven-1', slot: 1 };
const PIZZA = { executionId: 'exec-1', workItemId: 'p1' };
const HOLDER = {
  reservationId: 'r-old',
  executionId: 'exec-2',
  workItemId: 'p2',
  reservedAt: new Date(NOW.getTime() - 3_600_000),
};
const cookingOf = (endedAt) => ({
  id: 'exec-2',
  cooking: { ovenId: 'oven-1', slot: 1, endedAt },
});
const OCCUPIED = {
  status: 409,
  code: 'OVEN_SLOT_OCCUPIED',
  details: { ovenId: 'oven-1', slot: 1, workItemId: 'p2' },
};

function setup({ reserved = [true], holder = null, execution, taken = true } = {}) {
  const answers = [...reserved];
  const ovenSlotRepository = {
    reserve: mock.fn(async () => answers.shift()),
    findHolder: mock.fn(async () => holder),
    takeOver: mock.fn(async () => taken),
    cancel: mock.fn(async () => true),
    release: mock.fn(async () => true),
  };
  const orderRepository = {
    findExecutionsByWorkItemIds: mock.fn(
      async () => new Map(execution ? [[holder.workItemId, execution]] : []),
    ),
  };
  const logger = { error: mock.fn() };
  const service = createOvenSlotService({
    ovenSlotRepository,
    orderRepository,
    clock: { now: () => NOW },
    logger,
  });
  return { service, ovenSlotRepository, orderRepository, logger };
}

test('BCK17: a free slot is reserved for the execution, with a new id per attempt', async () => {
  const { service, ovenSlotRepository } = setup({ reserved: [true, true] });
  const first = await service.reserve(SLOT, PIZZA);
  const second = await service.reserve(SLOT, PIZZA);
  assert.notEqual(first.reservationId, second.reservationId);
  assert.deepEqual(ovenSlotRepository.reserve.mock.calls[0].arguments, [
    SLOT,
    { ...PIZZA, reservationId: first.reservationId, reservedAt: NOW },
  ]);
  assert.equal(ovenSlotRepository.findHolder.mock.callCount(), 0);
});

test('BCK17: a slot with an open cooking is refused and says which pizza uses it', async () => {
  const { service, ovenSlotRepository, orderRepository } = setup({
    reserved: [false],
    holder: HOLDER,
    execution: cookingOf(null),
  });
  await assert.rejects(service.reserve(SLOT, PIZZA), OCCUPIED);
  assert.deepEqual(orderRepository.findExecutionsByWorkItemIds.mock.calls[0].arguments, [['p2']]);
  assert.equal(ovenSlotRepository.takeOver.mock.callCount(), 0);
});

test('BCK17: a slot left behind is taken over, whether or not its cooking was stored', async () => {
  for (const execution of [cookingOf(NOW), { id: 'exec-2' }, undefined]) {
    const { service, ovenSlotRepository } = setup({
      reserved: [false],
      holder: HOLDER,
      execution,
    });
    const { reservationId } = await service.reserve(SLOT, PIZZA);
    assert.deepEqual(ovenSlotRepository.takeOver.mock.calls[0].arguments, [
      SLOT,
      HOLDER,
      { ...PIZZA, reservationId, reservedAt: NOW },
    ]);
  }
});

test('BCK17: losing the take-over to another pizza is a refusal', async () => {
  const { service } = setup({ reserved: [false], holder: HOLDER, taken: false });
  await assert.rejects(service.reserve(SLOT, PIZZA), OCCUPIED);
});

test('BCK17: a slot freed meanwhile is tried once more', async () => {
  const freed = setup({ reserved: [false, true] });
  assert.ok((await freed.service.reserve(SLOT, PIZZA)).reservationId);
  const lost = setup({ reserved: [false, false] });
  await assert.rejects(lost.service.reserve(SLOT, PIZZA), { code: 'OVEN_SLOT_OCCUPIED' });
  assert.equal(lost.ovenSlotRepository.reserve.mock.callCount(), 2);
});

test('BCK17: a slot is cancelled by reservation and released by execution', async () => {
  const { service, ovenSlotRepository } = setup();
  await service.cancel(SLOT, { reservationId: 'r-1' });
  await service.release(SLOT, PIZZA);
  assert.deepEqual(ovenSlotRepository.cancel.mock.calls[0].arguments, [SLOT, 'r-1']);
  assert.deepEqual(ovenSlotRepository.release.mock.calls[0].arguments, [SLOT, 'exec-1']);
});

test('BCK17: failing to free a slot is logged and does not fail the event', async () => {
  const { service, ovenSlotRepository, logger } = setup();
  const offline = async () => {
    throw new Error('Database offline');
  };
  ovenSlotRepository.cancel = offline;
  ovenSlotRepository.release = offline;
  await service.cancel(SLOT, { reservationId: 'r-1' });
  await service.release(SLOT, PIZZA);
  assert.equal(logger.error.mock.callCount(), 2);
});
