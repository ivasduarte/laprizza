import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_REAL_DELTA,
  MAX_SPEED,
  MIN_SPEED,
  SPEED_PRESETS,
  createSimulationClock,
} from '../../src/features/visualization3d/playback/simulation-clock.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

describe('simulation clock (VIS08)', () => {
  it('advances one simulated second per real second at normal speed', () => {
    const clock = createSimulationClock();
    clock.tick(0.05);
    clock.tick(0.05);
    assert.ok(close(clock.simTime, 0.1));
    assert.ok(close(clock.simTimeMs, 100));
  });

  it('scales simulated time by the speed factor', () => {
    const clock = createSimulationClock({ speed: 10 });
    clock.tick(0.05);
    assert.ok(close(clock.simTime, 0.5));
  });

  it('keeps the current instant when the speed changes', () => {
    const clock = createSimulationClock();
    clock.tick(0.1);
    clock.setSpeed(10);
    assert.ok(close(clock.simTime, 0.1));
    clock.tick(0.1);
    assert.ok(close(clock.simTime, 1.1));
  });

  it('does not advance while paused and continues from the same instant', () => {
    const clock = createSimulationClock({ simTime: 30 });
    clock.pause();
    clock.tick(0.1);
    assert.equal(clock.simTime, 30);
    assert.equal(clock.paused, true);
    clock.resume();
    clock.tick(0.1);
    assert.ok(close(clock.simTime, 30.1));
  });

  it('caps a long frame so a hidden tab does not skip planned activities', () => {
    const clock = createSimulationClock({ speed: 2 });
    clock.tick(5);
    assert.ok(close(clock.simTime, MAX_REAL_DELTA * 2));
  });

  it('moves to a given instant when a plan is loaded', () => {
    const clock = createSimulationClock();
    clock.seek(55);
    assert.equal(clock.simTime, 55);
  });

  it('rejects invalid speeds, deltas and instants', () => {
    const clock = createSimulationClock();
    for (const speed of [0, MIN_SPEED - 0.5, MAX_SPEED + 1, NaN, Infinity]) {
      assert.throws(() => clock.setSpeed(speed), RangeError);
    }
    assert.throws(() => clock.tick(-0.01), RangeError);
    assert.throws(() => clock.tick(NaN), RangeError);
    assert.throws(() => clock.seek(-1), RangeError);
    assert.throws(() => createSimulationClock({ speed: 0 }), RangeError);
  });

  it('offers only presets the clock accepts, starting at normal speed', () => {
    assert.equal(SPEED_PRESETS[0], 1);
    const clock = createSimulationClock();
    for (const preset of SPEED_PRESETS) clock.setSpeed(preset);
  });
});
