import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLAN_INTERVAL_SECONDS,
  GENERATION_RECORD_RETENTION_SECONDS,
  GenerationStatus,
  canFinish,
  changeOption,
  initialOption,
  isFinished,
  nextSlotAt,
  recordExpiresAt,
  slotStart,
} from '../../src/domain/preparation-plan/automatic-generation.domain.js';

const at = (iso) => new Date(iso);
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';

test('BCK14 (D10): the defaults are one-minute slots and records kept for 24 hours', () => {
  assert.equal(DEFAULT_PLAN_INTERVAL_SECONDS, 60);
  assert.equal(GENERATION_RECORD_RETENTION_SECONDS, 86400);
  assert.deepEqual(Object.values(GenerationStatus), ['RUNNING', 'CREATED', 'FAILED', 'DISCARDED']);
  assert.ok(Object.isFrozen(GenerationStatus));
});

test('BCK14 (D10): a slot starts every full minute (UTC)', () => {
  assert.deepEqual(slotStart(at('2026-12-09T12:00:00.000Z')), at('2026-12-09T12:00:00.000Z'));
  assert.deepEqual(slotStart(at('2026-12-09T12:00:59.999Z')), at('2026-12-09T12:00:00.000Z'));
  assert.deepEqual(slotStart(at('2026-12-09T12:01:00.001Z')), at('2026-12-09T12:01:00.000Z'));
  // Other intervals are aligned to UTC too.
  assert.deepEqual(slotStart(at('2026-12-09T12:07:30Z'), 300), at('2026-12-09T12:05:00Z'));
});

test('BCK14 (D10): the next slot always starts after now', () => {
  assert.deepEqual(nextSlotAt(at('2026-12-09T12:00:00.000Z')), at('2026-12-09T12:01:00.000Z'));
  assert.deepEqual(nextSlotAt(at('2026-12-09T12:00:59.999Z')), at('2026-12-09T12:01:00.000Z'));
  assert.deepEqual(nextSlotAt(at('2026-12-09T23:59:30Z')), at('2026-12-10T00:00:00Z'));
  assert.deepEqual(nextSlotAt(at('2026-12-09T12:07:30Z'), 300), at('2026-12-09T12:10:00Z'));
});

test('BCK14 (D10): a record can be deleted 24 hours after its slot ends', () => {
  assert.deepEqual(recordExpiresAt(at('2026-12-09T12:00:00Z')), at('2026-12-10T12:01:00Z'));
  assert.deepEqual(recordExpiresAt(at('2026-12-09T12:00:00Z'), 300), at('2026-12-10T12:05:00Z'));
});

test('BCK14 (D10): invalid dates and intervals are rejected', () => {
  for (const interval of [0, -60, 1.5, '60']) {
    assert.throws(() => slotStart(at('2026-12-09T12:00:00Z'), interval), /positive whole number/);
    assert.throws(() => nextSlotAt(at('2026-12-09T12:00:00Z'), interval), /positive whole number/);
  }
  for (const value of [undefined, null, '2026-12-09T12:00:00Z', new Date('invalid')]) {
    assert.throws(() => slotStart(value), /at must be a valid date/);
    assert.throws(() => recordExpiresAt(value), /generationSlot must be a valid date/);
  }
});

test('BCK14 (D10): only a RUNNING generation ends, once, as CREATED, FAILED or DISCARDED', () => {
  const { RUNNING, CREATED, FAILED, DISCARDED } = GenerationStatus;
  for (const to of [CREATED, FAILED, DISCARDED]) {
    assert.equal(canFinish(RUNNING, to), true, to);
    assert.equal(isFinished(to), true, to);
    for (const from of [CREATED, FAILED, DISCARDED]) assert.equal(canFinish(from, to), false);
  }
  assert.equal(canFinish(RUNNING, RUNNING), false);
  assert.equal(canFinish(undefined, CREATED), false);
  assert.equal(isFinished(RUNNING), false);
  assert.equal(isFinished('UNKNOWN'), false);
});

test('BCK14 (D10): the option is always off when the back end starts', () => {
  const option = initialOption();

  assert.deepEqual(option, { enabled: false, changedAt: null, changedBy: null });
  assert.ok(Object.isFrozen(option));
});

test('BCK14 (D10): turning the option on or off records its author and time', () => {
  const now = at('2026-12-09T12:00:10Z');

  const on = changeOption(initialOption(), { enabled: true, by: MANAGER, at: now });
  assert.equal(on.changed, true);
  assert.deepEqual(on.option, { enabled: true, changedAt: now, changedBy: MANAGER });
  assert.deepEqual(on.previous, initialOption());

  const off = changeOption(on.option, { enabled: false, by: MANAGER, at: now });
  assert.equal(off.changed, true);
  assert.equal(off.option.enabled, false);
  assert.equal(off.previous, on.option);
});

test('BCK14 (D10): repeating the current value changes nothing', () => {
  const current = initialOption();

  const repeated = changeOption(current, { enabled: false, by: MANAGER, at: new Date() });

  assert.equal(repeated.changed, false);
  assert.equal(repeated.option, current);
});

test('BCK14 (D10): a change needs a boolean, an author and a valid time', () => {
  assert.throws(
    () => changeOption(initialOption(), { enabled: 'true', by: MANAGER, at: new Date() }),
    /enabled must be true or false/,
  );
  assert.throws(
    () => changeOption(initialOption(), { enabled: true, by: null, at: new Date() }),
    /author of the change is required/,
  );
  assert.throws(
    () => changeOption(initialOption(), { enabled: true, by: MANAGER, at: 'now' }),
    /at must be a valid date/,
  );
});
