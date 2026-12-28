import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createOvenSlotService } from '../../src/application/preparation-execution/oven-slot.service.js';
import OvenSlot from '../../src/infrastructure/preparation-execution/oven-slot.model.js';
import * as ovenSlotRepository from '../../src/infrastructure/preparation-execution/oven-slot.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests: the exclusive occupation of an oven slot (BCK17) against a real MongoDB
 * (Testcontainers). They cover what mocks cannot: simultaneous reservations and take-overs.
 */
let mongo;

before(
  async () => {
    mongo = await startMongo();
  },
  { timeout: STARTUP_TIMEOUT_MS },
);

after(async () => {
  await mongo?.stop();
});

const NOW = new Date('2026-12-27T12:00:00Z');
const slotOf = (slot, overrides) => ({
  kitchenConfigurationId: '6750a1b2c3d4e5f6a7b8c901',
  ovenId: 'oven-1',
  slot,
  ...overrides,
});
const SLOT = slotOf(1);
const pizza = (n) => ({ executionId: `exec-${n}`, workItemId: `p${n}` });
const pizzas = (count) => Array.from({ length: count }, (_, i) => pizza(i + 1));

let executions;
let now;
let service;

beforeEach(async () => {
  await OvenSlot.deleteMany({});
  executions = new Map();
  now = NOW;
  service = createOvenSlotService({
    orderRepository: { findExecutionsByWorkItemIds: async () => executions },
    clock: { now: () => now },
  });
});

/** The pizzas that got the slot; the others must be refused because it is occupied. */
async function race(contenders, ovenSlot = SLOT) {
  const results = await Promise.allSettled(contenders.map((p) => service.reserve(ovenSlot, p)));
  for (const { status, reason } of results) {
    if (status === 'rejected') assert.equal(reason.code, 'OVEN_SLOT_OCCUPIED');
  }
  return contenders.filter((_, i) => results[i].status === 'fulfilled');
}
const holderId = async (ovenSlot = SLOT) =>
  (await ovenSlotRepository.findHolder(ovenSlot))?.executionId ?? null;

test('of simultaneous reservations of a slot, exactly one succeeds', async () => {
  // Never used, then used and freed: the document is inserted first and updated afterwards.
  for (let round = 0; round < 2; round += 1) {
    const winners = await race(pizzas(10));
    assert.equal(winners.length, 1);
    assert.equal(await holderId(), winners[0].executionId);
    await service.release(SLOT, winners[0]);
    assert.equal(await holderId(), null);
  }
});

test('other slots, ovens and kitchens are independent', async () => {
  const others = [
    SLOT,
    slotOf(2),
    slotOf(1, { ovenId: 'oven-2' }),
    slotOf(1, { kitchenConfigurationId: '6750a1b2c3d4e5f6a7b8c902' }),
  ];
  await Promise.all(others.map((ovenSlot, i) => service.reserve(ovenSlot, pizza(i))));
  assert.deepEqual(await Promise.all(others.map(holderId)), [
    'exec-0',
    'exec-1',
    'exec-2',
    'exec-3',
  ]);
});

test('two simultaneous starts of the same pizza do not share a reservation', async () => {
  assert.equal((await race([pizza(1), pizza(1)])).length, 1);
  await service.cancel(SLOT, { reservationId: 'of-the-refused-attempt' });
  assert.equal(await holderId(), 'exec-1');
});

test('a cancelled reservation leaves the slot free', async () => {
  const reservation = await service.reserve(SLOT, pizza(1));
  await service.cancel(SLOT, reservation);
  assert.ok(await service.reserve(SLOT, pizza(2)));
});

test('repeating the end of a cooking never frees the slot of the next pizza', async () => {
  await service.reserve(SLOT, pizza(1));
  await service.release(SLOT, pizza(1));
  await service.reserve(SLOT, pizza(2));
  await service.release(SLOT, pizza(1));
  assert.equal(await holderId(), 'exec-2');
});

test('a slot left behind is recovered by exactly one pizza', async () => {
  const cooking = (endedAt) => ({ id: 'exec-1', cooking: { ovenId: 'oven-1', slot: 1, endedAt } });
  const contenders = pizzas(10).slice(1);

  await service.reserve(SLOT, pizza(1));
  assert.deepEqual(await race(contenders), [], 'the start may still be being stored');

  now = new Date(NOW.getTime() + 3_600_000);
  executions = new Map([['p1', cooking(null)]]);
  assert.deepEqual(await race(contenders), [], 'the pizza is still in the oven');

  executions = new Map([['p1', cooking(now)]]);
  const winners = await race(contenders);
  assert.equal(winners.length, 1);
  assert.equal(await holderId(), winners[0].executionId);
});
